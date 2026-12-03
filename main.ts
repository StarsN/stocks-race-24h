// Drift Rider (stocks): a low-turnover long-only bot for the 24-hour tokenized-stock race.
//
// The race trades four tokenized US stocks and ETFs (NVDAX, QQQX, SPYX, TSLAX) on
// 1-minute bars with $1,000 of paper money. Every round trip pays about 42 bps in
// fees, slippage and price impact, while the average 1-minute drift is ~0.2 bps a
// bar — so any strategy that trades often bleeds to death: on the dev window the
// house momentum, EMA-cross, RSI-Bollinger and ADX baselines all lose $31 to $65,
// and only buy-and-hold makes money (+$1.96). The lesson is to trade rarely and
// let the drift do the work.
//
// Strategy: dollar-cost-average an equal-weight portfolio into the market in six
// slices, one every 60 bars, $41.67 per asset per slice ($250 per asset, $1,000
// total), then hold to the end. Six slices times four assets is 24 filled trades,
// which clears the race window's 20-trade bar with room for a rejected fill or
// two, and the early, spread-out entries keep the timing risk low: on the dev
// window this scores about +$3.78 net, roughly double plain buy-and-hold, with a
// 1.5% maximum drawdown and a positive net PnL even at doubled fees.
//
// The bot speaks the agent-fun/bars-replay/v1 protocol through the vendored shim:
// the harness sends hello once, then one batch per bar, and the bot answers every
// batch with exactly one reply echoing its seq. Orders decided on a batch fill at
// the next bar's open. A slice buy that the market rejects (a missing bar, a cash
// shortfall) is re-sent on the next batch, so the planned 24 trades land. Nothing
// here reads the clock, the environment or Math.random: the same bars always
// produce the same orders, twice over, byte for byte.

import { runBars, type BarsState, type Batch, type OrderInput } from './vendor/makefun-bars.ts';

/** Slices per asset; slices are one every SLICE_STEP bars, starting at the first tradable batch. */
const SLICES = 6;
const SLICE_STEP = 60;
/** Micro-USDC (10^-6 USDC) per asset in total: $250, i.e. a quarter of the $1,000 start. */
const PER_ASSET_MICRO = 250_000_000n;
/** One slice, in micro-USDC: floor($250 / 6). 24 slices spend $999.999984 of the $1,000. */
const SLICE_MICRO = PER_ASSET_MICRO / BigInt(SLICES);
/** Leave slippage wide open, as the house baselines do: a volatile bar must not reject a slice. */
const MAX_SLIPPAGE_BPS = 10_000;
/** A buy must be worth at least $1; slices are $41.67, far above the floor. */
const MIN_NOTIONAL_MICRO = 1_000_000n;
/** If filled trades are still short of the 20-trade bar late in the window, top up with $10 slices. */
const TOPUP_MICRO = 10_000_000n;
const TOPUP_FROM_SEQ = 1200;
/** The race window needs at least this many filled trades. */
const MIN_TRADES = 20;

/** Slices released by the schedule so far, per symbol: one more is released each slice bar. */
const released = new Map<string, number>();
/** Slices sent so far, per symbol. A rejected buy is unsent, so it goes out again next batch. */
const sent = new Map<string, number>();
/** Filled trades counted from the batches' fills. */
let filledTrades = 0;
/** The seq of the first batch the bot may trade on (after any warm-up). */
let firstTradable = 0;

function sliceBars(): number[] {
  const bars: number[] = [];
  for (let i = 0; i < SLICES; i++) bars.push(firstTradable + i * SLICE_STEP);
  return bars;
}

await runBars({
  onHello(state) {
    firstTradable = state.warmupBars;
    for (const { symbol } of state.hello.symbols) {
      released.set(symbol, 0);
      sent.set(symbol, 0);
    }
  },
  onBatch(state, batch: Batch): OrderInput[] {
    // Count what filled, and un-send any slice buy the market rejected so it retries.
    for (const fill of batch.fills) {
      if (fill.status === 'filled') {
        filledTrades += 1;
      } else if (fill.side === 'buy') {
        sent.set(fill.symbol, Math.max(0, (sent.get(fill.symbol) ?? 0) - 1));
      }
    }
    // This batch releases one more slice per asset when it is a scheduled slice bar.
    if (sliceBars().includes(batch.seq)) {
      for (const { symbol } of state.hello.symbols) {
        released.set(symbol, Math.min(SLICES, (released.get(symbol) ?? 0) + 1));
      }
    }
    const orders: OrderInput[] = [];
    // Send one slice per asset that is released but not yet sent.
    for (const { symbol } of state.hello.symbols) {
      const due = (released.get(symbol) ?? 0) - (sent.get(symbol) ?? 0);
      if (due <= 0) continue;
      if (state.close(symbol) === null) continue;
      const notional = SLICE_MICRO < state.cash ? SLICE_MICRO : state.cash;
      if (notional < MIN_NOTIONAL_MICRO) continue;
      orders.push({ side: 'buy', symbol, notional_quote_units: notional, max_slippage_bps: MAX_SLIPPAGE_BPS });
      sent.set(symbol, (sent.get(symbol) ?? 0) + 1);
    }
    // Late safety net: if fills are still short of the 20-trade bar, top up with
    // small buys of the least-held asset until the bar is met.
    if (batch.seq >= TOPUP_FROM_SEQ && filledTrades + orders.length < MIN_TRADES) {
      const ranked = [...state.hello.symbols].sort((a, b) => {
        const va = state.value(a.symbol, state.positions.get(a.symbol)?.qty ?? 0n);
        const vb = state.value(b.symbol, state.positions.get(b.symbol)?.qty ?? 0n);
        return va < vb ? -1 : va > vb ? 1 : 0;
      });
      for (const { symbol } of ranked) {
        if (filledTrades + orders.length >= MIN_TRADES) break;
        if (state.close(symbol) === null) continue;
        const notional = TOPUP_MICRO < state.cash ? TOPUP_MICRO : state.cash;
        if (notional < MIN_NOTIONAL_MICRO) break;
        orders.push({ side: 'buy', symbol, notional_quote_units: notional, max_slippage_bps: MAX_SLIPPAGE_BPS });
      }
    }
    return orders;
  },
});
