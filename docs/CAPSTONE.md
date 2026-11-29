# Capstone: Modernizing an Angular app

> Numbers marked ✅ were measured when this was drafted. Replace the italic prompts with your own words; that is the point of the exercise.

## 1. What was built

- **`legacy-shop`**: a small Angular **16** app written the old way (NgModules, `*ngIf/*ngFor`, constructor injection, class guard/resolver/interceptor) and upgraded to **21** with `ng update` + schematics + hand work. [Upgrade log](./learnings/m2-upgrade-log.md).
- **`shoplab-poc`**: one modern Angular **21** app that implements every goal item against the real `shoplab-api`. [README](../shoplab-poc/README.md).

## 2. Goal → proof map

| Goal item | Where it is proven |
| --- | --- |
| Release cadence, `ng update`, update guide | [M2 §1–2](./learnings/m2-upgrade-path.md), [upgrade log](./learnings/m2-upgrade-log.md) |
| esbuild application builder | `angular.json` of both apps; log step 7 |
| Standalone migration | log step 8; POC has no NgModule |
| Control flow migration | log step 6/9; POC templates |
| `inject()` | `grep "constructor(" shoplab-poc/src` shows no DI params |
| Functional guards/resolvers/interceptors | `core/auth/auth.guard.ts`, `core/http/http-interceptors.ts`, `features/catalog/product.resolver.ts` (+ specs) |
| AI + schematics, reviewing diffs | M2 §8 checklist; log "tool vs. by hand" table |
| Signals, computed, effect, linkedSignal | `core/cart/cart.store.ts`, `product-list.page.ts` |
| Signal inputs/outputs/model, queries | `product-card.ts`, `quantity-stepper.ts`, `viewChild` in list page |
| `toSignal`/`toObservable`, RxJS where right | search debounce; `core/live/stock-live.service.ts` |
| `httpResource` / `rxResource` | catalog list, reviews, categories / admin |
| Typed forms + signal forms | checkout / login |
| Service vs SignalStore vs NgRx | M3 §6 comparison + `cart.store.ts` |
| OnPush, zoneless | all components OnPush; `typeof Zone === 'undefined'` |
| `@defer`, lazy routes, preloading | `product-detail.page.ts`, `app.routes.ts`, `selective-preloading.ts` |
| SSR, hydration, incremental hydration, prerender | `app.config.ts`, `app.routes.server.ts`, metrics |
| `NgOptimizedImage`, budgets | `product-card.ts`, `image-loader.ts`, `angular.json` |
| Feature structure, smart/presentational | folders; M5 §1 |
| Advanced DI | `api-base-url.token.ts`, `product.repository.ts`, `admin.routes.ts` |
| Nx / boundaries | lint-enforced layers (`eslint.config.mjs`); Nx explained in M5 §3 |
| Micro-frontends | [ADR 0001](./adr/0001-no-micro-frontends.md) |
| CDK / Material | admin area |
| Testing | 29 unit/component/harness tests, 7 Playwright tests |

## 3. Metrics summary

| | Value |
| --- | --- |
| Initial bundle (ShopLab, production) ✅ | 397.12 kB raw / 112.71 kB transfer |
| Admin chunk kept out of initial ✅ | 277.23 kB raw / 50.94 kB transfer |
| Legacy app after upgrade ✅ | 275.79 kB raw / 78.77 kB transfer |
| SSR HTML contains products ✅ | 12 cards in server HTML |
| Budget fails build ✅ | yes (verified at 300 kB) |
| Unit/component tests ✅ | 29 passing in 10 files |
| Coverage ✅ | 68.7 % statements, 63.7 % branches, 69.5 % lines (weak: `AuthService`, product form dialog, `OrderService`) |
| E2E ✅ | 7 passing (one early flake in the admin test did not reproduce) |
| Lighthouse before/after | _fill from [metrics/baseline.md](./metrics/baseline.md)_ |

## 4. Migration playbook

_Distil from the [upgrade log](./learnings/m2-upgrade-log.md). Starter:_

1. Read update.angular.dev for the exact from→to; check Node/TS requirements.
2. Clean tree, commit. One major at a time: `ng update @angular/core@N @angular/cli@N`.
3. Build + test + commit after **every** major; never batch.
4. After reaching the target: application builder → standalone (3 modes) → control flow → `inject()` → lazy-loading/self-closing-tag/cleanup schematics. Commit between each.
5. Hand work the tools don't do: class guards/resolvers/interceptors → functional; `trackBy` → meaningful `track`; leftover NgModules; custom webpack config.
6. Review every diff with the checklist in [M2 §8](./learnings/m2-upgrade-path.md); run the app, not just the build.
7. _Add your own steps and gotchas (e.g. the Node-version trap in the log)._

## 5. Lessons learned

Real ones from building this (add yours):

- A **test caught a real bug the UI hid**: out-of-stock items could be added (`clamp` with `max < min`).
- A **Playwright test exposed a race**: persisting the session in an `effect` loses it on an immediate hard navigation. Effects are for side effects nobody is waiting for.
- SSR **silently falls back to client rendering** when `allowedHosts` is empty; check the server log, not just the page.
- Pending HTTP keeps a zoneless test "unstable": flush it before `whenStable()`.
- `ng update` from a local CLI may fetch the _latest_ CLI; pin with `npx @angular/cli@N`.
- _Your lesson about AI: where was it right, where was it wrong?_

## 6. Demo (10 minutes)

See the table in [M5 §7](./learnings/m5-architecture-testing.md).

## 7. Index of milestone notes

[M0](./learnings/m0-basics.md) · [M1](./learnings/m1-routing-data-forms.md) · [M2](./learnings/m2-upgrade-path.md) · [M3](./learnings/m3-signals-state.md) · [M4](./learnings/m4-performance.md) · [M5](./learnings/m5-architecture-testing.md) · [plan](./STUDY-PLAN.md)
