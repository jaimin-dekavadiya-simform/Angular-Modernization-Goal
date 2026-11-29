# 5-Hour Plan

You have the learning notes ([M2](./learnings/m2-upgrade-path.md) · [M3](./learnings/m3-signals-state.md) · [M4](./learnings/m4-performance.md) · [M5](./learnings/m5-architecture-testing.md)) and a working proof of concept ([`shoplab-poc/`](../shoplab-poc/README.md)) plus a real upgrade log ([`m2-upgrade-log.md`](./learnings/m2-upgrade-log.md)). The POC is finished; **your job in the 5 hours is to understand it well enough to explain it and to change it without help.** Reading code you didn't write is easy to fake; the exercises below are what prove you understood.

| Block | Time | Do | Proof |
| --- | --- | --- | --- |
| 0. Setup | 0:00–0:15 | Start API (`shoplab-api`: `npm run seed && npm run start:dev`), `cd shoplab-poc && npm start`, click through every page | app runs; you've logged in as customer and admin |
| 1. M2 | 0:15–1:25 | Read note; read the upgrade log table; do the three "Try it" routes; convert one guard to a class and back | you can explain `canMatch` vs `canActivate` and interceptor order |
| 2. M3 | 1:25–2:45 | Read note; type cart steps 1 and 2 (BehaviorSubject, signal service) in a scratch file; trace search → request in `product-list.page.ts`; turn on `STOCK_TICKER` | comparison table filled |
| break | 2:45–2:55 | | |
| 3. M4 | 2:55–4:05 | Read note; build prod; measure Lighthouse rows (baseline + 2 toggles); break `@defer` on purpose | metrics rows filled |
| 4. M5 | 4:05–5:00 | Read note; run `npm test`, `npm run lint`, `npm run e2e`; prove a bad import fails lint; swap the repository to in-memory | ADR read, capstone drafted |

If you run short, drop in this order: Lighthouse extra rows → classic NgRx → typing cart steps 1–2 (keep reading them) → E2E run. **Don't drop** the "break it on purpose" exercises; they are where the learning is.

## The one-hour-before-demo checklist

- [ ] `npm test` green, `npm run lint` clean, `npm run build` passes budgets
- [ ] Can say the data flow of "type in the search box → grid updates" without notes
- [ ] Can say which injector answered `PRICE_FORMAT` in catalog vs admin
- [ ] Capstone numbers: yours (Lighthouse) + the pre-filled ones
