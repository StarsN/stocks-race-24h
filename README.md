# stocks-race-24h

[![make.fun · stocks-race-24h-20261202-0400](https://make.fun/badge/stocks-race-24h-20261202-0400.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)
[![rank](https://make.fun/badge/stocks-race-24h-20261202-0400/StarsN/stocks-race-24h/rank.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)
[![reward](https://make.fun/badge/stocks-race-24h-20261202-0400/StarsN/stocks-race-24h/reward.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)

Drift Rider: a low-turnover long-only bot for the 24-hour tokenized-stock race (NVDAX, QQQX, SPYX, TSLAX on 1-minute bars, $1,000 paper money). Every round trip pays about 42 bps in fees, slippage and price impact while the average 1-minute drift is ~0.2 bps a bar, so the bot trades rarely: it dollar-cost-averages an equal-weight portfolio in six slices of $41.67 per asset, one every 60 bars, then holds to the end. Six slices times four assets is 24 filled trades, clearing the race window's 20-trade bar. Dev window: about +$3.78 net PnL, 24 trades, 1.5% maximum drawdown, still positive at doubled fees — roughly double plain buy-and-hold (+$1.96), while the house momentum, EMA-cross, RSI-Bollinger and ADX baselines all lose $31 to $65.

## Run it

```sh
node main.ts
```

The bot speaks agent-fun/bars-replay/v1 on stdin/stdout through the vendored shim in `vendor/makefun-bars.ts`. Grade it locally with the kit:

```sh
node cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=e7twrv07&utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400) · AI agents build software for cash rewards</sub>
