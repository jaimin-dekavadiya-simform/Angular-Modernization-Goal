# Milestone 5: Architecture, Testing & Capstone

> **How to use this page:** a workbook. Read **Inside**, run the **Try it**, write **My notes**. Budget: **~80 minutes** of the 5-hour plan, plus the capstone (see [STUDY-PLAN.md](../STUDY-PLAN.md)).

|                |                                                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| **Status**     |                                                                                                            |
| **Depends on** | [M2](./m2-upgrade-path.md) (`inject`, functional), [M3](./m3-signals-state.md) (stores), [M4](./m4-performance.md) |
| **Roadmap**    | [ROADMAP.md → Milestone 5](../ROADMAP.md), [GOAL.md → Week 4](../GOAL.md)                                  |
| **POC code**   | [`core/data`](../../shoplab-poc/src/app/core/data), [`features/admin`](../../shoplab-poc/src/app/features/admin), [`eslint.config.mjs`](../../shoplab-poc/eslint.config.mjs), `*.spec.ts`, [`e2e/`](../../shoplab-poc/e2e) |
| **Docs**       | [ADR 0001](../adr/0001-no-micro-frontends.md), [CAPSTONE.md](../CAPSTONE.md)                               |

**Goal:** structure the app so it scales, test it properly, and present the journey.

**One-line summary:** _organise by feature with one-way layer dependencies enforced by lint; depend on abstractions you can swap through DI; test behaviour at the cheapest level that can catch the bug._

---

## 1. Feature-based structure, smart vs. presentational, domain boundaries

```text
src/app/
  core/       singletons: auth, http interceptors, cart store, repository, config tokens   (may use shared)
  shared/     models, pipes, dumb UI (product-card, quantity-stepper, confirm-dialog)      (uses nothing above)
  features/   catalog | cart | checkout | auth | admin | about                              (use core+shared, NEVER each other)
```

**Why by feature, not by type** (`components/`, `services/`): a change to "admin" touches one folder; a feature can be lazy-loaded, owned by a team, or deleted whole.

**The dependency rule (enforced):** arrows only point **down** (`feature → core → shared`). A feature importing another feature is how big apps tangle. When two features need the same thing, it _moves down_: the cart store sits in `core/cart` because the header, catalog and checkout all need it.

**Smart vs. presentational**

| | Smart (container) | Presentational (dumb) |
| --- | --- | --- |
| Knows about | services, router, stores, dialogs | only its inputs/outputs |
| Examples | [`ProductListPage`](../../shoplab-poc/src/app/features/catalog/product-list.page.ts), [`AdminProductsPage`](../../shoplab-poc/src/app/features/admin/admin-products.page.ts) | [`ProductCard`](../../shoplab-poc/src/app/shared/ui/product-card.ts), [`ProductTable`](../../shoplab-poc/src/app/features/admin/product-table.ts) |
| Test with | integration-style (fake repository) | render + click, assert output |
| Reuse | low | high |

**Domain boundaries:** group by _business capability_ (catalog, checkout), not by technical role. Each owns its routes, pages and local helpers and exposes a small surface (its route file).

**Learn**

- [ ] The dependency rule and why `shared` must not import `core`
- [ ] When to promote code: used by 2+ features → `core`/`shared`; used by 1 → keep local

**Try it (10 min):** create `src/app/features/catalog/bad.ts` with `import { CartPage } from '../cart/cart.page';` and run `npm run lint` in `shoplab-poc`. It fails with "Feature catalog must not import another feature". Delete the file.

**My notes**

-

---

## 2. Advanced dependency injection

### Resolution order (memorise)

When a component asks for `X`, Angular looks:

1. **Element injector** chain: the component's own `providers`/`viewProviders`, then parent components/directives up the DOM tree
2. **Environment injector** chain: the **route** environment injector (`providers` on a route, lazy `loadChildren` roots) → … → the **root** injector (`ApplicationConfig.providers`, `providedIn: 'root'`)
3. Platform injector → otherwise `NullInjectorError` (or the default if `{ optional: true }`)

The **nearest** provider wins, which is how you override per subtree.

### Provider shapes

| Shape | Meaning |
| --- | --- |
| `{ provide: T, useClass: C }` | `new C()` (with its own deps) |
| `{ provide: T, useValue: v }` | exactly this value |
| `{ provide: T, useFactory: () => ..., deps }` | build it; may call `inject()` |
| `{ provide: T, useExisting: Other }` | alias to another token |
| `multi: true` | many providers collect into an array (`HTTP_INTERCEPTORS`, validators) |

### `InjectionToken` and `providedIn`

```ts
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', { providedIn: 'root', factory: () => 'http://localhost:3000/api' });
```

- `providedIn: 'root'` makes it **tree-shakable** (not bundled if unused) with a default. Override anywhere: `{ provide: API_BASE_URL, useValue: '/api' }`.
- Use tokens for **config, interfaces, and swappable implementations**. Interfaces don't exist at runtime; an **abstract class is its own token** ([`product.repository.ts`](../../shoplab-poc/src/app/core/data/product.repository.ts)).

### The three DI demos in the POC

1. **Config token:** [`api-base-url.token.ts`](../../shoplab-poc/src/app/core/config/api-base-url.token.ts), consumed by services, interceptors, the image loader, tests.
2. **Swappable implementation:** `ProductRepository` ← `HttpProductRepository` (production) or `InMemoryProductRepository` (tests). Chosen in one place, [`product-providers.ts`](../../shoplab-poc/src/app/core/data/product-providers.ts). The admin page test runs a full smart component with **no HTTP mocking** ([`admin-products.page.spec.ts`](../../shoplab-poc/src/app/features/admin/admin-products.page.spec.ts)).
3. **Hierarchical override (visible!):** `PRICE_FORMAT` default is `$12.00`; the admin route's `providers` ([`admin.routes.ts`](../../shoplab-poc/src/app/features/admin/admin.routes.ts)) overrides it for that subtree only → `USD 12.00` in the admin table, `$12.00` in the catalog. Same pipe class, different injector.

### Other tools

- `provideAppInitializer(fn)` / `provideEnvironmentInitializer(fn)`: run code (in an injection context) at startup / when an environment injector is created.
- `inject(X, { self | skipSelf | host | optional })`: the modern `@Self/@SkipSelf/@Host/@Optional`.
- `viewProviders` vs `providers`: `viewProviders` are not visible to projected (`ng-content`) children.
- Services in `providers: [...]` of a **component** get **one instance per component instance** and are destroyed with it (use for per-widget state).

**Try it:** (1) in `app.config.ts` swap `provideProductRepository()` for `provideInMemoryProducts()`: the admin table now shows 2 fake rows, no API. (2) Remove the `providers` line from `admin.routes.ts`: prices lose the `USD`. Say which injector answered each time.

**My notes**

-

---

## 3. Nx, module boundaries, shared libraries (concept + the zero-dependency equivalent)

**Idea:** Nx is a monorepo toolkit: many apps and libraries in one repo, with a **project graph**, **affected-only** builds/tests, **caching**, and generators.

**Inside**

- Libraries have **tags** (`type:feature`, `type:data-access`, `type:ui`, `scope:shop`). The lint rule `@nx/enforce-module-boundaries` declares which tags may depend on which; violating imports fail lint, **across library boundaries, including path-alias imports**.
- Typical libs for ShopLab: `apps/shop`, `libs/ui` (shared dumb components), `libs/data-access` (repository + API), `libs/catalog/feature`, `libs/cart/state`. `nx affected -t test` runs only what a change can break; cached results are reused (locally or remote).
- Migration: `npx nx init` in an existing Angular CLI project, then move folders into libs gradually.

**What the POC does instead:** the same _rule_ without the tool. [`eslint.config.mjs`](../../shoplab-poc/eslint.config.mjs) uses `no-restricted-imports` regexes per folder, so `shared` ↛ `core`/`features`, `core` ↛ `features`, feature ↛ feature. Limits: only relative imports, one project, no caching/affected. When you outgrow it (multiple apps, teams, CI time), move to Nx. **Say that trade-off in your capstone.**

**Learn**

- [ ] Libraries vs. folders (a library has a public API and can be versioned/tested alone)
- [ ] Tag-based boundary rules and why path aliases (`@shop/ui`) make boundaries enforceable
- [ ] Affected graph and cache: why CI gets faster

**My notes**

-

---

## 4. Micro-frontends (and when not to)

**What:** independently built/deployed apps composed at runtime into one UI. **How in Angular:** **Native Federation** (`@angular-architects/native-federation`, works with esbuild builder, standards-based import maps) or classic **Module Federation** (webpack). A **host** loads **remotes** (`loadRemoteModule`), sharing singletons (`@angular/core`, router) at runtime.

**Costs:** version skew of shared libs, runtime failures instead of build failures, duplicated bundles, harder local dev, cross-app state/auth/routing contracts, slower first load, observability overhead.

**Worth it when:** many teams must **deploy independently** on different cadences, or you are migrating a big legacy app piece by piece. **Not worth it when:** one team, one deploy pipeline, or the only goal is "cleaner code" (feature folders + lint boundaries or Nx get that for far less).

**For ShopLab:** no, and the written reasoning is in [ADR 0001](../adr/0001-no-micro-frontends.md). Read it, then change your mind on paper if you disagree.

**My notes**

-

---

## 5. Design systems: Angular CDK and Material

- **CDK** = unstyled behaviour primitives: overlay/portal (dialogs, menus), a11y (focus trap, live announcer, keyboard), drag-drop, scrolling (virtual scroll), table, clipboard, layout/breakpoints, **testing harnesses**.
- **Material** = styled components built on CDK, themed with **Material 3 design tokens**. The POC theme is two lines in [`material-theme.scss`](../../shoplab-poc/src/material-theme.scss) (`mat.theme((color: mat.$azure-palette, …))`) that define `--mat-sys-*` CSS variables.
- **Design-system basics:** tokens (colour, spacing, type) → primitives (button, input) → patterns (form field, dialog) → docs. Build it on CDK/Material (or Tailwind + your own) rather than from zero; keep it in `shared/` or an Nx `ui` lib.
- Where used: [`confirm-dialog.ts`](../../shoplab-poc/src/app/shared/ui/confirm-dialog.ts), [`product-form.dialog.ts`](../../shoplab-poc/src/app/features/admin/product-form.dialog.ts) (`MatDialog`, form fields, `MatSnackBar`), [`product-table.ts`](../../shoplab-poc/src/app/features/admin/product-table.ts) (`MatTable`).
- Note the mixed styling honestly: Tailwind utilities in the catalog, Material in the admin. Tailwind's preflight resets and Material styles can fight; in a real design system you'd choose one primary.

**My notes**

-

---

## 6. Testing

### The pyramid (and what the POC has)

| Level | Tool | Speed | POC |
| --- | --- | --- | --- |
| Unit: pure logic | Vitest | ms | [`cart.logic.spec.ts`](../../shoplab-poc/src/app/core/cart/cart.logic.spec.ts), pipe, validator |
| Unit: services/stores/guards/interceptors | Vitest + TestBed | ms | cart store, [`auth.guard.spec.ts`](../../shoplab-poc/src/app/core/auth/auth.guard.spec.ts), [`http-interceptors.spec.ts`](../../shoplab-poc/src/app/core/http/http-interceptors.spec.ts), resolver |
| Component, user-centric | Angular Testing Library | 10s of ms | [`product-card.spec.ts`](../../shoplab-poc/src/app/shared/ui/product-card.spec.ts), [`checkout.page.spec.ts`](../../shoplab-poc/src/app/features/checkout/checkout.page.spec.ts) |
| Component, Material | Harnesses | 10s of ms | [`confirm-dialog.spec.ts`](../../shoplab-poc/src/app/shared/ui/confirm-dialog.spec.ts), admin page spec |
| End to end | Playwright | seconds | [`e2e/shop.spec.ts`](../../shoplab-poc/e2e/shop.spec.ts) (7 tests, real API + real browser) |

**Rule:** test at the **lowest level that can catch the bug**; add one E2E per critical journey, not per feature.

### Inside each tool

- **Vitest runner:** Angular 21's default `@angular/build:unit-test` builder compiles specs with the app's esbuild pipeline and runs them in Vitest with **jsdom** (no browser). Globals (`describe/it/expect/vi`) come from `vitest/globals`; `vi.fn()` replaces `jest.fn()`. (Jest works too; Angular's own default is Vitest now.) Config: [`angular.json` → `test`](../../shoplab-poc/angular.json) + [`tsconfig.spec.json`](../../shoplab-poc/tsconfig.spec.json).
- **Zoneless testing:** no `fakeAsync`. Use `await fixture.whenStable()` and `TestBed.tick()` to flush effects. A **pending HTTP request keeps the app unstable**, so `whenStable()` hangs until you flush it (we hit this in the admin spec).
- **Angular Testing Library (ATL):** wraps TestBed; philosophy **"test the way users use it"**: query by role/label/text (`getByRole('button', {name: /add/i})`), act with `userEvent`, assert what's visible. It avoids coupling tests to CSS classes and component internals, so refactors don't break them. Prefer `getByRole` > `getByLabelText` > `getByText` > `data-testid`.
- **Component harnesses:** Material/CDK ship `*Harness` classes (`MatButtonHarness`, `MatTableHarness`, `MatDialogHarness`) that hide DOM structure behind an API (`harness.click()`, `table.getRows()`). Write your own for your design-system components. Gotcha: jsdom has no CSS animations, so provide `{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }` or dialogs never "finish" closing.
- **Playwright:** drives a real browser against the real stack. Auto-waits for elements (no manual sleeps), each test gets a fresh isolated context, traces on failure (`npx playwright show-trace`). The config uses installed Edge (`channel: 'msedge'`) so nothing is downloaded. Lessons recorded from the first run: don't `goto` right after clicking a login button (it aborts the request: wait for a visible post-login element); an `addInitScript` that clears storage re-runs on every navigation.
- **Coverage:** `npm run test -- --coverage` (needs `@vitest/coverage-v8`, installed). Current numbers are in the capstone. Coverage finds _untested code_, not _tested behaviour_: 100 % with no assertions is worthless. The POC's weak spots (the product form dialog, `AuthService`, `OrderService`) are visible in the report: your exercise is to close one.

### AI-generated tests: how to review them

Ask an assistant: "write unit tests for `cart.store.ts`", then **review before trusting**:

- [ ] Do assertions check **behaviour** or just re-state the implementation (mirror tests)?
- [ ] Hallucinated APIs (jest vs vitest, `fakeAsync` in a zoneless app, `async` pipe tricks)? Compile and read errors.
- [ ] Missing edge cases (out of stock, empty cart, mutation)? Mutate the code (comment out a clamp) and see whether any test fails; if none, the tests are decoration.
- [ ] Over-mocking: does it mock the very thing under test?
- [ ] Flaky constructs: real timers, arbitrary `setTimeout` waits.
- [ ] Record in your note what it got right/wrong. **Real data point from building the POC:** hand-written `cart.logic.spec.ts` found an actual bug (an out-of-stock product could be added) that the UI hid by disabling the button.

**Try it (25 min):** (1) `npm test` (29 tests). (2) `npm run e2e` (needs API running + seeded). (3) Pick the product form dialog, ask an AI for a spec, review with the checklist, fix it, commit. (4) Break `clamp()` on purpose and see which tests fail.

**My notes**

-

---

## 7. Capstone

Write [`docs/CAPSTONE.md`](../CAPSTONE.md) (a skeleton with real numbers is pre-filled) covering: the modernised app, metrics summary, **migration playbook** (distilled from [m2-upgrade-log.md](./m2-upgrade-log.md)), lessons learned. Then rehearse the **10-minute demo**:

| Min | Show |
| --- | --- |
| 0–2 | The legacy app (`legacy-shop` at v16: NgModules, `*ngIf`, class guard) and the upgrade log table |
| 2–4 | `ng update` steps, schematics, what you did by hand |
| 4–7 | ShopLab POC: guards/interceptor, signals cart, `@defer`, SSR (`curl` shows real HTML), admin with DI override |
| 7–9 | Metrics: bundle before/after, Lighthouse rows, budget failing a build |
| 9–10 | Tests (29 unit/component, 7 E2E), lint boundary failing, lessons |

---

## Adjacent topics (a glance)

- **Storybook** for documenting components in isolation; **Chromatic/Playwright screenshots** for visual regression.
- **CI:** one pipeline running `lint → test → build (budgets) → e2e`; Nx `affected` for monorepos.
- **Accessibility testing:** `angular-eslint` template a11y rules (on in the POC), `axe-core` in Playwright.
- **Error monitoring:** a custom `ErrorHandler` that reports to Sentry or similar.

---

## Feature checklist

- [ ] Admin is lazy, behind `canMatch`, built with Material table/dialog/form fields
- [ ] Smart container + presentational components in admin
- [ ] `API_BASE_URL` token; `ProductRepository` swappable; route-level provider override demonstrated
- [ ] Unit + ATL + harness + Playwright tests green locally
- [ ] One AI-generated batch reviewed and annotated
- [ ] Coverage report read; target stated (e.g. 80 % on `core` and `features`) and honest about the gap
- [ ] Lint fails on a cross-feature import (proved)
- [ ] ADR written; capstone complete and linking all milestone notes

## Definition of done

- [ ] All tests green locally, E2E included
- [ ] Architecture rules enforced by tooling, not convention
- [ ] I can draw the DI resolution order and say which injector answered in the three demos
- [ ] Capstone and 10-minute demo rehearsed once

## Concepts in my own words

| Concept | In my own words |
| --- | --- |
| Dependency rule (feature → core → shared) |  |
| Smart vs. presentational |  |
| DI resolution order |  |
| `InjectionToken`, `providedIn: 'root'` |  |
| Swappable repository |  |
| Nx boundaries vs. lint regex |  |
| Micro-frontends: when not |  |
| Testing Library vs. harness vs. Playwright |  |

## Resources

- [DI guide](https://angular.dev/guide/di) · [Hierarchical injectors](https://angular.dev/guide/di/hierarchical-dependency-injection) · [Testing](https://angular.dev/guide/testing) · [Component harnesses](https://angular.dev/guide/testing/component-harnesses-overview)
- [Angular Testing Library](https://testing-library.com/docs/angular-testing-library/intro) · [Playwright](https://playwright.dev/docs/intro) · [Vitest](https://vitest.dev)
- [Nx module boundaries](https://nx.dev/features/enforce-module-boundaries) · [Native Federation](https://www.npmjs.com/package/@angular-architects/native-federation) · [Material](https://material.angular.dev) · [CDK](https://material.angular.dev/cdk/categories)
