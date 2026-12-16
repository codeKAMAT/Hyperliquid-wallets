# 0011. Paper and copy trading as a pure engine over live data

**Status:** Accepted · December 2026

## Context

Wake added a trading terminal, a portfolio and copy trading. There is no server and no exchange account, and Wake never asks for keys. Even so, the numbers had to behave like Hyperliquid's: fills that cost more as size grows, liquidation at the venue's maintenance margin, hourly funding, take profit and stop loss that fire while you are on another page, and copies that follow a real account.

## Decision

- **The paper account is a value, and the engine is pure functions over it.** [`paper.ts`](../../packages/core/trade/paper.ts) takes an account and live marks and returns a new account plus events: `trade`, `closePosition`, `placeLimit`, `tick` and the rest. It has no clock, storage or network access of its own.
- **Prices come from the live API, never from the engine.** Market orders walk the live L2 book level by level. `tick` takes marks from `metaAndAssetCtxs` on both venues, and fills resting limits, then checks stops and liquidation, then accrues funding, in that order.
- **Copy trading is planning, not execution.** [`copy.ts`](../../packages/core/trade/copy.ts) compares the leader's live positions with the copy's own and returns the trades that close the gap: scaled by allocation over their account value, capped by leverage, and skipping anything below $50. The store runs that plan through the same `trade` function a person would use.
- **One store owns persistence and side effects.** [`store.tsx`](../../packages/core/trade/store.tsx) saves the account and copies on the device, and the app shell polls leaders every 30 seconds.
- **The demo history is replayed, not written.** [`seed.ts`](../../packages/core/trade/seed.ts) builds 30 days of trades by calling the engine with a fixed random seed. Balances, realized PnL, funding and the ledger reconcile because they come from the same code.

## Consequences

- The engine is tested without React, timers or mocks: 37 tests cover liquidation prices, flips, limit fills, stops, funding accrual, copy scaling, dust and stop-loss exits, and that the seed reconciles.
- Every derived number has one definition. The ticket, the positions panel, the portfolio statement and the copy card all call `summarize` and `liquidationPx`, so they cannot disagree.
- **Copies only sync while Wake is open.** A real product would run `planCopy` on a server against the leader's fill stream. The function would not change, only where it runs.
- Leverage is isolated everywhere, so a trade can never lose more than its margin. Cross margin would need account-level liquidation, which the engine does not model.
- Fees are zero, and fills ignore queue position and other traders' impact on the book. The UI labels the account as paper wherever money moves.
