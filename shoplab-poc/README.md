# ShopLab POC (Angular 21)

One app that exercises every item in [`docs/GOAL.md`](../docs/GOAL.md) against the real [`shoplab-api`](../shoplab-api/README.md). Learning notes: [`docs/learnings`](../docs/learnings). Plan: [`docs/STUDY-PLAN.md`](../docs/STUDY-PLAN.md).

## Run it

```powershell
# terminal 1: API (once: npm install; copy .env.example .env)
cd ..\shoplab-api; npm run seed; npm run start:dev

# terminal 2: dev server  → http://localhost:4200
cd shoplab-poc; npm install; npm start
```

Demo accounts (from the API README): `user@shoplab.dev` / `User123!` (customer), `admin@shoplab.dev` / `Admin123!` (admin).

| Command | What |
| --- | --- |
| `npm test` | 29 unit/component/harness tests (Vitest + jsdom) |
| `npm test -- --coverage` | coverage report |
| `npm run lint` | ESLint incl. **architecture boundaries** |
| `npm run build` | production build, **budgets enforced**, prerenders `/about` |
| `npm run serve:ssr` | run the SSR server (`$env:PORT=4200` so the API's CORS allows it) |
| `npm run e2e` | Playwright (7 tests; needs API running; uses installed Edge) |

## Layout

```text
src/app/
  core/      auth (service, guards) · http (interceptors) · cart (SignalStore) · data (repository + DI swap)
             config (tokens, image loader, preloading) · live (websocket → signal)
  shared/    models · pipes (priceFormat) · ui (product-card, quantity-stepper, confirm-dialog)
  features/  catalog · cart · checkout · auth · admin · about      (never import each other; lint-enforced)
e2e/         Playwright specs
```

## Where each idea lives

| Idea | File |
| --- | --- |
| Composition root, hydration, preloading | `src/app/app.config.ts` |
| Functional guards (`canActivate`, `canMatch`) | `core/auth/auth.guard.ts` |
| Functional interceptors | `core/http/http-interceptors.ts` |
| Functional resolver + `RedirectCommand` | `features/catalog/product.resolver.ts` |
| SignalStore cart + pure logic | `core/cart/cart.store.ts`, `cart.logic.ts` |
| `httpResource`, `linkedSignal`, debounce → `toSignal`, `viewChild` | `features/catalog/product-list.page.ts` |
| `model()`, signal inputs/outputs | `shared/ui/quantity-stepper.ts`, `product-card.ts` |
| Typed forms / signal forms | `features/checkout/checkout.page.ts` / `features/auth/login.page.ts` |
| `@defer` (viewport, prefetch, hydrate) | `features/catalog/product-detail.page.ts` |
| Render modes | `src/app/app.routes.server.ts` |
| `NgOptimizedImage` loader | `core/config/image-loader.ts` |
| DI token, swappable repository, route-level override | `core/config/api-base-url.token.ts`, `core/data/*`, `features/admin/admin.routes.ts` |
| Material admin (table, dialogs) | `features/admin/*` |
| Boundary rules | `eslint.config.mjs` |

## Known limits (honest list)

- Lighthouse numbers are left for you to measure ([`docs/metrics/baseline.md`](../docs/metrics/baseline.md)).
- Signal forms are experimental in v21 (login page only).
- The order flow replays the browser cart into the API's server-side cart at checkout; there is no live sync.
- Not tested: Postgres mode of the API; the websocket ticker was not exercised end to end (the stream code is untested).
- Coverage is ~69 %; weakest spots are `AuthService`, `OrderService`, and the product form dialog.
- `/products/<bad id>` renders the not-found page with HTTP 200 (prerendered static page), not 404.
