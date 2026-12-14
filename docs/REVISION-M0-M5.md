# Angular Interview Revision: M0 → M5 (60-minute read)

Built from your own notes (`learnings/`, `notes/`, upgrade log, capstone, metrics). Read top to bottom once; the **Say it** lines are what you'd actually say in an interview. Last section = rapid-fire Q&A and a final checklist.

**Time map (≈60 min):** M0 5 · M1 8 · M2 10 · M3 12 · M4 10 · M5 10 · Q&A 5

**Your story in 30 seconds (open with this):**
> "I took a real Angular 16 app through every major to 21 using `ng update` and schematics, then built a modern Angular 21 reference app (ShopLab) against a real API: standalone, signals, zoneless, SSR with incremental hydration, lazy routes + `@defer`, feature-layer architecture enforced by lint, DI-swappable repositories, and a test pyramid (29 unit/component tests + 7 Playwright). I measured it: 397 kB initial bundle, admin chunk (277 kB Material) kept out via lazy + `canMatch`, budgets that fail the build."

---

## M0: Basics (5 min)

**Component** = class (logic) + template (HTML) + styles, tied by `@Component({ selector, imports, templateUrl, styleUrl })`. App = tree of components. Styles are scoped by default. Since v19 `standalone: true` is the default, so a component lists its own dependencies in `imports` (no NgModule).

**Four bindings**

| Binding | Syntax | Direction |
|---|---|---|
| Interpolation | `{{ x }}` | class → text |
| Property | `[src]="x"` | class → element (DOM *property*, not HTML attribute) |
| Event | `(click)="f($event)"` | element → class |
| Two-way | `[(ngModel)]="x"` / `[(value)]` with `model()` | both |

Also: class/style bindings `[class.sold-out]="stock===0"`, template refs `#box`.

**Control flow** (replaces `*ngIf/*ngFor/*ngSwitch`)
```html
@if (c) {…} @else {…}
@for (p of items; track p.id) {…} @empty {…}     <!-- $index $first $last $even $odd $count -->
@switch (s) { @case ('a') {…} @default {…} }
```
`track` is **mandatory**: it's the identity key for DOM reuse. `track p.id` for data; `track $index` breaks when you remove/reorder (wrong rows reused, state leaks).

**Component communication:** data **down** via `input()` / `input.required<T>()`, events **up** via `output<T>()` + `.emit()`. Inputs/outputs are signal-based; old `@Input/@Output` still seen in legacy code. A child must not mutate its input. `computed()` for derived values (`isSoldOut`). Presentational components know nothing about where data comes from.

**Pipes:** transform for display only, original data untouched. Built-ins: `currency date uppercase titlecase percent json slice async`. Custom: `@Pipe({name})` + `transform()`. **Pure** by default (re-run only when input reference changes) → cheaper than a method call in the template (a method runs on every CD tick).

**Signals (first taste):** `signal(0)`, read `count()`, write `.set()` / `.update(n => n+1)`.

**TypeScript:** strict mode, interfaces vs types, unions (`string | null`), optional props, generics (`Paginated<T>`), decorators = functions applied to classes, ES modules. Avoid `any`; prefer `unknown`.

**Say it:** *"Angular is a tree of components; data flows down through inputs, events up through outputs; templates bind with four binding types; `@for` needs `track` because it's the DOM identity key."*

---

## M1: Routing, Data & Forms (8 min)

### DI & services
A service is a plain class the **injector** creates and hands out. `@Injectable({ providedIn: 'root' })` → one shared, tree-shakable instance. Why DI over `new X()`: swappable (tests, alternates), shared lifetime, no wiring by hand. Prefer `inject(X)` over constructor injection (details in M2). HTTP calls live in services, not components.

### Routing
- `provideRouter(routes, withComponentInputBinding())`.
- `Routes`: `path`, `component`/`loadComponent`, `title`, `redirectTo` + `pathMatch: 'full'`, children, `**` wildcard last (404).
- `<router-outlet>`, `routerLink`, `routerLinkActive`; `Router.navigate`.
- Route params `/products/:id`; **`withComponentInputBinding()`** feeds params, query params and resolver data straight into `input()`s (no `ActivatedRoute` needed).
- Query params (`?search=`) for filters that survive refresh/sharing.

### HttpClient
- `provideHttpClient(withFetch())` (`withFetch` recommended for SSR).
- Returns **Observables**, **lazy**: nothing is sent until subscribed (or `async` pipe / resource). Emits once, completes.
- Typed: `http.get<Paginated<Product>>(url, { params })`; `HttpParams` is immutable.
- Model API with interfaces. Handle **loading / success / error / empty** states.
- `HttpErrorResponse`: `status` (0 = network/CORS), `error.message`. Checkout mapping: 201 ok, 400 validation, 401 token, 402 card declined, 409 stock.

### RxJS just-enough
- Observable = function that wires work on subscribe and returns a **teardown**. Lazy, 0..n values, cancellable, re-runs per subscribe (cold). Promise = eager, 1 value, not cancellable.
- Operators: `map`, `tap`, `catchError`, `finalize`.
- **Search box:** `debounceTime(300)` → `distinctUntilChanged()` → `switchMap(q => http.get(...))`. `switchMap` **cancels the previous inner request** (shows as cancelled in Network tab) → no stale results racing.
- `async` pipe subscribes/unsubscribes for you + marks for check.
- Operator choice: `switchMap` = latest wins (search), `concatMap` = queue in order (saves), `mergeMap` = parallel, `exhaustMap` = ignore while busy (submit button).

### Reactive forms
- Model in TS: `FormControl / FormGroup / FormArray`; `inject(NonNullableFormBuilder)` gives typed controls (`string`, not `string | null`); `getRawValue()` typed.
- Validators: `required email minLength pattern`; custom = pure function `(control) => errors | null` (e.g. `notExpired` card expiry).
- State: `touched dirty invalid errors`. Show error only after `touched`; on invalid submit call `markAllAsTouched()`. Disable submit while invalid/submitting.
- Nested groups mirror the API payload. **Never trust client validation alone**: server returns 400 with messages.
- Template-driven vs reactive: reactive = explicit, testable, scalable (pick for non-trivial forms); template-driven = quick simple forms with `ngModel`.

**Say it:** *"Typing in the search box → debounce → distinct → `switchMap` to HTTP; if the user types again the in-flight request is cancelled, so only the newest result renders."*

---

## M2: Modern Foundations & Upgrade Path (10 min)

### Release cadence
Major every ~6 months (May/Nov). Each major: **6 months active + 12 months LTS (security only) = 18 months**. Only latest 3 supported. Breaking changes are **deprecated first** (≥2 majors), then removed. **update.angular.dev** gives the from→to checklist (Node/TS/RxJS, manual steps), always read it first.

### `ng update`
Reads installed versions → installs target → runs **only the migrations (schematics) between your version and target**, in order. A schematic edits a virtual file tree (AST for TS, parser for templates).
- **One major at a time**: migrations assume the previous major's code shape; peer deps (TS, RxJS, Material, NgRx) rarely allow jumps; one step = one commit = easy bisect.
- Routine: clean git tree → `ng update @angular/core@N @angular/cli@N` → update Material/CDK, NgRx, others → build + test → **commit** → repeat.
- Flags: `--allow-dirty` (lose clean diff), `--force` (last resort, hides peer conflicts), `--migrate-only --from --to`, `--create-commit`.
- Gotcha you hit: a local CLI may fetch the *latest* CLI (v22) which needs a newer Node → pin: `npx @angular/cli@21 update ...`.

### Your real 16 → 21 run (legacy-shop)

| Step | What changed automatically |
|---|---|
| 16→17 | `browserTarget` → `buildTarget` in angular.json |
| 17→18 | `HttpClientModule` → `provideHttpClient(withInterceptorsFromDi())` (class interceptor kept working) |
| 18→19 | `standalone: false` added to every declared class (because standalone became default) |
| 19→20 | tsconfig `moduleResolution: bundler`; Node 18 no longer enough (needs ≥20.19) |
| 20→21 | bootstrap options → providers (explicit `provideZoneChangeDetection()`); control-flow migration ran automatically |
| optional | `use-application-builder`: webpack → esbuild/Vite. Builds 16–27 s → 3–6 s; initial bundle 423 → 291 kB |

Then schematics on v21, in order: `standalone` ×3 modes (**convert → prune → bootstrap**) → `control-flow` → `inject` → `route-lazy-loading` → `self-closing-tag` → `cleanup-unused-imports` → optional signals ones. Build after each.

**What no tool did (by hand):** class guard/resolver/interceptor → functional; `HTTP_INTERCEPTORS` → `withInterceptors`; leftover routing NgModules → `*.routes.ts` + `app.config.ts`; `track p` (identity) → `track p.id`; BehaviorSubject → signals; tests.

**Honest limits:** nothing run in a browser for legacy-shop (compiled & type-checked only); tiny app, no Material/NgRx/SSR so peer-dep pain never showed.

### Esbuild/Vite application builder
`@angular/build:application`: `main` → `browser`; polyfills array (`["zone.js"]` or none); Vite dev server (native ESM, HMR); SSR + prerender in **one target**; output `dist/app/browser` + `dist/app/server`. Custom webpack config doesn't carry over.

### Standalone
NgModule did **two jobs**: (1) compilation scope (declarations/imports/exports), (2) DI providers. Standalone: job 1 → component's own `imports`; job 2 → provider functions (`provideRouter`, `provideHttpClient`) in `ApplicationConfig` or route `providers`. `bootstrapApplication(App, appConfig)`. Escape hatch for old libs: `importProvidersFrom(Module)`.

### Control flow
Compiled by Angular itself (not runtime directives) → less runtime code, smaller bundles. Required `track`. Extras: `@empty`, `@else if`, `@if (user(); as u)`. Review after migration: `trackBy` → `track`, leftover `ng-template`.

### `inject()` vs constructor
Same injector, same behaviour. Works only in an **injection context** (constructor, field initialisers, provider factories, `runInInjectionContext`); outside → `NG0203`. Why prefer: no parent-constructor re-declaration in inheritance, works in plain functions (enables **functional** guards/interceptors/resolvers), better token typing, `readonly` fields. Options: `{ optional, self, skipSelf, host }`.

### Functional guards / resolvers / interceptors

| Type | When | Returns |
|---|---|---|
| `CanActivateFn` | before activating (chunk already loaded) | bool / `UrlTree` / Observable/Promise |
| `CanMatchFn` | during **route matching, before lazy chunk downloads**; `false` → router tries next route | same |
| `CanDeactivateFn` | before leaving (unsaved changes) | same |
| `ResolveFn` | router waits; result in `route.data` / input via `withComponentInputBinding()` | data or `RedirectCommand` |

- Redirect by returning a **`UrlTree`** (`router.createUrlTree`): cancels current navigation, starts new one; no race.
- ShopLab: `canMatch` on `/admin` (non-admins never download Material chunk), `canActivate` on `/checkout` with `returnUrl`.
- Resolver trade-off: navigation feels "stuck" while resolving; fine for SSR/no flicker, bad for slow endpoints.
- **Interceptors:** `provideHttpClient(withFetch(), withInterceptors([timing, auth]))`. First in array = **outermost** (request: timing → auth → network; response reversed). `HttpRequest` is **immutable** → `req.clone({ setHeaders })`. Attach token **only to your API origin** (`req.url.startsWith(API_BASE_URL)`) or you leak it. Handle errors with `catchError` on `next(req)`. Sees every `HttpClient` call incl. `httpResource`.
- Test a guard: `TestBed.runInInjectionContext(() => guard(route, state))`.

### AI + schematics
Schematics = deterministic, tested → first. AI = the gaps (functional conversions, `track` keys, webpack config, library changes, explaining diffs). **Diff review checklist:** clean-commit baseline; `git diff --stat` plausibility; look for *behaviour* changes (removed providers, changed `track`, field-initialiser order, deleted modules carrying providers); leftovers (`TODO`, unused imports); **hallucinated APIs** → verify on angular.dev; build + tests + click through (green build ≠ works).

**Say it:** *"I upgrade one major at a time because each migration assumes the previous major's shape; schematics do the mechanical 90 %, I review the diff and hand-write functional guards/interceptors and meaningful `track` keys."*

---

## M3: Signals & Reactive State (12 min)

### Core primitives
```ts
const count = signal(0);
const double = computed(() => count() * 2);
count.set(2); count.update(n => n + 1);
```
- A signal = getter + version. Reading inside a reactive context (computed/effect/template) **auto-registers a dependency**. Graph is **dynamic** (`flag() ? a() : b()` depends only on what ran).
- `computed`: **lazy + memoised**; recomputes only when read *and* a dependency changed; equal result (`===`) doesn't notify dependents.
- **Push-pull**: write marks dependents dirty (push), values recalculated on read (pull) → no glitches.
- **Immutable updates** for arrays/objects: `update(l => [...l, x])`. `push()` keeps the same reference → "no change".
- `untracked()` reads without subscribing. `signal(v, { equal })` custom equality.

### `effect`
Side effects only (logging, localStorage, DOM, non-signal APIs). **Never derive state in an effect** (use `computed`/`linkedSignal`). Runs asynchronously during CD (not synchronously on `set`); injection context; `onCleanup`. Writing signals inside is allowed (v19+) but a smell.

> **Your real bug:** session persisted via `effect`; hard navigation right after login outran the effect → session lost (found by Playwright `a customer cannot open /admin`). Fix: write-through in `setSession()`. **Rule: if code must have run by the next line, don't use an effect.** (Cart uses an effect for localStorage; harmless to lose a few ms.)

### `linkedSignal`
Writable signal that **resets when a source changes**: "state derived from a source but editable". e.g. `page` resets to 1 when search/category/sort change; `page.set(3)` still works.

**Pick the tool:** total price → `computed`; save to localStorage → `effect`; selected row resets on filter change → `linkedSignal`.

### Signal APIs

| API | Replaces | Notes |
|---|---|---|
| `input()` / `input.required()` | `@Input` | read-only signal; `transform` option (`numberAttribute`) |
| `output()` | `@Output + EventEmitter` | not an RxJS subject |
| `model()` | `@Input + @Output xChange` | writable → `[(value)]` two-way |
| `viewChild()/viewChildren()` | `@ViewChild` | available after first render |
| `contentChild()/contentChildren()` | `@ContentChild` | projected content |

Inputs aren't available in the constructor (set after creation) → use `computed`/`effect`. `afterNextRender` for DOM access (skipped on server). Schematics: `signal-input-migration`, `output-migration`, `signal-queries-migration`.

### RxJS interop: when RxJS is still right
- `toSignal(obs, { initialValue })`: subscribes immediately, **auto-unsubscribes** on destroy, no `initialValue` → type includes `undefined`, errors rethrown on read.
- `toObservable(sig)`: uses an effect → async, only latest value per tick.
- Both need injection context (or `{ injector }`).
- **Signals:** synchronous UI state. **RxJS:** things defined by **time/sequence**: debounce/throttle, `switchMap` cancellation, retry/backoff, combining event streams, websockets, polling.
- Pattern: `toSignal(toObservable(query).pipe(debounceTime(300), distinctUntilChanged()), { initialValue: '' })`.

### Resources (async data as signals)
`httpResource(() => ({ url, params }))` → `value() isLoading() error() status() hasValue() reload()`.
- Request function is reactive; when its signals change it **reloads and cancels in-flight**. Return `undefined` → don't fetch.
- Status: `idle | loading | reloading | resolved | error | local`. `value()` keeps **previous value while reloading** (grid dims instead of flashing).
- `httpResource` (uses HttpClient → interceptors, SSR transfer cache, testing work) · `rxResource` (Observable loader) · `resource` (Promise loader).
- **Reads only**; writes stay `HttpClient`, then `reload()`. These APIs are newest; check stability labels.

### Forms
- **Typed reactive** (stable, used for checkout): `NonNullableFormBuilder`, nested groups, custom validator, show errors on `touched`.
- **Signal forms** (experimental in v21): `form(model, p => { required(p.email); ... })`, `[formField]`; **model signal is the source of truth**, field state as signals (`errors() touched() valid()`), `submit(form, fn)`. Smaller ecosystem; API may change.

### State management ladder (same cart, 3 ways)
1. **BehaviorSubject service**: `| async` per use; subscription/null handling.
2. **Signal service**: private writable + `asReadonly()` + `computed`; `{{ cart.count() }}`.
3. **NgRx SignalStore**: `withState → withComputed → withMethods (patchState) → withHooks`. Pure rules live in `cart.logic.ts` (unit-tested without Angular; caught a real out-of-stock bug).
4. **Classic NgRx**: action → reducer → state → selector (+ effects, DevTools time-travel). Heavy boilerplate; pays off with many teams / audit / replay.

| | Signal service | SignalStore | NgRx Store |
|---|---|---|---|
| Boilerplate | lowest | low | highest |
| Structure | convention | enforced shape | strict |
| DevTools | none | plugin | built-in |
| Use when | one feature, simple | shared feature state + structure | large app/team, auditability |

**Migrating a BehaviorSubject service:** add signal beside subject → expose `computed`s → templates `| async` → `()` → bridge leftovers with `toObservable` → delete subject. Don't expose the writable signal.

**Say it:** *"Signals for state the UI renders, RxJS for time and streams, bridged with `toSignal`/`toObservable`. `effect` is for side effects nobody waits for. Pick the lightest state container that works."*

---

## M4: Performance & Rendering (10 min)

**Rule: measure, don't guess.** One change → re-measure → keep the row.
**One line:** ship less JS (lazy, defer, budgets), run less of it (OnPush/zoneless), show pixels sooner (SSR, hydration, images).

### Change detection
- **Default:** every tick checks the *whole tree*. **zone.js** patches async APIs and triggers ticks (≈15 kB + overhead, ticks even when nothing relevant changed).
- **OnPush** checks a component only if: input reference changed, event fired inside it, a **signal read in its template changed**, `markForCheck()` (async pipe does it), or marked explicitly. Mutation trap: `push()` doesn't change the reference.
- Templates are **reactive consumers**: a signal change marks just that view (and ancestors up to root) dirty → **OnPush + signals = recommended default**. Lint rule `prefer-on-push-component-change-detection`.

### Zoneless
No zone.js; Angular is notified by: signal writes read in templates, `markForCheck`, `async` pipe, `ComponentRef.setInput`, template event listeners, view attach/remove. **Anything else is invisible** (plain field changed in `setTimeout` → screen doesn't update; fix: signal). v21 apps zoneless by default (`typeof Zone === 'undefined'`).
Migration: OnPush-safe first → signals for mutated fields → `provideZonelessChangeDetection()` → remove zone.js from polyfills/package → check zone-reliant libs → tests: no `fakeAsync`, use `await fixture.whenStable()` / `TestBed.tick()` → SSR stability via `PendingTasks` (`inject(PendingTasks).run`).

### `@defer`
```html
@defer (on viewport; prefetch on idle) { <app-reviews/> }
@placeholder (minimum 200ms) {…} @loading (after 100ms; minimum 500ms) {…} @error {…}
```
- Compiles block deps to dynamic `import()` → separate chunk. **Must be standalone and not used outside `@defer` in the same file**, else pulled into main chunk.
- Triggers: `idle` (default), `viewport` (needs placeholder with **one root element**), `interaction`, `hover`, `immediate`, `timer(5s)`, `when expr`. `prefetch` triggers download early, render later.
- **SSR renders the placeholder only.** Your reviews block deliberately keeps the slow 1.5 s endpoint off the server.

### Lazy routes & preloading
`loadComponent` / `loadChildren`. Admin chunk 277 kB (Material) not in initial. Preloading: `NoPreloading` (default, smallest start), `PreloadAllModules` (wastes bytes on admin), **custom selective** (`data: { preload: true }`, only cart). `canMatch` prevents the fetch; preloading respects it.

### SSR, hydration, prerender

| Mode | HTML | Use for | ShopLab |
|---|---|---|---|
| `Prerender` | build time, static | same for everyone | `/about`, `/not-found` |
| `Server` | per request | SEO + fresh data | `/`, `/products/:id` |
| `Client` | none (SPA) | user-specific, localStorage | cart, checkout, login, admin |

- **SSR** = real HTML for first paint/crawlers; cost = Node server CPU. **SSR alone doesn't make the page interactive faster**; **hydration** adopts the server DOM (no re-create, no flicker/CLS) using `ngh` annotations.
- **Hydration mismatch** (`NG0500` family): causes = `window/localStorage` during render, random/time values, invalid HTML nesting. Fix: `afterNextRender` / `isPlatformBrowser(PLATFORM_ID)`.
- `withEventReplay()`: clicks before hydration are recorded and replayed.
- **HTTP transfer cache:** server GETs serialised into the page, reused by browser (no duplicate call).
- **Incremental hydration:** `withIncrementalHydration()` + `@defer (hydrate on viewport)`: server renders block, browser leaves **inert HTML** and loads code on trigger. Cheap SEO content (related products) → `hydrate on viewport`; slow below-fold data (reviews) → plain `on viewport` (kept off server).
- **Security:** `security.allowedHosts` (host-header SSRF protection). Empty → SSR **silently falls back to client rendering** (you hit this).
- Verify: `curl localhost:4200/ | grep -c "<app-product-card"` → **12** (client-only: 0).

### Images, budgets, tree-shaking
- `NgOptimizedImage` (`[ngSrc]`): lazy by default; `priority` → eager + `fetchpriority=high` + preload hint, **only on the LCP image**; requires `width/height` or `fill` → **prevents CLS**; custom **loader** builds `srcset` (400w/800w); preconnect warning for LCP origin.
- **Budgets** in `angular.json`: initial 450 kB warn / 600 kB **error**; regression **fails `ng build`** (proved at 300 kB, exit 1). Next step when failing: `source-map-explorer`.
- **Tree-shaking:** standalone `imports`, `provideX` functions, `providedIn: 'root'` are tree-shakable; side-effect barrels and `import * as` are not.

### Core Web Vitals

| Metric | Good | Angular culprit |
|---|---|---|
| **LCP** | ≤ 2.5 s | late/unprioritised hero image, client-only render |
| **INP** | ≤ 200 ms | long CD ticks, heavy handlers |
| **CLS** | ≤ 0.1 | images without dimensions, late content |
| **TBT** (lab proxy for INP) | ≤ 200 ms | big bundles, hydration work |

Lighthouse on **production build**, incognito, 3 runs, median. Angular DevTools Profiler for components checked per tick. Throttle "Fast 4G" + 4× CPU.

**Your numbers:** initial 397.12 kB raw / 112.71 kB gzip · admin lazy 277.23 kB / 50.94 kB · legacy after upgrade 275.79 kB / 78.77 kB · prerendered 2 static routes.
*(Lighthouse before/after rows in `metrics/baseline.md` are still empty. Fill them, or don't quote Lighthouse scores in the interview.)*

**Say it:** *"SSR gives pixels sooner, hydration makes them interactive without re-rendering, `@defer` + lazy routes cut JS, OnPush/zoneless cut CD work, budgets stop regressions."*

---

## M5: Architecture, DI, Testing (10 min)

### Feature-based structure
```
core/      singletons: auth, interceptors, cart store, repositories, tokens   (may use shared)
shared/    models, pipes, dumb UI                                             (uses nothing above)
features/  catalog | cart | checkout | auth | admin | about                   (use core+shared, NEVER each other)
```
- By feature, not by type: one folder per change, lazy-loadable, ownable, deletable.
- **Dependency rule (enforced by lint):** arrows only down `feature → core → shared`. Shared by 2+ features → move **down** (cart store in `core/cart`). Used by 1 → keep local.
- **Smart (container)** knows services/router/stores (test with fake repo) vs **presentational** only inputs/outputs (render + click, assert output). Domain boundaries by business capability.
- Proof: add cross-feature import → `npm run lint` fails "Feature catalog must not import another feature".

### Advanced DI
**Resolution order:** 1) **Element injector** chain (component `providers`/`viewProviders`, up DOM tree) → 2) **Environment injector** chain (route `providers`, lazy roots → root: `ApplicationConfig`, `providedIn: 'root'`) → 3) Platform → `NullInjectorError` (or default if `optional`). **Nearest wins** → override per subtree.

| Provider | Meaning |
|---|---|
| `useClass` | `new C()` |
| `useValue` | exact value |
| `useFactory` (+`inject()`) | build it |
| `useExisting` | alias |
| `multi: true` | collect into array (`HTTP_INTERCEPTORS`) |

- **`InjectionToken`** with `providedIn: 'root', factory` → tree-shakable default, overridable (`API_BASE_URL`). Interfaces don't exist at runtime → use a token, or an **abstract class (its own token)**.
- `viewProviders` not visible to projected `ng-content` children. Component-level `providers` → **one instance per component instance**, destroyed with it.
- `provideAppInitializer`, `provideEnvironmentInitializer`; `inject(X, { self, skipSelf, host, optional })` replace `@Self/@SkipSelf/@Host/@Optional`.

**Your 3 DI demos:**
1. **Config token** `API_BASE_URL` (services, interceptors, image loader, tests).
2. **Swappable implementation:** `ProductRepository` (abstract) ← `HttpProductRepository` or `InMemoryProductRepository`; chosen in one place; admin page test runs a full smart component with **no HTTP mocking**.
3. **Hierarchical override:** `PRICE_FORMAT` default `$12.00`; admin route `providers` override → `USD 12.00` only in admin subtree. Same pipe class, different injector.

### Nx & boundaries
Nx = monorepo toolkit: **project graph, affected-only build/test, caching (local/remote), generators**. Libraries have a public API and **tags** (`type:feature`, `type:ui`, `scope:shop`); `@nx/enforce-module-boundaries` enforces which tags may depend on which, even across path aliases (`@shop/ui`). `npx nx init` to adopt; move folders into libs gradually.
**What you did instead:** ESLint `no-restricted-imports` regexes per folder (same rule, no tool). Limits: relative imports only, one project, no caching/affected. **Move to Nx when:** multiple apps, teams, CI time.

### Micro-frontends
Independently built/deployed apps composed at runtime. Angular: **Native Federation** (esbuild, import maps) or **Module Federation** (webpack); host loads remotes, shares singletons (`@angular/core`, router).
**Costs:** version skew, runtime (not build) failures, duplicate bundles, harder local dev, cross-app auth/state/routing contracts, slower load, observability.
**Worth it:** many teams deploying independently on different cadences, or piecewise migration of a huge legacy app. **Not:** one team/one pipeline/"cleaner code". **ShopLab: no** (ADR 0001); feature folders + lint boundaries get it cheaper.

### CDK & Material
CDK = unstyled behaviour primitives (overlay/portal, a11y focus trap/live announcer, drag-drop, virtual scroll, table, layout, **test harnesses**). Material = styled on CDK, themed via **Material 3 design tokens** (`--mat-sys-*` CSS vars). Design system layers: tokens → primitives → patterns → docs. Honest note: Tailwind (catalog) + Material (admin) mixed; preflight can fight Material, choose one primary in a real system.

### Testing
| Level | Tool | POC |
|---|---|---|
| Pure logic | Vitest | `cart.logic.spec`, pipe, validator |
| Services/stores/guards/interceptors | Vitest + TestBed | cart store, `auth.guard.spec`, interceptors, resolver |
| Component, user-centric | **Angular Testing Library** | product-card, checkout |
| Component, Material | **Harnesses** | confirm-dialog, admin page |
| E2E | **Playwright** | 7 tests, real API + browser |

**Rule: test at the lowest level that can catch the bug; one E2E per critical journey.**
- **Vitest** via `@angular/build:unit-test`, esbuild pipeline, **jsdom**; `vi.fn()` not `jest.fn()`.
- **Zoneless tests:** no `fakeAsync`; `await fixture.whenStable()` + `TestBed.tick()`. A **pending HTTP request keeps the app unstable** → flush before `whenStable()`.
- **ATL:** "test the way users use it": `getByRole` > `getByLabelText` > `getByText` > `data-testid`; `userEvent`; refactors don't break tests.
- **Harnesses** hide DOM (`MatTableHarness.getRows()`); jsdom has no animations → `MATERIAL_ANIMATIONS` `animationsDisabled: true` or dialogs never close.
- **Playwright:** real browser, auto-wait (no sleeps), isolated context per test, traces on failure. Lessons: don't `goto` right after clicking login (aborts request); `addInitScript` re-runs each navigation.
- **Coverage** finds untested code, not tested behaviour. Yours: 68.7 % statements / 63.7 % branches / 69.5 % lines; weak: `AuthService`, product form dialog, `OrderService`. 29 unit tests in 10 files + 7 E2E.
- **Reviewing AI-generated tests:** behaviour vs mirror-the-implementation; hallucinated APIs (jest vs vitest, `fakeAsync` in zoneless); missing edge cases (**mutation check**: break the code, does a test fail?); over-mocking the thing under test; flaky timers. Real data point: hand-written `cart.logic.spec` found the out-of-stock bug the UI hid.

### Lessons learned (great interview stories)
1. Test caught a bug the UI hid (out-of-stock add, `clamp` with `max < min`).
2. Playwright exposed an `effect` race (session persistence).
3. SSR silently fell back to client rendering with empty `allowedHosts`: read the server log, not just the page.
4. Pending HTTP keeps zoneless tests unstable.
5. `ng update` pulled the latest CLI/Node requirement: pin `npx @angular/cli@N`.

---

## Rapid-fire Q&A (answer aloud, 5 min)

1. **Why `track` in `@for`?** DOM identity key; `track p.id` reuses DOM correctly; `$index` misbehaves on reorder/remove.
2. **Signal vs Observable?** Signal = always has a current sync value, UI state, auto dependency tracking. Observable = stream over time, lazy, cancellable, operators for time/async.
3. **`computed` vs `effect` vs `linkedSignal`?** Derive / side-effect / derive-but-writable-and-resettable.
4. **Why not mutate arrays in signals/OnPush?** Same reference = no change detected.
5. **`switchMap` vs `mergeMap` vs `concatMap` vs `exhaustMap`?** Cancel previous / parallel / queue / ignore new while busy.
6. **`canActivate` vs `canMatch`?** canMatch runs at matching, before the lazy chunk downloads; canActivate after chunk is loaded.
7. **Interceptor order?** First = outermost; request in order, response reversed; requests immutable → clone.
8. **Why `ng update` one major at a time?** Migrations assume previous major's shape; peer deps; isolated diffs.
9. **LTS?** 6 months active + 12 months security-only = 18 months.
10. **What did NgModule do?** Compilation scope + DI providers; standalone splits into `imports` + provider functions.
11. **Why `inject()`?** Functional APIs, inheritance, typing; injection context only (`NG0203`).
12. **Default vs OnPush vs zoneless?** Check all / check when inputs, events, signals, markForCheck / no zone.js, signals notify Angular.
13. **What breaks in zoneless?** Plain fields mutated in async callbacks; zone-dependent libs; `fakeAsync` tests.
14. **SSR vs hydration vs prerender?** HTML per request / adopt server DOM and make interactive / HTML at build time.
15. **Hydration mismatch cause?** Browser-only APIs or non-deterministic values during render; invalid HTML nesting.
16. **`@defer` pitfalls?** Dep used outside block or non-standalone → in main chunk; `on viewport` needs one-root placeholder; SSR renders placeholder only.
17. **LCP fixes?** `priority` on LCP image, SSR, preconnect, correct `sizes/srcset`, no layout shift (dimensions).
18. **DI resolution order?** Element injector chain → environment (route → root) → platform → error. Nearest wins.
19. **How do you test a smart component without HTTP mocking?** Provide `InMemoryProductRepository` for the abstract `ProductRepository` token.
20. **When Nx? When micro-frontends?** Multiple apps/teams/CI time / many teams deploying independently. Not for a single team.
21. **SignalStore vs NgRx Store?** SignalStore: low boilerplate, feature-scoped; NgRx: strict, DevTools/time-travel, large teams.
22. **How do you review an AI-generated migration or test?** Clean-commit diff, behaviour changes, hallucinated APIs, mutate-to-verify, run the app.

## Final 5-minute checklist (tick before the interview)

- [ ] Can I recite the 30-second story and the 5 lessons learned?
- [ ] Can I draw the DI resolution order and name which injector answered each of the 3 demos?
- [ ] Can I convert a class guard to `CanActivateFn` on a whiteboard (and explain `UrlTree`)?
- [ ] Can I explain `effect` bug: why persistence belongs in `setSession()`?
- [ ] Do I remember the numbers: 397 kB initial, 277 kB admin lazy, 12 SSR cards, 29 + 7 tests, 68.7 % coverage?
- [ ] Do I know what is **not** done (no Lighthouse numbers filled; legacy app not run in browser; signal forms experimental)? Say so honestly.
