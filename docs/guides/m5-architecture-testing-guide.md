# Milestone 5 Guide: Architecture, Testing & Capstone

> A self-contained learning guide for **Milestone 5** of the ShopLab roadmap. It assumes basic JavaScript plus your M0 to M4 notes (components, DI basics, routing, `HttpClient`, signals, zoneless, lazy loading). Read it once top to bottom, then use sections 10 (cheat sheet) and 11 (self-check) for revision.

**Written for:** Angular **21.2** (`@angular/core` 21.2.26, `@angular/material` / `cdk` 21.2.x, `@testing-library/angular` 19.6, Vitest 4.1, Playwright 1.65 in `shoplab-poc`).
**Companion files:** [ROADMAP.md → Milestone 5](../ROADMAP.md) · [m5-architecture-testing.md](../learnings/m5-architecture-testing.md) (your workbook) · [CAPSTONE.md](../CAPSTONE.md) · [ADR 0001](../adr/0001-no-micro-frontends.md) · [m2 guide](./m2-modern-foundations-upgrade-guide.md) · [m3 guide](./m3-signals-reactive-state-guide.md) · [m4 guide](./m4-performance-rendering-guide.md) · code in [`shoplab-poc/`](../../shoplab-poc), [`legacy-shop/`](../../legacy-shop).

> **Version honesty box.**
> 1. **Checked in your repo** (`node_modules/@angular/core/types/core.d.ts`, v21.2.26): `provideAppInitializer`, `provideEnvironmentInitializer`, `runInInjectionContext`, `createEnvironmentInjector` and `InjectOptions` (`optional`, `self`, `skipSelf`, `host`) exist. `ENVIRONMENT_INITIALIZER` and `APP_INITIALIZER` are **deprecated**. `providedIn: 'any'` and `providedIn: SomeNgModule` are deprecated; `'root'` and `'platform'` are supported. `TestBed.tick()` exists (`flushEffects()` is deprecated in its favour).
> 2. **Ran on this machine:** `npm test` in `shoplab-poc` → **10 test files, 29 tests passed** (Vitest 4.1.12 via `@angular/build:unit-test`, about 10 s). `npm test -- --coverage` → 68.73 % statements, 63.7 % branches, 69.51 % lines (matches your capstone). The three boundary lint proofs (`shared`→`core`, `core`→`features`, `feature`→`feature`) each fail `eslint` with the expected message.
> 3. **Confirmed by web search:** Vitest is the default runner for new CLI projects; zoneless is stable since 20.2 and default in v21; Nx's rule is `@nx/enforce-module-boundaries` with tags.
> 4. **Not verified by running:** the Playwright E2E suite (needs API + seeded DB; capstone numbers come from your earlier run) and every Nx / Native Federation command (not installed; marked "check the current docs").
> 5. **Angular 22** is current (Dec 2026). This guide targets 21.2 because your repo runs it. See the M4 guide's version box for v22 notes (e.g. OnPush default).

---

## 1. What you will be able to do after this

1. **Organise** an app by feature with one-way layers (`feature → core → shared`) and **split** a screen into smart and presentational components.
2. **Explain and draw** DI resolution order (element → route/environment → root → platform) and say *which injector answered* in each ShopLab demo.
3. **Create and use** an `InjectionToken`, choose between `useClass` / `useValue` / `useFactory` / `useExisting`, and **swap an implementation** in one place.
4. **Build** a lazy admin area with Material and CDK, and explain what CDK gives you that Material does not.
5. **Enforce architecture with tooling** (ESLint rules that fail the build) and explain what Nx adds.
6. **Decide** whether micro-frontends are worth it and record it as an ADR.
7. **Write a layered test suite**: Vitest unit, Angular Testing Library (ATL) component, Material harness, Playwright E2E, and read coverage honestly.
8. **Review AI-generated tests** and **present** the whole journey in a capstone and a 10-minute demo.

---

## 2. Prerequisites and basics refresher

Short on purpose. Skim it; come back if a term confuses you later.

**TypeScript: class vs interface vs abstract class.** An `interface` is erased at runtime; an `abstract class` survives as a real JS class. DI looks things up at runtime by a *token*, so an interface cannot be a token but an abstract class can. That is why `ProductRepository` is an abstract class (4.3).

**DI in one minute.** A class *asks for* what it needs (`inject(ProductRepository)`) instead of building it (`new HttpProductRepository()`), so you can replace it in tests or per environment.

| Term | Meaning |
|---|---|
| **Token** | The key you ask with: a class or an `InjectionToken`. |
| **Provider** | Rule for how to build the value for a token (`{ provide, useClass … }`). |
| **Injector** | Holds providers and caches created values. |
| **Injection context** | Where `inject()` is legal: field initialisers/constructors of Angular-created classes, factory functions, functional guards/resolvers/interceptors, `runInInjectionContext`. Outside it: **NG0203**. |
| **Singleton (per injector)** | One instance per injector, shared by everything below it. |

**Earlier milestones you rely on:**

| From | Used in M5 for |
|---|---|
| M0/M1 | Components, templates, routing, reactive forms, `HttpClient` (admin page, dialogs, forms) |
| M2 | Standalone components, functional guards/interceptors, `inject()`, `app.config.ts` = **composition root** |
| M3 | Signals, `input()`/`output()`, `rxResource`, SignalStore cart (presentational components, admin page, cart tests) |
| M4 | OnPush, **zoneless**, lazy routes, `@defer`, budgets (tests must run zoneless; admin chunk is lazy) |

**jsdom.** Unit tests run in **jsdom**, a JS re-implementation of the DOM inside Node: fast, but no layout, real animations or `IntersectionObserver`. Hence Material dialogs need `animationsDisabled` in tests (4.9), you still need a few real-browser E2E tests (4.10), and "passes in jsdom" does not prove "looks right".

**Waiting in tests:** `await` Promises (`userEvent`, `fixture.whenStable()`), `firstValueFrom(obs$)`, or `HttpTestingController.flush(...)` (the test *is* the server).

**Tooling words:** *npm script* (named command in `package.json`), *ESLint flat config* (`eslint.config.mjs`), *builder* (CLI piece doing a task, e.g. `@angular/build:unit-test`), *monorepo* (one repo, many apps/libs).

> **Remember:** the roadmap's rule for M5 is *"architecture rules enforced by tooling, not just convention"*. A lint rule that fails the build does not fade under deadline pressure.

---

## 3. Big picture

### 3.1 The problem M5 solves

By M4 ShopLab *works and is fast*. A working app can still be a trap:

| Without... | You get |
|---|---|
| Structure | Every file imports every file; a cart change breaks checkout, header, admin. |
| DI discipline | Components build their own HTTP clients/URLs: untestable without a server, no offline mode. |
| Layered tests | Either too slow (all E2E) or too blind (all mocked). |
| A written decision | The team re-argues "micro-frontends?" every quarter. |

### 3.2 Mental model: three layers, one direction

```text
 features/  catalog cart checkout auth admin about   ← business capabilities (lazy areas)
     │ may import ↓ (never sideways)
 core/      auth, interceptors, cart store, product repository, tokens   ← app-wide singletons
     │ may import ↓
 shared/    models, pipes, dumb UI                    ← knows nothing above it

 Rule: arrows only point DOWN. A feature never imports another feature.
 When two features need the same thing, it MOVES DOWN (cart store lives in core/).
```

### 3.3 Mental model: the injector tree

```text
  Platform injector            (rare)
        ▲
  Root environment injector    ← app.config.ts providers + providedIn:'root'
        ▲
  Route environment injector   ← `providers: [...]` on a route (admin.routes.ts: PRICE_FORMAT override)
        ▲
  Element injector tree        ← `providers`/`viewProviders` on components & directives (follows the DOM)

  A component asking for X: own element injector → parent elements → route env injectors (nearest first)
  → root → platform → not found: NullInjectorError (NG0201), or default if `{ optional: true }`.
  The NEAREST provider wins.
```

### 3.4 Mental model: the testing pyramid

```text
            ▲  few, slow, real browser + API
           ╱ ╲   Playwright E2E        (7 tests: one per critical journey)
          ╱───╲
         ╱     ╲ Component tests       (ATL + Material harnesses)
        ╱───────╲
       ╱         ╲ Unit tests          (Vitest: pure functions, services, guards, interceptors, pipes)
      many, fast, cheap
  Rule: test at the LOWEST level that can catch the bug. One E2E per critical journey, not per feature.
```

### 3.5 How the pieces connect

Layers make DI choices matter → DI swapping makes tests cheap → cheap tests + lint boundaries make refactoring safe → safe refactoring *is* modernisation → the capstone records it.

---

## 4. The roadmap topics

Learning order: structure (4.1), DI (4.2, 4.3), tooling around structure (4.4, 4.5), UI building blocks (4.6), testing (4.7 to 4.12), capstone (4.13).

---

### 4.1 Feature-based structure, smart vs presentational components, domain boundaries

#### What it is

Group code **by what the business does** (catalog, cart, checkout, admin), not by file type. Inside a screen, split **smart** components (fetch data, decide) from **presentational** ones (only display what they are given). Like a hospital organised in departments, each with its own front desk (route file).

#### Why you need it

The owner says "remove About, give Admin to another team". By feature: delete `features/about/`, hand over `features/admin/`. By type (`components/`, `services/` with 200 files each): hunt through every folder.

#### Basic example

ShopLab's real layout (`shoplab-poc/src/app`):

```text
src/app/
  core/       auth/ cart/ config/ data/ http/ live/        (singletons; may use shared)
  shared/     models/ pipes/ ui/                           (uses nothing above it)
  features/   catalog/ cart/ checkout/ auth/ admin/ about/ (use core+shared, never each other)
  app.config.ts   app.routes.ts   app.ts
```

```ts
// features/admin/product-table.ts  — PRESENTATIONAL
export class ProductTable {
  readonly products = input.required<Product[]>();  // data IN
  readonly edit = output<Product>();                 // intent OUT
  readonly remove = output<Product>();
}
```

```ts
// features/admin/admin-products.page.ts  — SMART (excerpt)
export class AdminProductsPage {
  private readonly repository = inject(ProductRepository);
  private readonly dialog = inject(MatDialog);
  protected readonly products = rxResource({ /* loads data */ });
  protected confirmRemove(product: Product) { /* dialog → repository.remove → reload */ }
}
```
```html
<app-product-table [products]="products.value().data" (edit)="openForm($event)" (remove)="confirmRemove($event)" />
```

The table *cannot* exist without data and never fetches it; on "Edit" it only announces intent. The page owns side effects.

#### How it works internally

1. **Inputs are signals.** With OnPush, the child is re-checked only when an input signal, a template event, or a signal it read changes (M4).
2. **Outputs are emitters.** `output()` creates an `OutputEmitterRef`; the parent's `(edit)` subscribes on view creation and Angular unsubscribes on destroy.
3. **Lazy loading is the physical boundary.** `loadChildren: () => import(...)` makes esbuild create a chunk of everything reachable only from that file. If catalog imported an admin file, it would be pulled into catalog's chunk: the rule protects the M4 performance win.
4. **Lint is a static check on import strings** (`no-restricted-imports` on the syntax tree); it never runs your code.

#### Real-world example: the dependency rule, enforced

[`eslint.config.mjs`](../../shoplab-poc/eslint.config.mjs) turns the 3.2 picture into errors:

```js
// shoplab-poc/eslint.config.mjs (excerpt)
const FEATURES = ['catalog', 'cart', 'checkout', 'auth', 'admin', 'about'];
const restrict = (regexes, message) => ({
  'no-restricted-imports': ['error', { patterns: regexes.map((regex) => ({ regex, message })) }],
});
const layer = (names) => String.raw`^(\.\.?/)+(.*/)?(${names.join('|')})(/|$)`;      // relative path with core/ or features/
const siblings = (names) => String.raw`^(\.\./)+(features/)?(${names.join('|')})(/|$)`; // ../cart/x (NOT ../../core/cart/x)

{ files: ['src/app/shared/**/*.ts'], ignores: ['**/*.spec.ts'],
  rules: restrict([layer(['core', 'features'])], 'shared must not depend on core or features.') },
{ files: ['src/app/core/**/*.ts'], ignores: ['**/*.spec.ts'],
  rules: restrict([layer(['features'])], 'core must not depend on features.') },
...FEATURES.map((feature) => ({
  files: [`src/app/features/${feature}/**/*.ts`], ignores: ['**/*.spec.ts'],
  rules: restrict([siblings(FEATURES.filter((o) => o !== feature))],
    `Feature "${feature}" must not import another feature. Move shared code to core/ or shared/.`),
})),
```

The regexes match only **relative** specifiers, so `@angular/core/testing` is never caught. Spec files are exempt (tests legitimately cross layers).

**Prove it** (the three boundary proofs were run and fail as expected). Temporary file:

```ts
// shoplab-poc/src/app/features/catalog/bad.ts
import { CartPage } from '../cart/cart.page';
export const x = CartPage;
```
```powershell
cd shoplab-poc; npm run lint
```
Expected: error ending `Feature "catalog" must not import another feature. Move shared code to core/ or shared/.` Delete the file afterwards.

#### Variations and options

**Rules of thumb:** by feature once you have 3+ areas or 2+ devs; stateful/app-wide code in `core/`, pure/dumb in `shared/`; promote code when **2+ features** use it; enforce with lint (ShopLab) or Nx tags (4.4), not review alone.

| | Smart (container/page) | Presentational (dumb/UI) |
|---|---|---|
| Knows about | services, router, stores, dialogs | only inputs and outputs |
| ShopLab | `ProductListPage`, `AdminProductsPage` | `ProductCard`, `ProductTable`, `QuantityStepper` |
| Test with | fake (in-memory) repository | render + click, assert output emitted |
| Reuse | low | high |

> "Smart/dumb" is a convention, not an Angular concept (older name: container/presentational).

#### Common mistakes and gotchas

1. **"Dumb" component fetches data** (`inject(HttpClient)` inside `ProductTable`): not reusable, every test needs an HTTP mock. Fix: `input()` + fetch in the parent.
2. **Feature imports a sibling "just once"** (`import { CartBadge } from '../cart/cart-badge'`): lint error, ties two lazy chunks. Fix: move **down** (`shared/ui/cart-badge.ts`, state in `core/cart/`).
3. **`shared` imports `core` "because the pipe needs the user"**: creates a cycle. Fix: pass the value via `input`, or inject a **token** declared in `shared/` (like `PRICE_FORMAT`) that `core`/features provide.
4. **God smart component** (600 lines). Fix: extract presentational pieces first.

#### Best practices

One folder per feature with a **single entry point** (its `*.routes.ts`). · Presentational: `input()`/`output()` only, `OnPush`, no service injection. · Put the fix in the lint message so the error teaches. · Promote on the **second** use ("rule of two"). · Avoid barrel files (`index.ts`) that re-export everything: they hide the import graph.

#### Mini exercise

`QuantityStepper` (in `shared/ui`) wants live stock from `StockLiveService` (in `core/live`). Which rule does a direct import break, and how do you fix it?

<details><summary>Solution</summary>

`shared` must not import `core`. Preferred fix: add `input<number>()` named `max`; the **smart parent** passes `liveStock()` in. Heavier alternative: declare an `InjectionToken` in `shared/` and let `core` provide it.
</details>

---

### 4.2 Advanced dependency injection

The densest topic of the milestone; we build it in small steps.

#### What it is

DI is how Angular *finds or creates* the objects your code asks for. "Advanced" means knowing **which injector** answers, **how to describe** a dependency that is not a class (config value, interface), and **how to override** a dependency for part of the app. Like a company: ask your team desk, then the regional office, then head office; a team that buys its own stapler stops asking upwards. The nearest one wins.

#### Why you need it

| ShopLab scenario | Tool |
|---|---|
| API URL differs between local/staging/production | **config token** (`API_BASE_URL`) |
| Admin page must be testable without a server | **swappable implementation** (`ProductRepository`) |
| Admin table prints `USD 12.00`, catalog prints `$12.00`, same pipe | **hierarchical override** (`PRICE_FORMAT`) |

#### Basic example

```ts
// core/config/api-base-url.token.ts  (real file)
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',                         // registered in the root injector automatically
  factory: () => 'http://localhost:3000/api',  // the default value
});
const baseUrl = inject(API_BASE_URL);          // in an injection context
// override in app.config.ts providers:
{ provide: API_BASE_URL, useValue: '/api' }
```

- `<string>` is the value's *type*; `'API_BASE_URL'` is only a **debug label** (two tokens with the same label are still different keys).
- `providedIn: 'root'` + `factory` gives a lazily-registered **default**.
- `{ provide, useValue }` is a **provider object**; one at the same level or nearer replaces the default.

#### How it works internally

An injector is roughly a `Map<token, record>` plus a parent pointer; a record holds a ready value or a factory.

```text
inject(T, flags):
  injector = current injector
  loop: if injector has a record for T:
          if no value yet → call factory (may call inject()), cache the value in THIS injector
          return it
        injector = injector.parent        (flags: self/host stop early; skipSelf skips the first step)
  nothing found: optional → null, else throw NullInjectorError (NG0201)
```

Angular runs **two trees**, searched in a fixed order:

| Tree | Made of | Built from |
|---|---|---|
| **Element injectors** | one per DOM element with directives/components (follows the template) | `providers` / `viewProviders` on `@Component`/`@Directive` |
| **Environment injectors** | platform, root (`ApplicationConfig.providers` + `providedIn: 'root'`), **route** injectors | `providers` on a route (and lazy `loadChildren` roots) |

Order: **element injector → parent elements → route environment injector → … → root → platform**. Nearest provider wins. Providers are only *recipes*; the instance is created on the **first** `inject()`. That is also why `providedIn: 'root'` is **tree-shakable** (registration is attached to the class, not a central array). `useFactory` runs inside an injection context, so it may call `inject()`.

#### Real-world example: the three DI demos in ShopLab

| Demo | What | Answering injector |
|---|---|---|
| 1. Config token | [`api-base-url.token.ts`](../../shoplab-poc/src/app/core/config/api-base-url.token.ts), read by `HttpProductRepository`, both interceptors, image loader, admin page. Tests: `{ provide: API_BASE_URL, useValue: 'http://api.test/api' }` (`http-interceptors.spec.ts`) | **root** (default factory) unless a test overrides |
| 2. Swappable repository | Section 4.3 | root (`app.config.ts`); in tests `TestBed`'s injector |
| 3. Hierarchical override | Below | **route** injector in admin, **root** elsewhere |

```ts
// shared/pipes/price-format.pipe.ts (excerpt)
export const PRICE_FORMAT = new InjectionToken<PriceFormat>('PRICE_FORMAT', {
  providedIn: 'root',
  factory: () => ({ currency: 'USD', display: 'symbol' }),   // → "$12.00"
});
@Pipe({ name: 'priceFormat' })
export class PriceFormatPipe {
  private readonly format = inject(PRICE_FORMAT);
  transform(value: number | null | undefined): string { /* Intl.NumberFormat … */ }
}
```
```ts
// features/admin/admin.routes.ts (real file)
export const ADMIN_ROUTES: Routes = [{
  path: '',
  title: 'Admin · ShopLab',
  providers: [{ provide: PRICE_FORMAT, useValue: { currency: 'USD', display: 'code' } }], // ← route injector
  loadComponent: () => import('./admin-products.page').then((m) => m.AdminProductsPage),
}];
```

Result: `ProductTable` (admin) renders `USD 12.00`; `ProductCard` (catalog) renders `$12.00`. **Same pipe class, different injector answered.**

```text
 Admin table:  PriceFormatPipe ─► element injectors (none) ─► ROUTE injector (admin.routes.ts) ✔ "USD 12.00"
 Catalog card: PriceFormatPipe ─► element injectors (none) ─► catalog route (none) ─► ROOT (default) ✔ "$12.00"
```

> **Roadmap note.** Feature A also asks for a **component-level** provider. ShopLab demonstrates the **route-level** one; the component-level version below is **suggested, not in the repo**.

```ts
// Component-level override (suggested; not in the repo)
@Component({ selector: 'app-admin-price-preview', imports: [PriceFormatPipe],
  providers: [{ provide: PRICE_FORMAT, useValue: { currency: 'EUR', display: 'code' } }],  // element injector
  template: `{{ 12 | priceFormat }}` })   // "EUR 12.00" only in this subtree
export class AdminPricePreview {}
```

#### Variations and options

**Provider shapes:**

| Shape | Meaning | Typical use |
|---|---|---|
| `{ provide: T, useClass: C }` | Build `C` (its `inject()` calls work) | Choose an implementation class |
| `{ provide: T, useValue: v }` | Exactly this value | Config, constants, test fakes |
| `{ provide: T, useFactory: fn }` | Call `fn` (may use `inject()`) | Logic/runtime data; constructors with non-injectable args |
| `{ provide: T, useExisting: Other }` | Alias to `Other`'s instance | One instance, two names |
| `{ …, multi: true }` | Providers collect into an **array** | Plug-in lists (validators) |
| Bare `Foo` in `providers` | Shorthand for `useClass: Foo` | Component-scoped services |

**Where a provider can live:**

| Place | Scope | Lifetime |
|---|---|---|
| `providedIn: 'root'` (class or token) | whole app, **tree-shakable** | app |
| `ApplicationConfig.providers` | whole app | app |
| `providers` on a **route** | that route subtree (lazy roots get their own injector) | while the route injector lives |
| `providers` on a **component/directive** | that element + descendants | **per component instance** |
| `viewProviders` on a component | its own view only, **not** projected `<ng-content>` | same |

> **Legacy:** `providedIn: 'any'` / `SomeNgModule` are **deprecated**; `@NgModule` `providers`/`forRoot()` are replaced by `provideXyz()` functions returning `EnvironmentProviders`/`Provider[]`.

**`inject()` options** (replace `@Self/@SkipSelf/@Host/@Optional`): `{ optional: true }` returns `null` instead of throwing; `{ self: true }` only this element's injector; `{ skipSelf: true }` start at the parent; `{ host: true }` stop at the host component.

**Startup/creation hooks:** `provideAppInitializer(fn)` runs before app start (a returned Promise/Observable blocks bootstrap; e.g. `provideAppInitializer(() => inject(ConfigService).load())`, not in the repo); `provideEnvironmentInitializer(fn)` runs when an environment injector is created; `runInInjectionContext(injector, fn)` lets non-Angular functions (tests) call `inject()`; `createEnvironmentInjector` builds a dynamic child injector (rare). `APP_INITIALIZER` / `ENVIRONMENT_INITIALIZER` are **deprecated**.

**`providedIn: 'root'` vs `providers: [Svc]` in `app.config.ts`:** root is tree-shakable and sits next to the class (use for one obvious app-wide implementation); the config list always bundles but keeps the *choice of implementation* in the composition root (use for the repository).

#### Common mistakes and gotchas

1. **`inject()` outside an injection context (NG0203).**
   ```ts
   // ❌ save() { const http = inject(HttpClient); }   // runs later from a click: no context
   // ✅
   private readonly http = inject(HttpClient);          // field initialiser = injection context
   ```
2. **Override in the wrong place.** `providers` on the *catalog* page does not change admin. A provider affects only its subtree; put it on an **ancestor** of every consumer.
3. **Interface as a token.** `inject(ProductRepo)` where `ProductRepo` is an `interface` is a type error (erased at runtime). Use an **abstract class** or `InjectionToken<ProductRepo>`.
4. **Circular dependency (NG0200).** `A` injects `B`, `B` injects `A`. Extract the shared part into a third service.
5. **Expecting a component's `providers` service to be shared.** Two `<app-widget>` instances get **two** `CounterService` instances (one per element). For sharing, use `providedIn: 'root'`.
6. **`useClass` with a non-injectable constructor arg** (`new InMemoryProductRepository(seed)`). Use `useFactory: () => new InMemoryProductRepository(seed)` (what ShopLab does).

#### Best practices

Make app-level decisions in **one file** (`app.config.ts`, the **composition root**). · Wrap provider groups in `provideXyz()` functions. · Depend on **abstractions** at boundaries (data access, config); concrete classes inside a feature. · Prefer `inject()` over constructor parameters (`prefer-inject` lint is on). · **Avoid** `new SomeService()` in components, global mutable singletons, and the Service Locator (injecting `Injector` and calling `get()` everywhere).

#### Mini exercise

What happens if you add `{ provide: PRICE_FORMAT, useValue: { currency: 'EUR', display: 'code' } }` to the root `providers`? Does the admin table still say `USD`?

<details><summary>Solution</summary>

Every page without a nearer provider changes to `EUR …` (catalog, cart, checkout). The **admin table still says `USD 12.00`**: the route-level provider is nearer than root. Nearest wins.
</details>

---

### 4.3 The swappable `ProductRepository` and the `API_BASE_URL` token (Feature A, the DI part)

#### What it is

The **repository pattern**: one object (`ProductRepository`) is the *only* way the app talks about products; how it gets them (HTTP, memory) is hidden. Like a librarian: you ask for a book, not caring where it comes from.

#### Why you need it

The admin page must be testable without a backend, and the app might need offline mode. If the page injected `HttpClient` directly, every test would need `HttpTestingController` choreography and URLs would leak into UI code.

#### Basic example

```ts
// core/data/product.repository.ts  (real file)
export abstract class ProductRepository {
  abstract list(query?: ProductQuery): Observable<Paginated<Product>>;
  abstract get(id: number): Observable<Product>;
  abstract create(draft: ProductDraft): Observable<Product>;
  abstract update(id: number, draft: Partial<ProductDraft>): Observable<Product>;
  abstract remove(id: number): Observable<void>;
}
```
```ts
// core/data/http-product.repository.ts  (excerpt)
@Injectable()
export class HttpProductRepository extends ProductRepository {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/products`;
  override get(id: number) { return this.http.get<Product>(`${this.url}/${id}`); }
  /* list, create, update, remove … */
}
```
```ts
// core/data/product-providers.ts  (real file)
export function provideProductRepository(): Provider {
  return { provide: ProductRepository, useClass: HttpProductRepository };                       // production
}
export function provideInMemoryProducts(seed?: Product[]): Provider {
  return { provide: ProductRepository, useFactory: () => new InMemoryProductRepository(seed) }; // tests / offline
}
// app.config.ts: the ONE place the choice is made
providers: [ /* … */ provideProductRepository(), provideProductImageLoader() ]
```

- The abstract class is both the **contract** and the **token** (it exists at runtime).
- `override` guards against typos. `useFactory` is needed because the in-memory class takes a plain array.

#### How it works internally

`inject(ProductRepository)` finds the provider record whose token is that class; its factory builds `HttpProductRepository` (with `inject()` working inside). The instance is cached in the **root** injector, so all consumers share one. Consumers are typed as `ProductRepository`, so they can only use contract methods. In a test, `TestBed.configureTestingModule({ providers: [provideInMemoryProducts(...)] })` builds a **fresh injector** answering the same token differently; the page does not change.

#### Real-world example: the admin page, end to end

```ts
// features/admin/admin-products.page.ts (excerpt)
private readonly version = signal(0);                   // bump to reload after a write
protected readonly products = rxResource({
  params: () => this.version(),
  stream: () => this.repository.list({ limit: 50, sort: 'newest' }),
});
// confirmRemove: dialog.open(ConfirmDialog).afterClosed().pipe(filter(Boolean), switchMap(() => repository.remove(id)))
//   → snackbar → version.update(v => v + 1) → rxResource reloads
```

Flow: Delete → confirm dialog → `filter(Boolean)` drops "cancel" → repository call → snackbar → `version` changes → table reloads.

#### Variations and options

| Need | Approach |
|---|---|
| Implementation per environment | `provideProductRepository()` vs `provideInMemoryProducts()` in different configs, or `useFactory` reading a flag |
| Per route | `providers: [provideInMemoryProducts()]` on a route |
| Abstraction is a function/value | `InjectionToken<Fn>` |
| Third-party class you cannot edit | Own token + `useFactory` adapter |

Abstract class as key: little boilerplate, can carry default behaviour (rich services). `InjectionToken<Interface>`: for config values, functions, plain data.

#### Common mistakes and gotchas

1. **Consumers import the concrete class** (`inject(HttpProductRepository)`): the swap stops working. Use `inject(ProductRepository)`.
2. **No provider in a test** → `NullInjectorError: No provider for ProductRepository` (NG0201). An abstract class has no `providedIn`; add `provideInMemoryProducts()`.
3. **The in-memory fake drifts from HTTP.** It returns a 404 `HttpErrorResponse` for unknown ids *on purpose* so the resolver's `catchError` path is tested faithfully. A fake kinder than the real thing hides production bugs.
4. **Forgetting `@Injectable()` on `HttpProductRepository`.** It uses `inject()` in field initialisers, so Angular must construct it. The in-memory class is not decorated (built only by the factory).

#### Best practices

Keep the contract small and in domain language (`list`, `get`), not HTTP language. · One **in-memory fake that mirrors failure modes** beats ten ad-hoc mocks. · Export `provideXyz()` functions rather than making callers know provider shapes. · **Avoid** repositories that leak transport details (`HttpResponse`, `HttpParams`).

#### Mini exercise

Write `provideProductRepositoryFor(mode: 'http' | 'memory')` returning the right provider.

<details><summary>Solution</summary>

```ts
// core/data/product-providers.ts  (addition)
export function provideProductRepositoryFor(mode: 'http' | 'memory'): Provider {
  return mode === 'memory' ? provideInMemoryProducts() : provideProductRepository();
}
```
</details>

---

### 4.4 Nx, module boundaries, and shared libraries

#### What it is

**Nx** is a toolkit for **monorepos** (many apps and libraries in one repo). It builds a **project graph** (who depends on whom), runs only what a change can affect (`affected`), caches task results, and can **forbid** imports that cross rules.

> **Status in your repo:** Nx is **not installed**. ShopLab enforces the *same rule* with plain ESLint (4.1). This section is concepts only; treat every Nx command as "check the current Nx docs".

#### Why you need it

ShopLab gains a second app (mobile storefront) that must reuse models and UI. Copy-pasting folders is wrong; you need real **libraries** (`libs/ui`, `libs/data-access`) with public APIs. And CI takes 20 minutes because every PR rebuilds everything.

#### Basic example

```text
apps/shop/              ← the Angular app
libs/ui/                ← dumb components     (tags: type:ui,          scope:shared)
libs/data-access/       ← repository + tokens (tags: type:data-access, scope:shared)
libs/catalog/feature/   ← catalog pages       (tags: type:feature,     scope:catalog)
```

Nx rule (shape from Nx docs, unverified here): `'@nx/enforce-module-boundaries': ['error', { depConstraints: [{ sourceTag: 'type:ui', onlyDependOnLibsWithTags: ['type:ui'] }, { sourceTag: 'scope:catalog', onlyDependOnLibsWithTags: ['scope:catalog', 'scope:shared'] }] }]`. Each library has **tags**; a constraint says "projects tagged `sourceTag` may only import projects with one of these tags". Violations fail lint, including via path aliases like `@shop/ui`.

#### How it works internally

| Piece | What it does |
|---|---|
| Project graph | Static analysis of imports → directed graph; `npx nx graph` draws it |
| Path aliases | `tsconfig.base.json` maps `@shop/ui` → the library's `index.ts` (its **public API**); deep imports are flagged: one named door |
| `nx affected -t test` | Git diff → changed projects → walk graph upwards → run only those |
| Cache | Hash of inputs (sources, config, dependency hashes, command); same hash → replay stored output; **remote cache** shares it |
| Generators | `nx g @nx/angular:library …` scaffolds a library |

#### Real-world example: what ShopLab does instead

| | ShopLab lint regex (today) | Nx tags |
|---|---|---|
| Extra dependencies | none | Nx + plugins |
| Works across | folders in one project | separate libraries |
| Understands path aliases / public API | no | yes |
| Affected / cache | no | yes |
| Several apps/teams | awkward | built for it |
| Setup | an afternoon | a migration |

**Move to Nx when:** 2+ apps sharing code, 3+ teams, or CI time hurts. **Stay with lint regex when:** one app, one team (ShopLab today). Say that trade-off in the capstone.

**Alternatives (short):** Angular CLI multi-project workspace (`ng generate library`: real libs, no affected/cache/boundaries); Turborepo (caching, not Angular-aware); `eslint-plugin-boundaries` (rule without monorepo; **plugin name not verified here**). Migrating an existing app: `npx nx init` then move folders into libraries step by step (check the current guide). Library kinds: *feature*, *ui*, *data-access*, *util*; tag by **type** and **scope**.

#### Common mistakes and gotchas

1. **Tags without constraints** enforce nothing. Add a constraint for every tag.
2. **Circular library dependency** (`ui → data-access → ui`). Extract a third lib.
3. **"Everything shared" library**: every change rebuilds everything, `affected` becomes useless. Keep libs small; promote on second use.
4. **Relative imports bypass the alias.** The Nx rule bans relative cross-lib imports.

#### Best practices

Start with **folders + lint** (your setup); adopt Nx when a concrete pain appears. · Document the tag matrix; keep library public APIs small. · **Avoid** one giant `shared` lib and deep imports into library internals.

#### Mini exercise

Write the constraint that lets the UI library import nothing except other UI libraries, and say what happens if `libs/ui` imports `libs/data-access`.

<details><summary>Solution</summary>

`{ sourceTag: 'type:ui', onlyDependOnLibsWithTags: ['type:ui'] }`. The import then fails `nx lint` on that line (a `type:ui` project may only depend on `type:ui` projects).
</details>

---

### 4.5 Micro-frontends: Module Federation and Native Federation, and when they are not worth it

#### What it is

A **micro-frontend** architecture splits one web UI into several **independently built and deployed** apps stitched together **in the browser at runtime**. A **host** (shell) loads **remotes** (feature apps). Like a shopping mall: great if the shops belong to different companies, absurd if one family runs everything.

#### Why you need it (and why you usually don't)

It solves an **organisational** problem: *many teams must release on different schedules without coordinating*. It does **not** fix a messy codebase (feature folders + lint do that cheaper) and it does **not** make things faster (usually slower).

#### Basic example

| | **Module Federation** (classic) | **Native Federation** |
|---|---|---|
| Built on | webpack `ModuleFederationPlugin` | web standards: ES modules + **import maps** |
| Works with | webpack builder | esbuild application builder (what ShopLab uses) |
| Package | `@angular-architects/module-federation` | `@angular-architects/native-federation` |

```ts
// host app: app.routes.ts (concept only; verify against the package's current docs)
{ path: 'orders',
  loadChildren: () => loadRemoteModule('orders', './routes').then((m) => m.ORDER_ROUTES) },  // downloaded at runtime from another deploy
```

It looks like a lazy route, but the code lives in a **different deployment**. The host knows only a **name** and an **exposed path**; the URL comes from a **federation manifest** (JSON) that can change without rebuilding the host.

#### How it works internally

1. Each build produces bundles **plus** a `remoteEntry.json`/manifest listing what it **exposes** and **shares** (e.g. `@angular/core`).
2. At runtime the host reads the manifest, builds an **import map**, and dynamically `import()`s the remote.
3. **Shared singletons:** `@angular/core`, router, RxJS **must exist once**; two copies break DI and change detection. Incompatible versions give warnings + duplicate bundles, or runtime errors.
4. Remote code runs in the host's injector tree; it can use host services only via the **same token** from a **shared** library.

#### Real-world example: the ShopLab decision

[ADR 0001](../adr/0001-no-micro-frontends.md): **No.**

1. One person, one deploy pipeline: no organisational problem.
2. Lazy routes already deliver the performance win: the 277 kB Material-heavy admin chunk never reaches non-admin visitors ([baseline.md](../metrics/baseline.md)).
3. Real costs: shared-version alignment at runtime, cross-app contracts (cart/session/price), failures move from **build time to runtime**, harder dev/tests, extra round trips.
4. Cheaper boundaries exist: `shared ← core ← features` + lint.

**Revisit triggers:** separate teams on different release cadences; incremental replacement of a live legacy app; whole-app build/test time still a bottleneck even with Nx caching.

#### Variations and options

| Situation | Better choice |
|---|---|
| "Our repo is a mess" | Feature folders + lint (4.1), then Nx libraries (4.4) |
| "Admin is heavy" | Lazy route (done) |
| "Teams step on each other" | Nx + CODEOWNERS + tag boundaries |
| "Teams must deploy independently" | **Micro-frontends are a candidate** |
| "Migrate big legacy app piecewise" | Candidate: legacy host + remotes for new screens |
| "Embed a whole separate app" | `<iframe>` or Web Component |

#### Common mistakes and gotchas

1. **Choosing it for "clean architecture"**: you trade a build-time import error for a runtime failure. Use cheaper boundary tools first.
2. **Duplicate Angular copies** (symptom: `NG0201` for a service that exists). Mark Angular packages as **shared singletons** with a strict version range.
3. **Cross-app state via globals** (`window.cart`). Use a shared contract library (tokens/types) or events.
4. **No fallback when a remote is down.** Catch the `import()` error and show a fallback page.

#### Best practices

Write the **decision down** (ADR) with revisit triggers, even when the answer is "no". · If adopting: single source of truth for shared versions, contract tests, a fallback UI and observability per remote. · **Avoid** adopting it just to "learn the technology".

#### Mini exercise

Name two facts that would flip ADR 0001 from "no" to "revisit".

<details><summary>Solution</summary>

Any two: a separate team owns admin and must release on its own cadence; part of a legacy app must be replaced incrementally while live; build/test time is a bottleneck even after Nx caching and `affected`.
</details>

---

### 4.6 Angular CDK, Angular Material, and design-system basics

#### What it is

| Term | Meaning |
|---|---|
| **CDK** | *Unstyled behaviour*: overlays, focus management, keyboard handling, drag-and-drop, virtual scroll, table, **testing harness** API. The engine and chassis. |
| **Angular Material** | *Styled components built on the CDK* (Material Design): buttons, table, dialog, form fields, snackbar. The finished car. |
| **Design system** | Shared **tokens** (colour, spacing, type), primitives, patterns and docs for consistent look and behaviour. |

#### Why you need it

The admin needs a table, a modal "Delete product?" that traps keyboard focus, and accessible form errors. Focus-trapping modals are a classic accessibility bug source; Material ships them tested.

#### Basic example

```ts
// shared/ui/confirm-dialog.ts  (real file)
export interface ConfirmData { title: string; message: string; confirmLabel?: string }

@Component({
  selector: 'app-confirm-dialog',
  imports: [MatDialogModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>{{ data.message }}</mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancel</button>
      <button mat-flat-button color="warn" [mat-dialog-close]="true">{{ data.confirmLabel ?? 'Confirm' }}</button>
    </mat-dialog-actions>`,
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmData>(MAT_DIALOG_DATA);   // data passed by the opener
}
// opening it (smart page)
this.dialog.open(ConfirmDialog, { data: { title: 'Delete product', message: '…', confirmLabel: 'Delete' } })
  .afterClosed().subscribe((result) => /* true if confirm was used */);
```

- `mat-dialog-title/content/actions` are directives that give styling and ARIA wiring.
- `[mat-dialog-close]="true"` closes **with that value**, which `afterClosed()` delivers.
- `MAT_DIALOG_DATA` is a DI token on the dialog's own injector (ties to 4.2).

#### How it works internally

**Overlay.** `MatDialog.open()` uses the CDK **Overlay**: a container `<div>` appended to the end of `<body>` (so no parent `overflow`/`z-index` can clip it) and a **Portal** attaches your component into it. The dialog also:

1. Creates a **child injector** with `MAT_DIALOG_DATA` and `MatDialogRef`.
2. Uses a **focus trap** (Tab cycles inside; focus restored on close).
3. Handles Escape and backdrop clicks.
4. Plays an exit animation and waits for `animationend` before destroying. **jsdom never fires `animationend`**: hence `animationsDisabled` in tests (4.9).

**Table.** `MatTable` is built on the CDK table: you declare column definitions (`matColumnDef`) with header/cell templates and a row definition listing the columns; Angular renders rows from the `dataSource`.

**Theming (Material 3).** [`material-theme.scss`](../../shoplab-poc/src/material-theme.scss):

```scss
@use '@angular/material' as mat;
html { @include mat.theme((color: mat.$azure-palette, typography: system-ui, density: 0)); }
```
This emits **CSS custom properties** (`--mat-sys-primary`, …) that Material components read. Re-brand by changing the palette; override one subtree by setting the variable there.

#### Real-world example: the admin table, dialog, and form

**Table** (`features/admin/product-table.ts`): `mat-table` with `matColumnDef` for name, category, price (through `priceFormat`), stock, actions; buttons **emit** instead of acting.

**Form dialog** (`features/admin/product-form.dialog.ts`): typed `NonNullableFormBuilder` group (`name` required + `minLength(2)`, `price`/`stock` `min(0)`, stock integer pattern); `save()` returns if invalid, else `ref.close({ ...raw, price: Number(v.price), stock: Number(v.stock) })` (numbers may arrive as strings). Template:

```html
<mat-form-field>
  <mat-label>Price</mat-label>
  <input matInput type="number" step="0.01" formControlName="price" />
  @if (form.controls.price.invalid) { <mat-error>Price must be 0 or more</mat-error> }
</mat-form-field>
```

`mat-form-field` wires label to input; Playwright's `getByLabel('Price')` works *because of that wiring*.

**Lazy-loading.** The admin route is `canMatch: [adminMatchGuard]` + `loadChildren`, so Material lives in an `admin-products-page` chunk guarded by a budget in `angular.json`:

```json
{ "type": "bundle", "name": "admin-products-page", "maximumWarning": "350kB", "maximumError": "450kB" }
```

#### Variations and options

| Need | CDK | Material |
|---|---|---|
| Modal/popup | `Overlay`, `Dialog` (unstyled) | `MatDialog`, `MatMenu`, `MatSnackBar` |
| Table | `CdkTable` | `MatTable` (+ sort, paginator) |
| Long lists / drag-drop | `CdkVirtualScrollViewport`, `cdkDrag` | (use CDK) |
| Accessibility | `FocusTrap`, `LiveAnnouncer` | built in |
| Testing | `HarnessLoader`, `ComponentHarness` | `MatButtonHarness`, `MatTableHarness`, `MatDialogHarness` |

UI approach: **Material** (accessible, themeable, harnesses; Google look, bundle weight) vs **CDK + own CSS/Tailwind** (full control, you build everything) vs other libraries (PrimeNG, Spartan UI: different test/a11y story; not covered).

> **Honest note:** the catalog uses **Tailwind**, the admin uses **Material**; Tailwind's preflight reset and Material styles can fight. A real design system picks one primary. Mixing here is a learning compromise; say so in the capstone.

#### Common mistakes and gotchas

1. **Importing the whole Material kitchen sink**: bloats the bundle. Import only what each component uses; keep Material in the lazy admin.
2. **Forgetting the theme**: unstyled components. Include `mat.theme` (in `styles` in `angular.json`).
3. **Untyped dialog data**: use `inject<ConfirmData>(MAT_DIALOG_DATA)`.
4. **Ignoring cancel in `afterClosed()`** (emits `undefined`): `filter(Boolean)` before acting.
5. **Expecting the dialog inside your component's DOM.** It is on `<body>`; `fixture.nativeElement.querySelector` will not find it. Use the **root** harness loader (4.9).

#### Best practices

Wrap Material in `shared/ui` presentational components so features depend on *your* component. · Use **tokens** (`--mat-sys-*`), not hard-coded colours. · Keep template accessibility lint rules on (`angular-eslint`). · **Avoid** styling Material's internal classes (`.mdc-…`): they change between versions.

#### Mini exercise

A product with `stock: 0` should show a warning "Out" in the table. Which component changes; does the smart page?

<details><summary>Solution</summary>

Only `ProductTable`: in the stock cell add `@if (p.stock === 0) { <span class="text-red-600">Out</span> }`. The page already passes `stock`.
</details>

---

### 4.7 Unit tests with Vitest (services and pure logic)

#### What it is

A **unit test** runs a small piece of code (function, service, pipe) in isolation and checks the result. **Vitest** is the runner: it finds `*.spec.ts`, runs `describe`/`it`, reports failures. In Angular 21 it is the default for new CLI projects via the `@angular/build:unit-test` builder.

#### Why you need it

The cart total must be exactly `0.30` for items at `0.10` and `0.20` (in JS `0.1 + 0.2 === 0.30000000000000004`). A unit test pins this, and found a *real* POC bug: an out-of-stock product could be added (the UI hid it by disabling the button, but the logic was wrong).

#### Basic example

```ts
// core/cart/cart.logic.spec.ts (excerpt: real file)
import { makeProduct } from '../data/in-memory-product.repository';
import { addToLines, countOf, subtotalOf } from './cart.logic';

describe('cart logic (pure functions)', () => {
  const lamp = makeProduct({ id: 1, price: 0.1, stock: 3 });
  const desk = makeProduct({ id: 2, price: 0.2, stock: 10 });

  it('ignores out-of-stock products', () => {
    expect(addToLines([], makeProduct({ stock: 0 }))).toEqual([]);
  });
  it('sums money without floating point drift (0.1 + 0.2)', () => {
    const lines = addToLines(addToLines([], lamp), desk);
    expect(subtotalOf(lines)).toBe(0.3);
    expect(countOf(lines)).toBe(2);
  });
});
```

- `describe`/`it`/`expect` are **globals** (`tsconfig.spec.json` has `"types": ["vitest/globals"]`).
- `makeProduct(overrides)` is a **test data factory**: a valid `Product` with only the fields you care about overridden.
- `toBe` = `Object.is` (primitives); `toEqual` = deep comparison.

```powershell
cd shoplab-poc
npm test                  # ng test --no-watch → 10 files, 29 tests passed
npm run test:watch        # re-run on save
npx ng test --include "**/cart.logic.spec.ts"   # one file (check `ng test --help`)
```

#### How it works internally

1. `ng test` runs the **`@angular/build:unit-test`** builder (`test` target in `angular.json`, `"setupFiles": ["src/test-setup.ts"]`).
2. Specs compile with the **same esbuild pipeline as the app**.
3. **Vitest** runs them in **jsdom** (no browser) in worker threads.
4. `src/test-setup.ts` registers `@testing-library/jest-dom/vitest` matchers (`toBeVisible()`, `toBeDisabled()`).
5. **Zoneless by default.** No zone.js `fakeAsync`/`tick()`: wait with Promises (`await fixture.whenStable()`) and flush effects with `TestBed.tick()`.
6. **A pending HTTP request keeps the app "unstable"**, so `whenStable()` waits until you `flush` it (the admin spec hit this, see 4.9).

**`TestBed`** builds a **fresh injector per test** from the `providers` you configure, creates components, and tears down afterwards.

```ts
// core/auth/auth.guard.spec.ts (excerpt): a functional guard is a plain function
TestBed.configureTestingModule({ providers: [
  provideRouter([]),
  { provide: AuthService, useValue: { isLoggedIn: () => user !== null, isAdmin: () => user?.role === 'admin' } },
] });
const run = (url: string) =>
  TestBed.runInInjectionContext(() => authGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot));
expect(run('/checkout')).toBe(true);
```

A functional guard calls `inject()`, so call it inside `runInInjectionContext` (the testing counterpart of 4.2's rule).

#### Real-world example: what ShopLab unit-tests

| Spec | Target | Technique |
|---|---|---|
| `cart.logic.spec.ts` | pure functions | plain asserts, no Angular |
| `price-format.pipe.spec.ts` | pipe + **token override** | `TestBed.runInInjectionContext(() => new PriceFormatPipe())` |
| `auth.guard.spec.ts` | `authGuard`, `adminMatchGuard` | fake `AuthService`, real `Router` |
| `http-interceptors.spec.ts` | both interceptors | `HttpTestingController`, `vi.fn()`, `vi.spyOn(router, 'navigate')` |
| `product.resolver.spec.ts` | resolver | in-memory repository, no mocks |
| `cart.store.spec.ts` | SignalStore | store injected from `TestBed` |

```ts
// http-interceptors.spec.ts (excerpt)
provideHttpClient(withInterceptors([timingInterceptor, authInterceptor])), provideHttpClientTesting(),
{ provide: API_BASE_URL, useValue: 'http://api.test/api' },                  // token override (4.2)
http.get('http://api.test/api/products').subscribe();
const req = controller.expectOne('http://api.test/api/products');
expect(req.request.headers.get('Authorization')).toBe('Bearer abc');
req.flush({});                                                               // you ARE the server
afterEach(() => controller.verify());                                        // no stray requests
```

#### Variations and options

Vitest (default now): jsdom, `vi.fn()`/`vi.spyOn()`, official builder. Jest: community presets, keep only existing suites. Karma + Jasmine: legacy real-Chrome path.

> **Legacy (what a migrator meets):** Karma/Jasmine specs use `jasmine.createSpyObj`, `spyOn(...).and.returnValue`, `fakeAsync`/`tick`, `waitForAsync` and `declarations: [...]` in `TestBed`. Angular's docs have a *migrating to Vitest* guide (Jasmine spies → `vi.fn()`/`vi.spyOn()`; check the current page for the schematic command).

**Test doubles, in order of preference:**

| Double | What | Use when |
|---|---|---|
| **Real** | the actual thing | cheap and deterministic (pure functions) |
| **Fake** | simple working version (`InMemoryProductRepository`) | stateful collaborators |
| **Stub** | `useValue: { isLoggedIn: () => true }` | fixed answers |
| **Spy** | `vi.fn()` / `vi.spyOn()` | assert *a call happened* |
| **Mock** | `vi.mock('module')` | last resort: replaces a whole module |

#### Common mistakes and gotchas

1. **Mirror tests** re-state the implementation, so a wrong implementation still passes.
   ```ts
   // ❌ expect(addToLines([], lamp)).toEqual([{ productId: lamp.id, name: lamp.name, /* copy of the code */ }]);
   // ✅ assert behaviour that matters
   expect(addToLines(addToLines([], lamp), lamp, 2)[0].quantity).toBe(3);
   ```
2. **`fakeAsync` in a zoneless app** (needs zone.js). Use `await fixture.whenStable()` or `vi.useFakeTimers()`.
3. **`whenStable()` hangs**: a request is pending. `controller.expectOne(url).flush(data)` first.
4. **Shared state between tests.** `requestCounter` in `http-interceptors.ts` is module-level; ShopLab asserts `/^req-\d+$/`, not a number. Avoid order-dependent values or reset in `beforeEach`.
5. **Forgetting `controller.verify()`**: stray requests go unnoticed.

#### Best practices

**Arrange / Act / Assert**; one reason to fail per test; name tests as behaviour sentences. · Test **pure logic as pure functions** (`cart.logic.ts`); keep the store a thin shell. · Prefer a **fake** (in-memory repository) over mocking `HttpClient`. · **Avoid** testing private methods, Angular itself (`expect(component).toBeTruthy()` alone), and details a refactor should be free to change.

#### Mini exercise

Prove `setLineQuantity` removes a line when quantity is `0` and leaves other lines untouched.

<details><summary>Solution</summary>

```ts
it('removes only the line set to 0', () => {
  const lines = addToLines(addToLines([], lamp), desk);
  expect(setLineQuantity(lines, lamp.id, 0).map((l) => l.productId)).toEqual([desk.id]);
});
```
(The same idea already exists in `cart.logic.spec.ts`.)
</details>

---

### 4.8 Component tests with Angular Testing Library (ATL)

#### What it is

**Angular Testing Library** (`@testing-library/angular`) wraps `TestBed` so you test a component **the way a user uses it**: find things by role, label or text, click and type with realistic events, assert what is visible. It makes it *hard* to reach into internals. (A usability tester, not an engineer poking circuits.)

#### Why you need it

You rename a CSS class or method while refactoring `ProductCard`. Tests tied to `.btn-primary` or `component.onAdd()` break though the user sees no change. Tests tied to "a button named *Add to cart*" survive, and still fail if the button disappears.

#### Basic example

```ts
// shared/ui/product-card.spec.ts (real file, excerpt)
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

describe('ProductCard', () => {
  const setup = async (overrides = {}, liveStock?: number) => {
    const addToCart = vi.fn();                                     // spy for the output
    const result = await render(ProductCard, {
      inputs: { product: makeProduct({ name: 'Desk Lamp', price: 25, ...overrides }), liveStock },
      on: { addToCart },                                           // subscribe to output()
      providers: [provideRouter([])],                              // the card has routerLinks
    });
    return { ...result, addToCart };
  };

  it('disables the button and says so when out of stock', async () => {
    await setup({ stock: 0 });
    expect(screen.getByText('Out of stock')).toBeVisible();
    expect(screen.getByRole('button', { name: /add to cart/i })).toBeDisabled();
  });
});
```

- `render` creates the component in a test module and **attaches it to `document.body`**.
- `inputs` sets signal inputs (required ones too); `on` subscribes to outputs; `providers` works like `TestBed` (4.2).
- `getByRole('button', { name })` matches the **accessible name**; if the markup stops being an accessible button the test fails, so it doubles as an accessibility check.
- `toBeVisible()`/`toBeDisabled()` are **jest-dom** matchers registered in `src/test-setup.ts`.

#### How it works internally

1. `render` calls `TestBed.configureTestingModule` + `createComponent`, applies `inputs` via the fixture's `setInput`, subscribes `on` handlers and runs change detection.
2. **Queries** (from `@testing-library/dom`): `getByRole` computes each element's **ARIA role and accessible name** (text, `aria-label`, `<label for>`, `alt`…), as assistive technology does.
3. **`userEvent`** (separate package) simulates the *whole* interaction (pointer move, mousedown, focus, mouseup, click; per-character key events), catching bugs `element.click()` misses (e.g. a disabled button swallowing events).
4. For async UI use `await screen.findBy…` (retries until found or timeout).
5. Cleanup after each test is automatic.

#### Real-world example: the checkout form

```ts
// features/checkout/checkout.page.spec.ts (excerpt: real file)
const setup = () => render(CheckoutPage, { providers: [
  provideRouter([]),
  { provide: CartStore, useValue: fakeCart },          // swap the store via DI
  { provide: OrderService, useValue: { placeOrder } },  // swap the HTTP service via DI
] });

it('shows an error for every invalid field after an empty submit, and does not call the API', async () => {
  await setup();
  await userEvent.click(screen.getByRole('button', { name: /place order/i }));
  expect(screen.getAllByRole('alert').length).toBeGreaterThanOrEqual(8);
  expect(placeOrder).not.toHaveBeenCalled();
});

it('submits a valid form and shows the confirmation', async () => {
  await setup();
  await userEvent.type(screen.getByLabelText('Full name'), 'Demo User');   /* … other fields … */
  await userEvent.click(screen.getByRole('button', { name: /place order/i }));
  expect(placeOrder).toHaveBeenCalledTimes(1);
  expect(await screen.findByText(/order #42/i)).toBeVisible();   // async: waits for the success view
});
```

DI payoff: the *whole* page (real template, real form logic) is tested; only its two collaborators are faked.

**Query priority** (prefer the top):

| # | Query | Use for |
|---|---|---|
| 1 | `getByRole('button', { name })` | anything interactive |
| 2 | `getByLabelText('Email')` | form fields |
| 3 | `getByPlaceholderText` | only if no label (a smell) |
| 4 | `getByText('…')` | non-interactive content |
| 5 | `getByAltText`, `getByTitle` | images, titles |
| 6 | `getByTestId('cart-count')` | **last resort** |

**Query families:** `getBy…` must exist now (throws); `queryBy…` may be absent (`null`, for `.not.toBeInTheDocument()`); `findBy…` appears soon (async, retries); `…AllBy…` multiple.

**When to use what:** ATL for **behaviour** tests of components (with `providers` for services/router); raw `TestBed` for guards, interceptors, services and DI wiring. Legacy NgModule components pass `imports`/`declarations` to `render`.

#### Common mistakes and gotchas

1. **Querying by CSS class or calling component methods** (`querySelector('.btn-primary')`, `component.onAdd()`): coupled to implementation. Use `await userEvent.click(screen.getByRole('button', { name: /add to cart/i }))`.
2. **Forgetting `await` on `userEvent`** (every call is a Promise in v14): assertions run before effects.
3. **`getBy…` for something that appears later** throws. Use `await screen.findBy…`.
4. **"Found multiple elements".** Narrow with `within(container)` or a more specific `name` (same problem in Playwright, 4.10).
5. **Missing providers**: `NG0201` for `Router`/`ActivatedRoute` when the component uses `routerLink`. Add `provideRouter([])`.
6. **`expect(getBy…).toBeTruthy()`** is noise (`getBy` already throws). Use `toBeVisible`/`toHaveTextContent`.

#### Best practices

Test **what the user sees and does**; use real `userEvent`, not `fireEvent`. · Fake **collaborators** with `providers`; keep the **component** real. · One behaviour per test. · **Avoid** snapshot tests of whole templates and `getByTestId` unless nothing accessible exists.

#### Mini exercise

Add a `ProductCard` test: with `stock: 3` the card says "Only 3 left" and the button is **enabled**.

<details><summary>Solution</summary>

```ts
it('warns when stock is low but still allows adding', async () => {
  await setup({ stock: 3 });
  expect(screen.getByText('Only 3 left')).toBeVisible();
  expect(screen.getByRole('button', { name: /add to cart/i })).toBeEnabled();
});
```
(`stockState()` returns `'low'` when stock ≤ 5, see `product-card.ts`.)
</details>

---

### 4.9 Component harnesses (testing Material components)

#### What it is

A **component harness** is a small class that hides a component's DOM behind an API of *what a user can do*: instead of `querySelector('.mdc-button__label')` you write `await button.click()` or `await table.getRows()`. The **CDK** defines the mechanism; **Material** ships ready harnesses (`MatButtonHarness`, `MatTableHarness`, `MatDialogHarness`). (A TV remote: press "volume up", ignore the wiring.)

#### Why you need it

Material v22 may move internal `.mdc-…` classes. A test that reached into those breaks; a harness test keeps working because Material's authors update the harness with the markup.

#### Basic example

```ts
// shared/ui/confirm-dialog.spec.ts (real file, excerpt)
@Component({ template: '' })
class Host {                                   // throwaway component that opens the dialog
  dialog = inject(MatDialog);
  result: boolean | undefined;
  open() {
    this.dialog.open(ConfirmDialog, { data: { title: 'Delete', message: 'Sure?', confirmLabel: 'Yes, delete' } })
      .afterClosed().subscribe((r) => (this.result = r));
  }
}

beforeEach(() => {
  TestBed.configureTestingModule({
    providers: [{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }], // jsdom has no animationend
  });
  const fixture = TestBed.createComponent(Host);
  host = fixture.componentInstance;
  loader = TestbedHarnessEnvironment.documentRootLoader(fixture);  // root loader: dialogs live in <body>
});

it('closes with true when confirmed', async () => {
  host.open();
  const dialog = await loader.getHarness(MatDialogHarness);
  expect(await dialog.getText()).toContain('Sure?');
  await (await loader.getHarness(MatButtonHarness.with({ text: 'Yes, delete' }))).click();
  expect(host.result).toBe(true);
});
```

- `documentRootLoader(fixture)` searches the **whole document**; required because the overlay is on `<body>` (4.6).
- `animationsDisabled: true` stops Material waiting for an `animationend` jsdom never fires (otherwise the test hangs).
- `MatButtonHarness.with({ text })` is a **HarnessPredicate** filter.
- Every harness method is **async** and runs change detection and waits for stability before and after.

#### How it works internally

1. A harness **extends `ComponentHarness`**, declares a static `hostSelector`, and uses `locatorFor(...)` to find parts of its own DOM.
2. A **harness environment** adapts those calls to a runner. `TestbedHarnessEnvironment` works over `TestBed`'s fixture and calls `detectChanges()`/`whenStable()` for you around every action.
3. `HarnessLoader`s scope the search: fixture-rooted, document-rooted, or child loaders.
4. `HarnessPredicate` (`.with({ text, selector, ancestor })`) filters matches (how the admin spec picks the confirm button *inside the dialog*).

#### Real-world example: the admin page, end to end in memory

```ts
// features/admin/admin-products.page.spec.ts (real file, excerpt)
TestBed.configureTestingModule({ providers: [
  { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
  provideHttpClient(), provideHttpClientTesting(),   // the categories lookup still uses HttpClient
  provideInMemoryProducts([makeProduct({ id: 1, name: 'Lamp' }), makeProduct({ id: 2, name: 'Desk' })]),  // ← the swap
] });
const fixture = TestBed.createComponent(AdminProductsPage);
const loader = TestbedHarnessEnvironment.documentRootLoader(fixture);
fixture.detectChanges();
// A pending HTTP request keeps the app "unstable", so whenStable() would never resolve.
TestBed.inject(HttpTestingController).expectOne('http://localhost:3000/api/categories').flush([]);
await fixture.whenStable();

expect((await (await loader.getHarness(MatTableHarness)).getRows()).length).toBe(2);
const [firstDelete] = await loader.getAllHarnesses(MatButtonHarness.with({ text: 'Delete' }));
await firstDelete.click();                        // opens the confirm dialog
await (await loader.getHarness(MatButtonHarness.with({ text: 'Delete', ancestor: 'mat-dialog-actions' }))).click();
await fixture.whenStable();
expect((await (await loader.getHarness(MatTableHarness)).getRows()).length).toBe(1);   // deleted
```

This exercises the smart page, table, dialog, repository abstraction and `rxResource` reload with **no product HTTP mocking**.

#### Variations and options

| Approach | When |
|---|---|
| **Material harness** (`MatButtonHarness`, `MatTableHarness`, `MatSelectHarness`, `MatInputHarness`) | anything built from Material |
| **ATL** roles/labels | your own components (also fine for Material) |
| **Custom harness** | a component many tests touch |

A custom harness extends `ComponentHarness` with a static `hostSelector` and `locatorFor(...)` helpers (e.g. a `ProductCardHarness` with `addToCart()`; suggested, not in the repo).

#### Common mistakes and gotchas

1. **Dialog test hangs** (timeout after clicking Close): missing `MATERIAL_ANIMATIONS` `animationsDisabled`.
2. **"Failed to find element matching …"** for a dialog button: you used `TestbedHarnessEnvironment.loader(fixture)`; use `documentRootLoader(fixture)`.
3. **Ambiguous text.** Two "Delete" buttons (row + dialog); `getHarness` picks the first. Use `.with({ text: 'Delete', ancestor: 'mat-dialog-actions' })`.
4. **Missing `await`** before a harness call: later assertions race.
5. **Pending HTTP request** still blocks `whenStable()`: flush it first.

#### Best practices

Prefer harnesses over DOM selectors for **third-party** components. · One **document-root loader** per test for overlays (dialogs, menus, snackbars, selects). · Disable animations in shared setup if many specs need it (ShopLab sets it per spec). · **Avoid** `querySelector('.mat-…')` on Material internals.

#### Mini exercise

In the admin spec, assert that clicking **Cancel** in the confirm dialog leaves 2 rows.

<details><summary>Solution</summary>

```ts
await firstDelete.click();
await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
await fixture.whenStable();
expect((await (await loader.getHarness(MatTableHarness)).getRows()).length).toBe(2);
```
The dialog closes without a truthy value, so `filter(Boolean)` stops the pipeline.
</details>

---

### 4.10 Playwright end-to-end (E2E) tests

#### What it is

**Playwright** drives a **real browser** against your **real running app and API**, clicking and typing like a person. An **E2E test** covers a whole journey across frontend, backend and database. (A mystery shopper in the real shop.)

#### Why you need it

Unit/component tests run in jsdom with fakes. They cannot catch a wrong API URL, a CORS error, a guard that redirects wrongly in real navigation, or a session lost on reload. **ShopLab proof:** a Playwright test exposed a real race: saving the session inside an `effect` lost it on an immediate hard navigation; the fix was to persist synchronously (CAPSTONE "lessons learned").

#### Basic example

```ts
// e2e/shop.spec.ts (real file, excerpt)
test('browse, search, and add to cart updates the header badge', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('app-product-card')).toHaveCount(12);

  await page.getByRole('searchbox', { name: 'Search products' }).fill('watch');
  await expect(page.getByText('Analog Watch')).toBeVisible();          // auto-waits out debounce + request

  await page.getByRole('button', { name: 'Add to cart' }).first().click();
  await expect(page.getByTestId('cart-count')).toHaveText('1');

  await page.reload();                                                 // cart persisted
  await expect(page.getByTestId('cart-count')).toHaveText('1');
});
```

- `page` is a fresh tab in a **brand-new browser context** (own cookies/localStorage) per test.
- `getByRole/getByLabel/getByText/getByTestId` are **locators** (same philosophy as Testing Library).
- `await expect(locator)…` is a **web-first assertion**: it **retries** until true or timeout (5 s default), so no `sleep()`.
- Actions (`fill`, `click`) **auto-wait** for the element to be visible, stable, enabled and uncovered.

```powershell
npm run e2e                       # playwright test (starts `npm start` or reuses :4200)
npx playwright test --ui          # interactive runner
npx playwright test --headed      # watch the browser
npx playwright show-trace test-results/<folder>/trace.zip
```

**Setup (STUDY-PLAN):** in `shoplab-api`: `npm run seed && npm run start:dev` (API on :3000; demo accounts `user@shoplab.dev` / `admin@shoplab.dev`), then in `shoplab-poc`: `npm run e2e`. **Not re-run for this guide** (needs API + DB).

#### How it works internally

1. The Node test runner launches a **browser** and drives it over its **automation protocol** (Chrome DevTools Protocol for Chromium/Edge).
2. [`playwright.config.ts`](../../shoplab-poc/playwright.config.ts): `baseURL: 'http://localhost:4200'`, `workers: 1` and `fullyParallel: false` (shared database), a `webServer` running `npm start` (`reuseExistingServer: true`), `channel: 'msedge'` (installed Edge, no download; `E2E_BROWSER=chrome|chromium` overrides).
3. A **locator** is lazy: it resolves on every action/assertion, so it never goes stale.
4. `trace: 'retain-on-failure'` records DOM snapshots, network and console; open with `show-trace`.
5. Isolation is by **browser contexts**, so no `localStorage.clear()` is needed between tests.

#### Real-world example: the seven tests

| Test | Journey | Why E2E |
|---|---|---|
| browse, search, add to cart | catalog + debounce + cart badge + persistence | real HTTP, localStorage |
| product detail; unknown id → not-found | resolver redirect | real router |
| reviews are deferred | `@defer (on viewport)` | real viewport (jsdom has no `IntersectionObserver`) |
| anonymous checkout → login → returns | guard + `returnUrl` | real navigation |
| customer cannot open `/admin` | `canMatch` | lazy chunk never loads |
| customer completes a purchase | cart → checkout → order | the money path |
| admin creates and deletes a product | login, Material dialog, table | whole admin flow |

The admin test (key steps): sign in as admin → open **Admin** → create a product with a unique name (`E2E Gadget ${Date.now()}`) via `getByLabel('Name'/'Price')` → assert its `getByRole('row', { name })` is visible → click the row's Delete → confirm with `page.getByRole('dialog').getByRole('button', { name: 'Delete' })` (scoped to the dialog) → `expect(row).toHaveCount(0)`.

**Lessons from the first run:** do **not** `page.goto(...)` right after clicking login (it aborts the in-flight login request; wait for a visible post-login element first); an `addInitScript` that clears storage re-runs on **every navigation** and wipes the session, so rely on per-test contexts.

#### Variations and options

| Need | Option |
|---|---|
| Reuse a login | `storageState` (ShopLab logs in per test for simplicity) |
| Stub the API for failure paths | `page.route('**/api/products', route => route.fulfill({ json: … }))` |
| Cross-browser / a11y / visual | `projects`; `@axe-core/playwright` (not installed); `toHaveScreenshot()` |
| Parallelism / CI | `fullyParallel` only if no shared data; `retries: 2`, traces as artifacts |

#### Common mistakes and gotchas

1. **Fixed sleeps / snapshot reads.**
   ```ts
   // ❌ await page.waitForTimeout(2000); expect(await page.locator('.row').count()).toBe(12);
   // ✅ web-first assertion retries until true
   await expect(page.locator('app-product-card')).toHaveCount(12);
   ```
   `expect(await …)` takes a one-shot snapshot and never retries.
2. **Strict mode violation.** `getByRole('button', { name: 'Delete' })` matches row *and* dialog buttons. Scope: `row.getBy…`, `page.getByRole('dialog').getBy…`.
3. **Tests depending on each other / leftover data.** Create unique data per test and clean up.
4. **API not running/seeded** (`toHaveCount(12)` fails, login errors). Start and seed it first.
5. **E2E for everything**: slow, flaky. One E2E per critical journey.

#### Best practices

Locators by **role/label/text**; `data-testid` last (ShopLab: `cart-count`, no accessible text). · One test = one **journey**, independent of others; unique data; keep traces on failure and read them before guessing. · **Avoid** `waitForTimeout`, CSS-chain selectors, and testing every validation message end to end (component tests do that).

#### Mini exercise

Add an E2E test: a visitor on `/cart` with an empty cart sees an empty-state message and a link back to the catalog.

<details><summary>Solution</summary>

```ts
test('empty cart shows an empty state', async ({ page }) => {
  await page.goto('/cart');
  await expect(page.getByText(/empty/i)).toBeVisible();          // adjust to the exact text in cart.page.ts
  await page.getByRole('link', { name: /continue shopping|catalog|shop/i }).first().click();
  await expect(page).toHaveURL('/');
});
```
Check `features/cart/cart.page.ts` for the exact wording; the two text matchers are a guess.
</details>

---

### 4.11 AI-generated tests: how to use them without being fooled

#### What it is

Asking an AI assistant to write tests, then **reviewing, fixing and annotating** the result. Roadmap: *"Generate one batch of tests with AI, then review, fix and note what it got wrong."* Study rule: **use AI as a reviewer, not an author**. (An enthusiastic intern: fast, sometimes confidently wrong, and you sign the work.)

#### Why you need it

AI is fast at boilerplate (setup, factories, obvious cases) and weak at *knowing what the behaviour should be* and at *current* APIs. Unreviewed AI tests give **false confidence**: green checkmarks that verify nothing.

#### Basic example: a review loop

1. **Prompt with context**, not just a filename:
   ```text
   Write Vitest unit tests for core/cart/cart.store.ts (NgRx SignalStore).
   Constraints: Angular 21 zoneless, Vitest globals (vi.fn, no jest), no fakeAsync,
   use TestBed.inject(CartStore) and TestBed.tick() to flush effects.
   Cover: out-of-stock, quantity clamping to stock, empty cart, persistence to localStorage.
   Test behaviour, not implementation.
   ```
2. **Compile and run**: hallucinated APIs fail immediately.
3. **Review with the checklist below.**
4. **Mutate the code** (comment out a `clamp`) and see whether any test fails. If none, the tests are decoration.
5. **Record** what it got right and wrong in your note.

#### How it works internally

A language model predicts plausible code from training data. For Angular that data mixes **eight years** of styles (Karma/Jasmine, `fakeAsync`, NgModules, `jest.fn`), so it gravitates to common old patterns and cannot run your code unless you let it. It also derives "expected values" **from the implementation it sees**, producing **mirror tests** that pass because they restate the code.

#### Real-world example: the review checklist

| Check | Bad sign | What to do |
|---|---|---|
| **Behaviour vs mirror** | expected value computed with the code's own formula | write the expected value as a literal from the requirement |
| **Hallucinated APIs** | `jest.fn`, `jasmine.createSpy`, `fakeAsync` (zoneless), nonexistent matchers | compile; check angular.dev or `node_modules/**/*.d.ts` |
| **Missing edge cases** | only the happy path | add empty, zero, max, unknown id, error response |
| **Over-mocking** | the unit under test is itself mocked | test the real thing; mock collaborators only |
| **Flaky constructs** | real timers, `setTimeout` waits | `vi.useFakeTimers()` or await the real signal |
| **Weak assertions** | `toBeTruthy()`, `toBeDefined()` only | assert a specific value |
| **Implementation coupling** | spies on private methods, CSS selectors | public behaviour, roles, harnesses |
| **Mutation check** | still green after breaking the code | strengthen assertions |

**Real data point:** the *hand-written* `cart.logic.spec.ts` found a real bug (`clamp(quantity, 1, 0)` returns `1`, so an out-of-stock item was added; the UI hid it by disabling the button). A mirror test generated from the buggy function would have **blessed the bug**.

```ts
// core/cart/cart.logic.ts: break it on purpose, then run npm test
const qty = clamp(quantity, 1, product.stock);   // change to: const qty = quantity;
// Expected: 'never exceeds stock' fails. If NOTHING fails, the suite has a hole.
```

#### Variations and options

| Use AI for | Trust |
|---|---|
| Boilerplate (`TestBed` setup, factories) | high, still compile it |
| Listing **edge cases** you forgot | high as a prompt for you, not as final tests |
| Whole suite unreviewed | **never** |
| Jasmine → Vitest conversion | medium (official schematic first, then review) |

#### Common mistakes and gotchas

1. **Accepting green as correct.** Mutation-check.
2. **Prompting without versions** (model picks Jest/Karma). State Angular 21, Vitest, zoneless, no `fakeAsync`.
3. **Letting AI "fix" a failing test by weakening it.** Decide first whether the test or the code is wrong.
4. **Pasting secrets/private code into an external tool.** Treat prompts as outbound data.

#### Best practices

**Write the first test yourself**, then let AI extend the pattern. · Keep a short "AI testing log" in your milestone note. · Every AI test must pass the checklist **and** a mutation check before merging. · **Avoid** trusting AI-computed expected numbers; derive them by hand.

#### Mini exercise

An AI gives `it('works', () => { expect(addToLines([], lamp)).toBeDefined(); })`. Name two problems and rewrite it.

<details><summary>Solution</summary>

Vague name and a weak assertion (`addToLines` always returns an array). Rewrite: `it('adds a new line with quantity 1', () => { const lines = addToLines([], lamp); expect(lines).toHaveLength(1); expect(lines[0].quantity).toBe(1); });`
</details>

---

### 4.12 Coverage: reading the report and setting a target

#### What it is

**Code coverage** measures which lines, branches and functions your tests *executed*. It finds **untested code**; it does **not** prove tested *behaviour*. (A map of rooms the inspector walked through, not whether they checked the fire alarm.)

#### Why you need it

The roadmap asks for "a coverage report and a target (for example 80% on `core` and `features`)" and honesty about the gap. Coverage tells you where to look next (product form dialog, `AuthService`, `OrderService`).

#### Basic example

```powershell
cd shoplab-poc
npm test -- --coverage          # needs @vitest/coverage-v8 (in devDependencies)
# HTML report: coverage/shoplab-poc/index.html
```

**Verified numbers** (re-run for this guide, matches CAPSTONE §3): **68.73 % statements, 63.7 % branches, 63.55 % functions, 69.51 % lines**. Weak spots: `AuthService`, the product form dialog, `OrderService`. Honest capstone line: "target 80 %, currently ~69 %, gap = those three files".

#### How it works internally

**V8 coverage** (`@vitest/coverage-v8`): V8 records which code ranges ran; Vitest maps them to TypeScript through **source maps**.

| Metric | Counts |
|---|---|
| Statements | executed statements |
| Branches | each side of `if`, `?:`, `&&`, `??`, `switch` case |
| Functions | functions called at least once |
| Lines | lines containing executed code |

Branch coverage is usually lowest and most meaningful: did you ever test the `else`?

#### Real-world example: closing one gap

The **product form dialog** (low coverage, real logic: validation and number coercion):

```ts
// features/admin/product-form.dialog.spec.ts  (suggested; not in the repo; NOT run)
await render(ProductFormDialog, { providers: [
  { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
  { provide: MAT_DIALOG_DATA, useValue: { product: null, categories: [{ id: 1, name: 'Home', slug: 'home' }] } },
  { provide: MatDialogRef, useValue: { close } },
] });
expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();        // invalid at start
/* type Name, Description, Price '9.5'; click Save */
expect(close).toHaveBeenCalledWith(expect.objectContaining({ name: 'Lamp', price: 9.5 }));  // numbers, not strings
```

This is a **sketch I did not run**. Your exercise: run it, fix what differs (labels, category control, validators), re-check coverage, and review it like AI output.

#### Variations and options

- **Thresholds:** Vitest `coverage.thresholds`; check `ng test --help` for the builder's exact option names before relying on them.
- **Per-folder targets:** stricter for `core` than pages. **Exclude** generated files, `main.ts`, `*.routes.ts`, specs.
- **Beyond coverage:** **mutation testing** (e.g. Stryker) measures test *strength* (not set up here).

#### Common mistakes and gotchas

1. **Chasing 100 %**: assertion-free tests inflate it.
2. **Treating coverage as a quality score**: it is a map of blind spots.
3. **Excluding hard-to-test files to hit a number**: exclude only true bootstrap files, and say why.
4. **Not writing the target down**: put it in the capstone and CI.

#### Best practices

State the target and the **honest gap**; read the report **per file**, logic files first (stores, services, guards). · Close gaps with **behaviour tests**, not line-touching. · **Avoid** gating the build on a number you have not met; ratchet up gradually.

#### Mini exercise

A function has `if (stock < 1) return lines;`. Which tests reach 100 % branch coverage for it?

<details><summary>Solution</summary>

One taking the `true` side (`addToLines([], makeProduct({ stock: 0 }))` returns `[]`) and one taking the `false` side (any in-stock product). `cart.logic.spec.ts` already has both.
</details>

---

### 4.13 The capstone and the ADR

#### What it is

- An **ADR** (Architecture Decision Record): a short document *context → decision → reasons → consequences → when to revisit*. It records **why**, which code cannot.
- The **capstone** ([`docs/CAPSTONE.md`](../CAPSTONE.md)): the single document presenting the journey: modernised app, metrics, **migration playbook**, lessons. (A ship's log.)

#### Why you need it

Six months later nobody remembers why admin is lazy or why there are no micro-frontends. The ADR answers; the capstone turns commits into a story and a reusable playbook.

#### Basic example: an ADR skeleton

```md
# ADR 000N: <decision in one line>
- **Status:** proposed | accepted | superseded by ADR 000M
- **Context:** the situation and forces
## Decision        — what we will do
## Reasons         — numbered, specific, with evidence (numbers, links)
## Consequences    — what gets easier and harder
## Revisit when    — concrete triggers that would change the decision
```
Your real one: [`docs/adr/0001-no-micro-frontends.md`](../adr/0001-no-micro-frontends.md).

#### How it works internally (how to build the capstone)

Assemble it from evidence you already have:

| Section | Source |
|---|---|
| What was built | READMEs of `legacy-shop`, `shoplab-poc` |
| Goal → proof map | each GOAL item mapped to a file/test (CAPSTONE §2) |
| Metrics | [`docs/metrics/baseline.md`](../metrics/baseline.md) (M4), `npm test`, coverage, build output |
| **Migration playbook** | [`m2-upgrade-log.md`](../learnings/m2-upgrade-log.md) and `docs/upgrade-log/*` |
| Lessons learned | your notes' "breaks and fixes" |
| Index | links to every `m0…m5` note |

**Definition of done (roadmap):** "Capstone document is complete and **links every milestone note**."

#### Real-world example: the 10-minute demo

| Min | Show | Evidence |
|---|---|---|
| 0–2 | Legacy app (`legacy-shop`, v16: NgModules, `*ngIf`, class guard) + upgrade-log table | M2 log |
| 2–4 | `ng update` steps, schematics, what was done by hand | `docs/upgrade-log/` |
| 4–7 | ShopLab POC: functional guards/interceptor, signals cart, `@defer`, SSR, admin DI override (`USD 12.00` vs `$12.00`) | live app |
| 7–9 | Bundle before/after, Lighthouse rows, a budget failing a build | M4 metrics |
| 9–10 | Tests (29 unit/component, 7 E2E), lint boundary failing, lessons | terminal |

Tips: record a short video as fallback (live demos fail); the playbook should be numbered, copy-pasteable **commands and gotchas** (e.g. the Node-version trap), not prose.

#### Common mistakes and gotchas

1. **Metrics without a source**: link the file/command and date it.
2. **A playbook that is a story, not steps**: numbered, with "stop and verify" points.
3. **ADR listing only benefits**: include costs and revisit triggers.
4. **Claiming what you did not run**: mark unverified items (as this guide's version box does).

#### Best practices

Write the ADR when you decide. Keep the capstone **short and linked**. Rehearse the demo once with a timer. · **Avoid** marketing language; use numbers and links.

#### Mini exercise

Write a second ADR: "Admin uses Angular Material while the catalog uses Tailwind" (all five parts, short).

<details><summary>Solution (one possible answer)</summary>

*Context:* admin needs accessible table/dialog/forms fast; catalog is a custom design. *Decision:* Material only in the lazy admin; Tailwind elsewhere. *Reasons:* a11y-tested components; admin chunk isolated by lazy route so Material never reaches shoppers; one person cannot build a full design system. *Consequences:* two styling systems; resets may clash. *Revisit when:* a designer joins or a design system is funded (pick one primary).
</details>

---

## 5. Surrounding topics

### 5.1 Tooling and commands you will use in this milestone

| Task | Command (in `shoplab-poc`) | Notes |
|---|---|---|
| Start the app | `npm start` | dev server :4200 |
| Start the API | in `shoplab-api`: `npm run seed && npm run start:dev` | :3000 |
| Unit + component tests | `npm test` | `ng test --no-watch`; 29 tests, ~10 s |
| Watch / coverage | `npm run test:watch` / `npm test -- --coverage` | HTML in `coverage/shoplab-poc/` |
| Lint (architecture + a11y) | `npm run lint` | `eslint "src/**/*.{ts,html}"` |
| Production build with budgets | `npm run build` | fails past a budget error limit |
| E2E | `npm run e2e` (`npx playwright test --ui`, `--headed`, `show-trace <zip>`) | needs API up and seeded |
| CI-style pass | `npm run lint && npm test && npm run build && npm run e2e` | roadmap pipeline order |

DevTools: Angular DevTools **Injector Tree** (who provides `PRICE_FORMAT`), **Network** (admin chunk only for admins), **Application → Local Storage** (`shoplab.session`, `shoplab.cart`), Playwright **trace viewer**.

### 5.2 Alternatives and trade-offs

| Decision | Option A | Option B | ShopLab choice |
|---|---|---|---|
| State | Signals / SignalStore | Classic NgRx | SignalStore (small, local); NgRx for big teams needing strict event logs |
| Test runner | Vitest | Jest / Karma | Vitest (Angular default) |
| Component tests | ATL | raw `TestBed` + `querySelector` | ATL; raw `TestBed` for non-visual units |
| Material tests | Harnesses | DOM selectors | Harnesses |
| Boundaries | Lint regex | Nx tags | Lint regex (single app) |
| Modularity | Feature folders | micro-frontends | folders (ADR 0001) |
| Provide a service | `providedIn: 'root'` | route/component `providers` | root; narrower only when scope is the point |
| Fake the backend | `HttpTestingController` | in-memory repository | repository for page tests; controller for interceptors |

### 5.3 How M5 connects to other milestones

M2: functional guards/interceptors tested as plain functions; `app.config.ts` is the composition root. M3: presentational `input()`/`output()`, pure cart logic + thin store, `rxResource`. M4: lazy admin chunk with a **budget**, zoneless tests, Playwright asserts deferred content.

### 5.4 Other things you will meet (a glance)

Storybook and visual regression; CI order `lint → unit/component → build (budgets) → E2E` (`nx affected` in Nx); runtime config via `provideAppInitializer` (older: `environment.ts` + `fileReplacements`); a custom `ErrorHandler` reporting to Sentry.

### 5.5 How this topic looks in legacy (older Angular) code

| You will see | Modern equivalent |
|---|---|
| Folders `components/`, `services/`, `pipes/` | feature folders |
| `SharedModule`, `CoreModule`, `forRoot()`/`forChild()` | standalone + `provideXyz()` + `providedIn: 'root'` |
| `@Inject(TOKEN)`, `@Optional() @Self()` | `inject(TOKEN, { optional, self })` |
| `providedIn: 'any'` / `SomeModule` | `'root'` or route `providers` (old forms deprecated) |
| `APP_INITIALIZER` / `ENVIRONMENT_INITIALIZER` | `provideAppInitializer()` / `provideEnvironmentInitializer()` |
| `HTTP_INTERCEPTORS` multi-provider | `provideHttpClient(withInterceptors([fn]))` |
| Karma + Jasmine, `fakeAsync`, `declarations` | Vitest, `await whenStable()`, standalone |
| `debugElement.query(By.css('.x'))` | ATL queries / harnesses |
| Protractor E2E (end-of-life) | Playwright |
| `@Input()`/`@Output() EventEmitter`; `constructor(private svc: Svc)` | `input()`/`output()`; `inject(Svc)` |

> **Pro tip:** in `legacy-shop` (v16 upgraded to v21) open `core/auth.guard.ts` and `core/auth.interceptor.ts`: the upgrade log shows class-based guards becoming functions, and they need the same DI-in-test treatment as ShopLab's.

---

## 6. Putting it together: the ShopLab Admin, test suite, boundaries, and capstone

Everything below exists in `shoplab-poc`. Use it as a **guided tour** and a **rebuild checklist**.

### 6.1 Feature A: the Admin area

Files: see 4.1 (layout), 4.3 (`core/data/*`), 4.2 (`admin.routes.ts`, `price-format.pipe.ts`), 4.6 (`confirm-dialog.ts`, `product-form.dialog.ts`).

**Steps**

1. **Gate and lazy-load** (`app.routes.ts`): `{ path: 'admin', canMatch: [adminMatchGuard], loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES) }`. `canMatch` runs **before** the chunk downloads (M2).
2. **Define the contract** (`ProductRepository`) + two implementations; provide the HTTP one in `app.config.ts`.
3. **Provide `API_BASE_URL`**; read it in `HttpProductRepository` and the interceptors.
4. **Override `PRICE_FORMAT`** for the admin subtree in `admin.routes.ts`.
5. **Smart page** injects `ProductRepository`, `MatDialog`, `MatSnackBar`; `rxResource` loads data; a `version` signal reloads.
6. **Presentational** `ProductTable` (input `products`; outputs `edit`, `remove`) and dialogs.

**Verify** (terminal 1 in `shoplab-api`: `npm run seed ; npm run start:dev`; terminal 2 in `shoplab-poc`: `npm start`):

- Log in as `admin@shoplab.dev` → **Admin**: prices `USD 12.00`; catalog `$12.00` (route vs root injector).
- Log in as `user@shoplab.dev`, visit `/admin`: redirected to `/`; DevTools Network shows no `admin-products-page` chunk.
- **New product** → Save → snackbar and new row; Delete → confirm → row gone.

**Break it on purpose:** (1) swap `provideProductRepository()` for `provideInMemoryProducts()` in `app.config.ts`: 2 fake rows, no API calls (still the **root** injector; the provider changed). (2) Remove the `providers` line in `admin.routes.ts`: admin prices lose `USD` (root now answers). Revert both.

### 6.2 Feature B: the test suite

Unit: `cart.logic`, `price-format.pipe`, `cart.store`, `auth.guard`, `http-interceptors`, `product.resolver` specs. ATL: `product-card`, `checkout.page`. Harness: `confirm-dialog`, `admin-products.page`. E2E: `e2e/shop.spec.ts` (7 tests, `npm run e2e`). `npm test` today: **10 test files, 29 tests passed**. Still your exercise: AI batch review (4.11). Coverage: target 80 %, now ≈ 69 %, gap named (4.12).

### 6.3 Feature C: boundaries (and the Nx stretch)

1. Lint rules exist in `eslint.config.mjs` (4.1). **Prove** a bad import fails: temporary `features/catalog/bad.ts` with `import { CartPage } from '../cart/cart.page';`, `npm run lint`, paste the error, delete the file.
2. Prove the other two layers: `shared/` importing `../../core/cart/cart.store`; `core/` importing `../features/admin/admin.routes`.
3. **Stretch (Nx):** not done in the repo. Use a branch, follow Nx's "add to existing project" docs, move `shared/ui` → `libs/ui`, `core/data` → `libs/data-access`. If skipped, mark *not done* in the capstone.

### 6.4 Capstone

Fill the italic prompts in [`docs/CAPSTONE.md`](../CAPSTONE.md) with your words and re-measured, dated numbers; verify the §7 note links; rehearse the demo once (table in 4.13); clean up `shoplab-poc/README.md` (API-first setup, commands, screenshots you take).

---

## 7. Debugging and troubleshooting

| Message / symptom | Meaning | Fix |
|---|---|---|
| `NG0201: No provider found for ProductRepository` (`NullInjectorError`) | Nothing in the injector chain provides the token | Add `provideProductRepository()` (app) or `provideInMemoryProducts()` (test); Angular DevTools → Injector Tree |
| `NG0203: inject() must be called from an injection context` | `inject()` in a method/callback | Field initialiser/constructor, or `runInInjectionContext` (tests) |
| `NG0200: Circular dependency in DI detected` | A injects B injects A | Third service or an event |
| `NG0950: Input is required but no value is available yet` | Read `input.required()` too early (e.g. constructor) | Read in `computed`/template; in tests pass `render(..., { inputs })` |
| Lint: `Feature "x" must not import another feature` | Architecture rule fired | Move shared code down to `core/` or `shared/` |
| Lint passes but you expected a failure | Alias/path the regex doesn't match | Regexes cover **relative** paths only; use relative imports or Nx tags |
| Test hangs on `fixture.whenStable()` | Pending HTTP request | `expectOne(url).flush(...)` first |
| Dialog test times out after closing | jsdom never fires `animationend` | `MATERIAL_ANIMATIONS` `animationsDisabled: true` |
| `Failed to find element matching … MatButtonHarness` | Fixture-rooted loader, or text mismatch | `documentRootLoader`; check `text`/`ancestor`; print `await dialog.getText()` |
| `Unable to find an accessible element with the role "button" and name /…/` | Missing element or different accessible name | Read the printed DOM in the error; `screen.debug()` |
| `Found multiple elements with …` | Ambiguous query | `within()` / more exact name |
| `Cannot find name 'vi'/'describe'` | `vitest/globals` types missing | `tsconfig.spec.json` `"types": ["vitest/globals"]` |
| `toBeVisible is not a function` | jest-dom matchers not registered | `src/test-setup.ts` imports `@testing-library/jest-dom/vitest`; listed in `setupFiles` |
| Playwright `strict mode violation: … resolved to 2 elements` | Locator matches several | Scope (`dialog`, `row`) |
| Playwright `Timeout … waiting for expect(…)` | Element never appeared (API down? text?) | Check API seeded; `npx playwright show-trace` |
| `net::ERR_ABORTED` on login in E2E | `goto` before the request finished | Wait for a post-login element first |
| Coverage run fails (missing package/version) | `@vitest/coverage-v8` missing or wrong major | `npm i -D @vitest/coverage-v8@<same major as vitest>` |
| Admin chunk over budget | Material import bloat | Import only used modules; check `ng build` output |

**Debugging order for a failing test:** (1) read the *first* error line; (2) suspect a missing provider, a missing `await`, or an unflushed request (most failures); (3) `screen.debug()`; (4) simplify until it passes, then add back; (5) E2E: open the trace.

---

## 8. Testing this topic

This milestone *is* about testing (4.7 to 4.12). Extra tests for **architecture itself**:

**1. A wiring test** (sketch; not in the repo, not run; uses only APIs from this guide):

```ts
// core/data/product-providers.spec.ts
TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideProductRepository()] });
expect(TestBed.inject(ProductRepository)).toBeInstanceOf(HttpProductRepository);
// and with provideInMemoryProducts() → toBeInstanceOf(InMemoryProductRepository)
```

**2. Hierarchical overrides.** `price-format.pipe.spec.ts` proves the **token override**. The *route-level* override needs a router: test it in Playwright (assert `USD` on `/admin`) or with `RouterTestingHarness` (check the router testing docs for its current API).

**3. Boundaries** are tested by the lint run in CI. Optionally script the proof: temporary bad file, run `eslint`, assert non-zero exit, delete.

**What not to test:** Angular itself, Material internals, third-party libraries; test your *use* of them.

---

## 9. Interview-style Q&A

**1. What is DI; why not an interface as a token?** A class asks for what it needs and an injector supplies it (decoupled, replaceable, testable). Interfaces are erased at compile time, so use an abstract class (contract + token) or `InjectionToken<Interface>`.

**2. Explain `providedIn: 'root'`.** Registers the service in the root injector without listing it in `providers`; one app-wide instance; tree-shakable. `'any'`/module values are deprecated.

**3. DI resolution order?** Element injectors (up the DOM) → route environment injectors (nearest first) → root → platform → `NullInjectorError` unless `{ optional: true }`. Nearest wins.

**4. `providers` vs `viewProviders`; `self`/`skipSelf`/`host`/`optional`?** `viewProviders` are visible only to the component's own view, not projected content. `self`: this element only; `skipSelf`: start at parent; `host`: stop at host component; `optional`: `null` instead of throwing.

**5. `useClass`, `useValue`, `useFactory`, `useExisting`?** Build a class; fixed value; call a function (may `inject()`); alias another token. `multi: true` collects into an array.

**6. What is the injection context?** Creation time (constructors, field initialisers, factories, functional guards/interceptors, `runInInjectionContext`) where `inject()` works; outside it, NG0203.

**7. Smart vs presentational?** Smart fetches data and owns side effects; presentational has `input()` in, `output()` out, no services. Benefits: reuse, simple tests, OnPush efficiency.

**8. How do you enforce architecture, and what does Nx add?** Tooling that fails CI: ESLint `no-restricted-imports` (ShopLab) or `@nx/enforce-module-boundaries` with tags. Nx adds real libraries with public APIs, project graph, alias-aware rules, `affected` and caching.

**9. When are micro-frontends worth it?** Many teams deploying independently, or incremental legacy migration. Costs: shared-singleton version skew, runtime failures, shared-state contracts, harder dev/test. Otherwise: feature folders, lazy routes, Nx.

**10. CDK vs Material; what is a harness?** CDK: unstyled behaviour. Material: styled components on CDK, themed via CSS-variable tokens. A harness exposes user-level operations and hides DOM, so tests survive markup changes.

**11. How do you test a functional guard; why can `whenStable()` hang?** `TestBed.runInInjectionContext(() => guard(route, state))` with a fake service. Pending HTTP requests are pending tasks: flush with `HttpTestingController` first.

**12. How do you review AI tests; why can 100 % coverage still be poor?** Check mirror assertions, hallucinated APIs, missing edge cases, over-mocking; then break the code to see if a test fails. Coverage shows code *executed*, not behaviour *verified*.

---

## 10. Cheat sheet

**Layers:** `features → core → shared` (down only; feature ↛ feature). Promote on the 2nd use. Composition root = `app.config.ts`.

```ts
// DI
export const T = new InjectionToken<string>('T', { providedIn: 'root', factory: () => 'default' });
{ provide: T, useValue: 'x' }  { provide: Abs, useClass: Impl }  { provide: Abs, useFactory: () => new Fake(seed) }
{ provide: A, useExisting: B }  { provide: T, useValue: x, multi: true }
inject(T, { optional: true, self: true, skipSelf: true, host: true });  runInInjectionContext(injector, () => inject(T));
// Vitest / TestBed
TestBed.configureTestingModule({ providers: [...] });  TestBed.inject(X);  TestBed.tick();  await fixture.whenStable();
vi.fn();  vi.spyOn(obj, 'm');  vi.useFakeTimers();  provideHttpClientTesting(); ctrl.expectOne(url).flush(data); ctrl.verify();
// Testing Library
await render(Cmp, { inputs, on: { out: spy }, providers });  screen.getByRole('button', { name: /x/i });  await findBy…
await userEvent.click(el);  expect(el).toBeVisible()/toBeDisabled()
// Harness
TestbedHarnessEnvironment.documentRootLoader(fixture);  MatButtonHarness.with({ text, ancestor });
{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }
// Playwright
await expect(locator).toBeVisible()/toHaveCount(n);  page.getByRole('dialog').getByRole('button', { name: 'Delete' });
```

**Resolution order:** element (up the DOM) → route env → root → platform → `NG0201`. Nearest wins. Component `providers` = one instance per component instance.
**Commands:** `npm test` · `npm test -- --coverage` · `npm run lint` · `npm run build` · `npm run e2e`. **Pyramid:** many unit → some component → few E2E.

---

## 11. Self-check

### 11.1 Checklist mapped to the roadmap's Definition of done

- [ ] All tests green (`npm test`: 29 pass; `npm run e2e`: 7 pass with the API up).
- [ ] Architecture rules enforced by lint (proved for all three layers).
- [ ] I can draw the DI resolution order and say which injector answered (config token → root; repository → root; `PRICE_FORMAT` → route in admin, root in catalog).
- [ ] Capstone complete, links every milestone note; 10-minute demo rehearsed.
- [ ] Feature A: lazy admin behind `canMatch`, Material, smart/presentational split, token + swappable repository + override (component-level one is your exercise).
- [ ] Feature B: unit, ATL, harness, Playwright, one AI batch reviewed, coverage read (80 % target vs ≈ 69 %).
- [ ] Feature C: lint fails on cross-feature import; ADR read/written; (stretch) Nx *not in the repo; say so if skipped*.

### 11.2 Quiz (answers below each)

1. Component `providers` has `CounterService`; two component instances. How many services?
   <details><summary>Answer</summary>Two: one per element.</details>
2. Root and the admin route both provide `PRICE_FORMAT`; a pipe in the admin table asks. Which wins?
   <details><summary>Answer</summary>The admin route's: nearer.</details>
3. Why is `ProductRepository` an abstract class?
   <details><summary>Answer</summary>Interfaces vanish at runtime; the abstract class is both contract and token.</details>
4. `inject(HttpClient)` in a button handler: error?
   <details><summary>Answer</summary>NG0203, outside an injection context. Use a field initialiser.</details>
5. `whenStable()` times out. First suspect?
   <details><summary>Answer</summary>An unflushed HTTP request.</details>
6. 100 % coverage but the suite stays green when you break `clamp`?
   <details><summary>Answer</summary>Tests execute code without asserting behaviour. Fix assertions; mutation-check.</details>

---

## 12. Glossary and further reading

### 12.1 Glossary

| Term | Meaning |
|---|---|
| **ADR** | Architecture Decision Record: decision, reasons, revisit triggers. |
| **ATL** | Angular Testing Library: user-centric component tests on `TestBed`. |
| **CDK** | Component Dev Kit: unstyled behaviour primitives. |
| **Composition root** | The one place dependencies are wired (`app.config.ts`). |
| **Coverage** | Share of code executed by tests (statements, branches, functions, lines). |
| **DI / Injector / Provider / Token** | Ask instead of create / holds providers, caches values / recipe for a token / the key. |
| **Element / Environment injector** | Tied to a DOM element / not tied to the DOM (platform, root, route). |
| **Fake / Stub / Spy / Mock** | Working simple version / fixed answers / records calls / programmed expectations. |
| **Federation, Host, Remote** | Loading separately deployed apps at runtime into a shell. |
| **Harness** | Class exposing a component's user-level operations, hiding its DOM. |
| **Injection context** | When `inject()` is legal. |
| **jsdom** | JavaScript DOM used to run tests in Node. |
| **Mirror test / Mutation check** | Test restating the implementation / changing code to see if tests fail. |
| **Nx** | Monorepo toolkit: project graph, affected, caching, boundaries. |
| **Overlay / Portal** | CDK floating-UI container at the end of `<body>`. |
| **Web-first assertion** | Playwright assertion that retries until true or timeout. |
| **Zoneless** | Angular without `zone.js`; signals/events trigger updates. |

### 12.2 Further reading (page names; search the official sites)

- angular.dev: **Dependency injection** ("Understanding dependency injection", "Defining dependency providers", "Injection context", "Hierarchical injectors"); **Testing** ("Component harnesses overview", "Migrating to Vitest", "Using zoneless in TestBed"); **Route guards**.
- material.angular.dev: "Dialog", "Table", "Theming", "Testing with component harnesses".
- Testing Library: "Which query should I use?"; Vitest: "Mocking", "Coverage"; Playwright: "Locators", "Auto-waiting", "Trace viewer".
- Nx: "Enforce module boundaries", "Adding Nx to an existing project"; `@angular-architects/native-federation` readme; adr.github.io for ADR templates.
