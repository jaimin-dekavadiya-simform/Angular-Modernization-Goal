# Interview Guide: Angular Modernization POC (end to end)

How to use this: read Part 0 and Part 1 first (10 minutes). Then read each part and say it out loud in your own words. Every section has **What** (what it is), **Why** (why it exists), and **Why not the old way** (why this instead of that).

Everything here comes from your real code. Where a claim is a number, it was measured (see `docs/metrics/baseline.md`).

---

## Part 0: The 60-second pitch (memorize this)

> "I built a proof of concept to show how to modernize an Angular app. There are three projects.
> **`legacy-shop`** is a small Angular 16 app written the old way (NgModules, `*ngIf`, constructor injection, class guards). I upgraded it to Angular 21 one major version at a time with `ng update`, then ran the official schematics (standalone, control flow, `inject()`, lazy routes) and finished the rest by hand.
> **`shoplab-poc`** is a new Angular 21 app that uses every modern feature together: standalone, signals, `httpResource`, SignalStore, zoneless, `@defer`, SSR with incremental hydration, Material admin, and tests. It talks to **`shoplab-api`**, a NestJS backend I use as a realistic server.
> I measured the result: the initial bundle is 397 kB, the heavy admin area (277 kB) never loads for normal visitors, SSR sends real HTML with 12 product cards, and I have 29 unit tests plus 7 end-to-end tests."

---

## Part 1: The big picture

### 1.1 The three projects and how they connect

```
 legacy-shop (Angular 16 -> 21)      shoplab-poc (Angular 21)  ───HTTP/WebSocket───>  shoplab-api (NestJS)
 "How do I UPGRADE an old app?"      "How should a NEW app look?"                       "A realistic backend"
 (migration story)                   (modern architecture story)                         (auth, products, cart, orders, live stock)
```

- **legacy-shop** answers: *"How do I move a real old app forward safely?"* It never talks to the backend at runtime. It only copies the URLs and JSON shape.
- **shoplab-poc** answers: *"What does a modern Angular app look like when you use all the new features?"*
- **shoplab-api** exists so the POC has real things to deal with: slow endpoints (reviews take 1.5 s on purpose), login with JWT, admin-only routes, a fake payment that declines cards ending in `0002`, and a websocket that pushes live stock.

### 1.2 Why I made two frontend apps (a good interview point)
Migration and greenfield are different skills. In real work you do **both**: you upgrade old code, and you write new code the modern way. The legacy app proves I can do the first. The POC proves I know where the destination is.

### 1.3 Why Angular 21 specifically
- Angular ships a **major version every 6 months**. Each major is supported for ~18 months (6 active + 12 LTS). Old versions stop getting security fixes, so staying current is a security and hiring issue, not just fashion.
- Angular 21 makes **zoneless the default**, has stable **signals**, the new **control flow**, and the **esbuild builder**. Everything modern lines up in v21.

---

## Part 2: Folder structure (every folder explained)

### 2.1 Repo root

```
Angular-Modernization-Goal/
├── legacy-shop/     Angular 16 app, upgraded to 21 (migration project)
├── shoplab-poc/     Modern Angular 21 app (the main POC)
├── shoplab-api/     NestJS backend (the server the POC talks to)
├── angular-practice/  early practice work (M0–M1: basics, routing, forms)
├── docs/            all notes, guides, metrics, upgrade logs, ADR
├── examples/        small code examples
├── package.json     root tooling only
└── README.md
```

### 2.2 `docs/`

```
docs/
├── GOAL.md           the 4-week learning goals
├── ROADMAP.md        step-by-step plan
├── CAPSTONE.md       final summary: what was built, goal->proof map, metrics, playbook, lessons
├── adr/0001-no-micro-frontends.md   a written decision: why NOT micro-frontends
├── metrics/baseline.md              measured numbers (bundle sizes, SSR proof)
├── upgrade-log/      raw CLI logs + diffs of EVERY upgrade step (step-01-v17 ... step-10-manual)
├── learnings/        my notes per milestone (m0 ... m5)
├── guides/           long explainers per milestone (m2 ... m5)
└── REVISION-M0-M5.md quick revision sheet
```
**Why it matters:** an ADR (Architecture Decision Record) shows you write down *why* you decided something. Interviewers love that.

### 2.3 `shoplab-poc/` (the main app)

```
shoplab-poc/
├── angular.json            build config: builder, SSR, budgets
├── package.json            dependencies and scripts
├── tsconfig.json           strict TypeScript settings
├── eslint.config.mjs       lint rules INCLUDING architecture boundary rules
├── playwright.config.ts    end-to-end test config
├── .postcssrc.json         turns on Tailwind
├── e2e/shop.spec.ts        7 Playwright end-to-end tests
├── public/                 static files (favicon)
└── src/
    ├── main.ts             browser entry point
    ├── main.server.ts      server (SSR) entry point
    ├── server.ts           Express server that serves SSR
    ├── index.html          the single HTML page
    ├── styles.css          Tailwind import
    ├── material-theme.scss Angular Material theme
    ├── test-setup.ts       adds jest-dom matchers to Vitest
    └── app/
        ├── app.ts                 root component (header + router outlet)
        ├── app.config.ts          composition root: ALL app-wide providers
        ├── app.config.server.ts   same config + server rendering
        ├── app.routes.ts          top-level routes (lazy)
        ├── app.routes.server.ts   per-route render mode (SSR / prerender / client)
        ├── core/                  app-wide singletons (no UI)
        │   ├── auth/      auth.service.ts, auth.guard.ts
        │   ├── cart/      cart.logic.ts (pure), cart.store.ts (SignalStore)
        │   ├── config/    api-base-url.token.ts, image-loader.ts, selective-preloading.ts
        │   ├── data/      product.repository.ts (abstract) + http + in-memory + providers
        │   ├── http/      http-interceptors.ts
        │   └── live/      stock-live.service.ts (websocket)
        ├── features/              one folder per business area (each lazy)
        │   ├── catalog/   list page, detail page, resolver, reviews, related-products
        │   ├── cart/      cart page
        │   ├── checkout/  checkout page, order service
        │   ├── auth/      login page
        │   ├── admin/     admin page, table, form dialog, routes
        │   └── about/     about page, not-found page
        └── shared/                reusable, no business logic
            ├── models/    shop.models.ts (TypeScript types of API data)
            ├── pipes/     price-format.pipe.ts
            └── ui/        product-card, quantity-stepper, confirm-dialog
```

### 2.4 The three-layer rule (explain this confidently)

```
shared  <-  core  <-  features
```
- **shared** can import nothing from core or features. (Lowest layer: types, pipes, dumb UI.)
- **core** can import shared, never features. (App-wide singletons.)
- **a feature** can import core and shared, **never another feature**.

**Why:** if `catalog` imports `checkout`, you can't change or lazy-load one without the other, and dependencies become a tangle. **It is enforced by ESLint** (`eslint.config.mjs`), so the build fails if someone breaks it. Rules enforced by a tool survive; rules in a wiki get forgotten. Nx does the same thing across libraries; I did the zero-dependency version for one project.

### 2.5 `shoplab-api/` (NestJS), short version
```
src/
├── auth/        login, register, JWT, guards (jwt-auth.guard, roles.guard)
├── products/    CRUD + search/sort/pagination
├── categories/  list + admin CRUD
├── reviews/     GET is delayed on purpose
├── cart/        server-side cart
├── orders/      checkout in a DB transaction, fake payment, stock decrement
├── realtime/    socket.io gateway + optional stock ticker
├── common/      decorators (@Public, @Roles), chaos interceptor, DTOs
├── config/      env-based configuration
└── database/    SQLite by default, Postgres optional
```
Global guards in `app.module.ts`: Throttler (rate limit) → JWT guard → Roles guard. Routes are **private by default**; `@Public()` opens one. Default accounts: `admin@shoplab.dev / Admin123!`, `user@shoplab.dev / User123!`.

---

## Part 3: The migration story (legacy-shop, Angular 16 → 21)

### 3.1 What the starting app looked like (v16 "old way")
Hand-written to look like real legacy code:
- `AppModule`, `AppRoutingModule`, lazy `ProductsModule` + `ProductsRoutingModule`, `SharedModule`
- Templates with `*ngIf`, `*ngFor`, `ngSwitch`, `ngClass`
- **Constructor injection** everywhere
- `CartService` and `AuthService` using `BehaviorSubject`
- **Class-based** `AuthGuard implements CanActivate`, `ProductResolver implements Resolve`, `AuthInterceptor implements HttpInterceptor`
- Webpack-based builder

### 3.2 The golden rule: ONE major version at a time
Command used each time:
```
npx @angular/cli@N update @angular/core@N @angular/cli@N
```
**Why one at a time:** each major ships migration scripts ("schematics") written only for the step N-1 → N. If you jump 16 → 21 directly, those scripts are skipped and you get a pile of errors with no way to know which version caused them. One step at a time means: if the build breaks, you know exactly which version did it, and the diff is small enough to review.

**Why `npx @angular/cli@N` and not plain `ng update`:** I hit a real problem: a local `ng update` fetched the *latest* CLI (v22) which refused my Node version. Pinning the CLI version keeps the tool matched to the step.

**Why build after every step and commit:** a green build is your safety net. "Never batch" is the rule.

### 3.3 Step by step: what each upgrade changed and why

| Step | What `ng update` did automatically | Why it matters |
|---|---|---|
| **16 → 17** | `angular.json`: `browserTarget` renamed to `buildTarget` | Pure rename. Old name was deprecated. |
| **17 → 18** | `HttpClientModule` → `provideHttpClient(withInterceptorsFromDi())` | Angular is replacing "import a module" with "call a provider function". `withInterceptorsFromDi()` is the bridge so the old class interceptor kept working. |
| **18 → 19** | Added `standalone: false` to every declared component/pipe | In v19, **standalone became the default**. Old NgModule components must now say they are NOT standalone, or they'd break. This was bookkeeping, not a behaviour change. |
| **19 → 20** | `tsconfig` `moduleResolution: bundler`; angular.json generation defaults kept | Modern bundlers resolve imports differently; this matches reality. Also needed Node ≥ 20.19. |
| **20 → 21** | `main.ts` got `provideZoneChangeDetection()`; **control-flow migration ran automatically** | v21 apps are zoneless by default. The tool added the zone provider so my *existing* app keeps behaving the same. It's the safe choice: it does not silently change behaviour. |

**Node trap (a real lesson):** v16–19 ran on Node 18; v20+ needed Node 24. Real teams use a Node version manager.

### 3.4 After reaching v21: modernize the *code style* (schematics, in this order)

| # | Schematic | Result in legacy-shop | Why this one, in this order |
|---|---|---|---|
| 1 | `use-application-builder` | webpack builder → esbuild `@angular/build:application`. Initial bundle 423 kB → 291 kB. Builds 16–27 s → 3–6 s. | Optional, so it never runs unless you ask. I ran it **after** reaching v21 so I never mixed two kinds of change. Warning: output moves to `dist/<name>/browser`, so check your deploy pipeline. |
| 2 | `standalone` mode 1: `convert-to-standalone` | removed `standalone:false`, added `imports: [...]` to components | Converts the *classes*. |
| 3 | `standalone` mode 2: `prune-ng-modules` | deleted only `SharedModule` (empty) | Removes modules that became empty. It correctly left routing modules because they still hold routes. |
| 4 | `standalone` mode 3: `standalone-bootstrap` | deleted `AppModule`, `main.ts` now uses `bootstrapApplication` | Only safe once everything under it is standalone. **The order matters: convert → prune → bootstrap.** |
| 5 | `control-flow` | "nothing to do" (v21 `ng update` already did it) | `*ngIf/*ngFor` → `@if/@for`. |
| 6 | `inject` | constructors → `inject()` in 9 files | Next section explains why. |
| 7 | `route-lazy-loading` | 8 routes `component: X` → `loadComponent: () => import(...)` | Smaller first download. |
| 8 | `self-closing-tag` | `<router-outlet></router-outlet>` → `<router-outlet />` | Style only. |
| 9 | `ngclass-to-class` | `[ngClass]` → `[class.low-stock]` | Simpler, faster. |
| 10 | `router-testing-module-migration` | `RouterTestingModule` → `RouterModule`, I then hand-edited to `provideRouter([])` | `RouterTestingModule` is deprecated. |
| 11 | `cleanup-unused-imports`, `signals` (inputs/outputs/queries), `common-to-standalone` | nothing to change | Ran to prove there was nothing left. |

### 3.5 What the tools could NOT do (I did these by hand: this is a great interview answer)

| Task | Why no tool did it |
|---|---|
| Class `AuthGuard` → functional `authGuard` | Tools can't safely rewrite class logic. |
| Class `ProductResolver` → `ResolveFn` | same |
| Class `AuthInterceptor` → `HttpInterceptorFn` + `withInterceptors([...])` | same |
| Delete `AppRoutingModule`, `ProductsRoutingModule`, `ProductsModule` → plain `app.routes.ts`, `products.routes.ts`, `app.config.ts` | The schematic keeps modules that hold `forRoot`/`forChild`. |
| `track p` → `track p.id` | The tool cannot know your unique key. It used `track p` (identity). |
| `BehaviorSubject` → signals | Judgment call: left for Milestone 3 on purpose. |

**Lesson:** tools do the mechanical 80%; humans do anything that needs judgment. Always review the diff.

### 3.6 Before vs After: show these code snippets

**Guard**
```ts
// BEFORE (v16): a class
@Injectable({ providedIn: 'root' })
export class AuthGuard implements CanActivate {
  constructor(private auth: AuthService, private router: Router) {}
  canActivate() { return this.auth.isLoggedIn() ? true : this.router.parseUrl('/login'); }
}

// AFTER (v21): a function
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isLoggedIn() ? true : router.parseUrl('/login');
};
```
**Why:** less boilerplate (no class, no `implements`, no constructor), easy to test (just call it in an injection context), and works with tree-shaking.

**Interceptor registration**
```ts
// BEFORE: a class registered with a magic token
providers: [{ provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true }]
// AFTER: a plain function, order visible in an array
provideHttpClient(withInterceptors([authInterceptor]))
```
**Why:** the order of interceptors matters, and an array shows the order. `HTTP_INTERCEPTORS` with `multi: true` hides it.

**Bootstrap**
```ts
// BEFORE
platformBrowserDynamic().bootstrapModule(AppModule)
// AFTER
bootstrapApplication(AppComponent, appConfig)
```

### 3.7 The migration playbook (say this as a numbered list)
1. Read update.angular.dev for the exact from→to. Check Node/TypeScript requirements.
2. Clean git tree. One major at a time.
3. Build + test + commit after **every** major.
4. At the target version: application builder → standalone (3 modes) → control flow → `inject()` → lazy routes → cleanup.
5. Do by hand what tools skip: functional guards/resolvers/interceptors, leftover modules, `track` keys.
6. Review every diff. **Run the app**, not just the build.
7. Grep at the end: `NgModule`, `*ngIf`, `constructor(` should be zero.

### 3.8 Honest limits of the migration (say these; it makes you credible)
- It was a **tiny app with no Material/NgRx/i18n**, so the real-world pain of third-party peer dependencies never showed up.
- It was verified by **build and type-check**, not by running it in a browser.
- `zone.js` was kept on purpose; zoneless is done in the POC instead.
- A leftover unused dependency (`platform-browser-dynamic`) remained.

---

## Part 4: The POC walked through file by file

I go in the order the browser runs the code: entry → config → routes → core → features → shared → tests.

### 4.1 Build and config files

**`angular.json`**
- `"builder": "@angular/build:application"`: the **esbuild + Vite** builder. *Why not webpack:* much faster builds, and it is the only builder that does SSR and prerender in one pipeline.
- `"browser": "src/main.ts"` and `"server": "src/main.server.ts"`: two entry points, one for the browser, one for the server.
- `"outputMode": "server"` and `"ssr": { "entry": "src/server.ts" }`: build a Node server, not just static files.
- `"security": { "allowedHosts": ["localhost"] }`: SSR refuses unknown `Host` headers (protects against host-header attacks). **Real gotcha from the project:** if this is empty, SSR silently falls back to client rendering, so check the server log, not just the page.
- No `polyfills: ["zone.js"]`: this is what makes it **zoneless**.
- `budgets`: initial warning 450 kB, **error 600 kB**; any component style error 8 kB; the `admin-products-page` chunk error 450 kB. *Why:* a budget turns performance into a failing build. I verified it by lowering to 300 kB and the build failed with exit code 1.
- `test` uses `@angular/build:unit-test` (Vitest). *Why not Karma/Jasmine:* Karma is deprecated, slow (launches a real browser). Vitest is fast and uses jsdom.

**`tsconfig.json`**: `strict: true`, `strictTemplates: true`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`. *Why:* catch bugs at compile time, including bugs inside templates.

**`package.json` key dependencies**
| Package | Why |
|---|---|
| `@angular/ssr`, `express` | server-side rendering |
| `@ngrx/signals` | the SignalStore for the cart |
| `@angular/material`, `cdk` | admin UI (table, dialog, form fields) |
| `socket.io-client` | live stock websocket |
| `tailwindcss` | utility CSS for fast styling |
| `vitest`, `@testing-library/angular`, `jsdom` | unit/component tests |
| `@playwright/test` | end-to-end tests |
| `angular-eslint` | lint + architecture rules |

**`index.html`:** `<link rel="preconnect" href="http://localhost:3000">`. *Why:* images come from the API host. Preconnect opens the connection early so the main image (LCP) loads sooner, and `NgOptimizedImage` warns if you forget it.

### 4.2 `main.ts`, `main.server.ts`, `server.ts`
- `main.ts`: `bootstrapApplication(App, appConfig)`. No `AppModule`.
- `main.server.ts`: same, but with the server config and a `BootstrapContext` (needed since v19 for SSR).
- `server.ts`: an Express server. `express.static(... maxAge: '1y')` serves built files with long caching (safe because filenames have hashes: `outputHashing: "all"`). Everything else goes to `angularApp.handle(req)`, which renders the page to HTML.

### 4.3 `app.config.ts` (the composition root): explain every provider

| Line | What | Why this instead of that |
|---|---|---|
| `provideBrowserGlobalErrorListeners()` | catches uncaught errors | Replaces what Zone used to do for error reporting. Needed once zone is gone. |
| `provideRouter(routes, withComponentInputBinding(), withPreloading(SelectivePreloading))` | the router | `withComponentInputBinding` turns route params and resolver data into component `input()`s, so no `ActivatedRoute` injection or `subscribe`. Custom preloading: see 4.6. |
| `provideHttpClient(withFetch(), withInterceptors([timingInterceptor, authInterceptor]))` | HTTP | `withFetch()` uses the browser `fetch` API instead of XHR, recommended for SSR. Functional interceptors, order = array order. |
| `provideClientHydration(withEventReplay(), withIncrementalHydration())` | hydration | Reuse server HTML instead of rebuilding. Event replay: clicks made before hydration finishes are replayed. Incremental: `@defer (hydrate on ...)` blocks stay inert until needed. |
| `provideProductRepository()` | wires the data layer | One place decides HTTP vs in-memory. |
| `provideProductImageLoader()` | image URLs for `NgOptimizedImage` | See 4.7. |

**No `provideZoneChangeDetection()` here. That absence is the feature:** zoneless is the default in v21.

**`app.config.server.ts`:** `mergeApplicationConfig(appConfig, serverConfig)` adds `provideServerRendering(withRoutes(serverRoutes))` on top, so browser and server share one config.

### 4.4 `app.routes.ts`: lazy routes and guards

- Every route uses `loadComponent` or `loadChildren` with dynamic `import()`. *Why:* each page becomes its own file (chunk), downloaded only when visited.
- `authGuard` on `/checkout` (needs login).
- `canMatch: [adminMatchGuard]` on `/admin`. **Key point:** `canMatch` runs **before** the chunk downloads, so a non-admin never downloads the 277 kB admin code. `canActivate` would run *after* download. That is why I chose `canMatch` here.
- `data: { preload: true }` on cart: marks it for early download.
- `{ path: '**', redirectTo: 'not-found' }`: catch-all.
- `title: '...'` on routes: sets `document.title` without code.

### 4.5 `app.routes.server.ts`: pick a render mode per route

| Route | Mode | Why |
|---|---|---|
| `about`, `not-found` | **Prerender** (HTML built once at build time) | No per-user data. Fastest possible. |
| `**` (catalog, product pages) | **Server** (HTML per request) | Fresh data + SEO (search engines see products). |
| `cart`, `checkout`, `login`, `admin` | **Client** (normal SPA) | They depend on `localStorage`/login. No point rendering on server. |

*Why not "SSR everything":* SSR costs server CPU and complexity. Use it only where it gives SEO or speed benefits.

### 4.6 `core/config/selective-preloading.ts`
A custom `PreloadingStrategy`: `route.data?.['preload'] ? load() : of(null)`.
- Default: lazy routes load only on click (slow next page).
- `PreloadAllModules`: downloads everything, including the 277 kB admin. Wasteful.
- **Mine:** only routes that opt in (the small cart page). Best of both.

### 4.7 `core/config/image-loader.ts` + `NgOptimizedImage`
- `IMAGE_LOADER` tells `NgOptimizedImage` how to build a URL for a given width. The API only has 400px and 800px files, so the loader snaps to the nearest.
- In templates: `[ngSrc]="product().slug" ngSrcset="400w, 800w" sizes="..." width="400" height="300"`. 
- `priority` on the first card only (`[priority]="first"`): sets `fetchpriority=high`, `loading=eager`; all others are `lazy`. **Why:** the first image is the likely LCP (Largest Contentful Paint). Prioritizing everything defeats the purpose.
- `width`/`height` reserve space, so the page doesn't jump (**CLS**).
- *Why not plain `<img src>`:* you'd lose srcset, lazy loading, priority hints, and warnings.

### 4.8 `core/config/api-base-url.token.ts`: an `InjectionToken`
```ts
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => 'http://localhost:3000/api',
});
```
- **What:** the API address is a *dependency*, not a hard-coded string.
- **Why:** in the legacy app I hard-coded `'http://localhost:3000/api/auth/login'` inside `AuthService`. Here, tests can say `{ provide: API_BASE_URL, useValue: '/fake' }`, and deployment can override it per environment. `providedIn: 'root'` + factory gives a default and keeps it tree-shakable.

### 4.9 `core/auth/auth.service.ts`: signals + `inject()`
```ts
private readonly session = signal<Session | null>(this.restore());
readonly user = computed(() => this.session()?.user ?? null);
readonly token = computed(() => this.session()?.token ?? null);
readonly isLoggedIn = computed(() => this.session() !== null);
readonly isAdmin = computed(() => this.user()?.role === 'admin');
```
- `private session` is writable; the rest are read-only `computed`s. **Nobody outside can mutate the session**, they can only call `login()`/`logout()`.
- **Why signals instead of `BehaviorSubject` (the legacy version):** no `subscribe`, no `async` pipe, no manual unsubscribe, `computed` is memoized, and the template just calls `auth.isAdmin()`. Reading is synchronous, which is what auth checks in guards want.
- `isPlatformBrowser(inject(PLATFORM_ID))`: `localStorage` does not exist on the server. Without this check SSR would crash.
- `setSession()` writes the signal **and** `localStorage` in the same tick ("write-through"). **Real bug lesson:** my first version saved in an `effect()`. A Playwright test caught that a hard navigation right after login could happen *before* the effect ran, losing the session. Effects are for side effects nobody is waiting for.
- `try/catch` around storage: private mode can block it; the app should still work in memory.

### 4.10 `core/auth/auth.guard.ts`
- `authGuard: CanActivateFn`: returns `true`, or a `UrlTree` redirect to `/login?returnUrl=...`. *Why return a UrlTree instead of calling `router.navigate`:* the router handles the redirect atomically; no race, and the original navigation is properly cancelled.
- `adminMatchGuard: CanMatchFn`: not logged in → login; logged in but not admin → home; admin → allowed.
- **Guards are UX, not security.** The real security is the API's JWT + roles guards. Say this in the interview.

### 4.11 `core/http/http-interceptors.ts`
**`timingInterceptor`** (first in the array → wraps everything):
- Only touches calls to our API (`req.url.startsWith(baseUrl)`).
- Adds `X-Request-Id`; logs duration in dev mode only (`isDevMode()`).
- `req.clone(...)`: requests are immutable, so you clone to change them.

**`authInterceptor`:**
- Adds `Authorization: Bearer <token>` **only to our API**. *Why:* never leak your token to third-party hosts.
- On a `401` **and** `auth.isLoggedIn()` → logout and redirect to `/login?reason=expired`. *Why the `isLoggedIn` check:* a 401 on `/auth/login` just means a wrong password, which must not trigger "session expired".
- Order: outgoing = timing → auth → network; response = reverse.

### 4.12 `core/cart/cart.logic.ts` (pure functions)
`addToLines`, `setLineQuantity`, `countOf`, `subtotalOf`.
- **Why separate pure functions from the store:** logic with no Angular is trivial to unit-test (6 tests, no TestBed) and the store becomes a thin shell.
- **Money in cents:** `Math.round(l.price * 100) * l.quantity` then `/ 100`. Avoids `0.1 + 0.2 = 0.30000000000000004`.
- **A real bug a test caught:** `clamp(n, 1, 0)` returns `1` when `max < min`, so an out-of-stock product could be added. The fix: reject `stock < 1` first.
- Never mutates input: returns new arrays (`[...lines, x]`, `flatMap`). Signals only notice *new references*.

### 4.13 `core/cart/cart.store.ts`: NgRx SignalStore
```ts
signalStore({ providedIn: 'root' },
  withState<CartState>({ lines: [] }),
  withComputed(({ lines }) => ({ count, subtotal, isEmpty })),
  withMethods((store) => ({ add, setQuantity, remove, clear })),
  withHooks({ onInit(store) { /* restore from localStorage, effect() to persist */ } }),
)
```
| Piece | Meaning |
|---|---|
| `withState` | the single source of truth; becomes one signal per property |
| `withComputed` | derived values, memoized |
| `withMethods` | the **only** way to change state, via `patchState` (immutable) |
| `withHooks.onInit` | lifecycle: load saved cart, then an `effect()` saves on every change |

- **Why a store at all, instead of a service with a signal:** the cart is shared by header badge, list, detail, cart page, checkout. It has several derived values, several methods and persistence. A store gives structure.
- **Why SignalStore, not classic NgRx (Store/actions/reducers/effects/selectors):** classic NgRx is great for huge teams but is heavy ceremony for one feature. SignalStore gives the same discipline with ~30 lines.
- **Why not leave it as a `BehaviorSubject` (legacy):** needs `async` pipe/subscriptions; no `computed`.
- **The decision ladder (say this):** local state → component `signal`; shared simple → service with signals; shared with derived values and methods → **SignalStore**; huge app, many devs, need devtools/time-travel → classic NgRx.
- SSR guard: `isPlatformBrowser` before touching `localStorage`.
- `effect()` here is allowed because hooks run in an injection context.

### 4.14 `core/data/*`: the Repository pattern with DI
- `product.repository.ts`: `abstract class ProductRepository` with `list/get/create/update/remove`. **An abstract class is used as the DI token because TypeScript interfaces vanish at runtime; classes don't.**
- `http-product.repository.ts`: `@Injectable() ... extends ProductRepository`. Builds `HttpParams` and skips empty values.
- `in-memory-product.repository.ts`: same contract, no network. Used for **tests and offline**. Not `@Injectable` because it takes a constructor argument (`Product[]`) that Angular couldn't inject, so it's built by a factory.
- `product-providers.ts`: `provideProductRepository()` (HTTP) and `provideInMemoryProducts()` (test). **One line decides which one the whole app uses.**
- **Why:** consumers (`productResolver`, `AdminProductsPage`) never know where data comes from. The admin page spec runs with **zero HTTP mocks**. Compare with mocking `HttpClient` in every test.
- **Why not use it everywhere?** The catalog list uses `httpResource` directly (4.16). Honest answer: the repository is applied where I wanted a swappable boundary (resolver + admin); using it everywhere would be more consistent but heavier.

### 4.15 `core/live/stock-live.service.ts`: where RxJS is still right
- A websocket is a **stream that never completes and needs cleanup**. That's exactly an Observable: `new Observable(subscriber => { ...; return () => socket.disconnect(); })`.
- `scan(...)` accumulates events into `{ [productId]: stock }`.
- `toSignal(events$, { initialValue: {} })` is the bridge: the rest of the app just reads `stock()` like a normal signal. Teardown runs when the owner is destroyed.
- `if (!this.isBrowser) return;`: no socket on the server.
- **Why not signals only:** signals hold *a current value*; they don't model "events over time with cancel". **Rule: signals for state, RxJS for streams (websockets, debounce, retries, cancel).**

### 4.16 `features/catalog/product-list.page.ts`: the data flow (very likely interview question)
```
typing → searchInput (signal)
       → toObservable → debounceTime(300) → distinctUntilChanged → toSignal  = search
search/category/sort change → page snaps to 1   (linkedSignal)
search + category + sort + page → httpResource request (auto-refetch, cancels the stale one)
```
- `searchInput = signal('')`: what is in the box right now.
- `search = toSignal(toObservable(searchInput).pipe(debounceTime(300), distinctUntilChanged()), { initialValue: '' })`: **RxJS only where time matters** (wait 300 ms after typing). Without debounce you'd call the API on every keystroke.
- `page = linkedSignal({ source: () => ({search, category, sort}), computation: () => 1 })`: a signal that **resets to 1 whenever a filter changes, but is still writable** for Next/Previous. *Why not `effect()` to reset page:* effects that set signals cause extra cycles and are an anti-pattern. `linkedSignal` is the purpose-built tool.
- `products = httpResource<Paginated<Product>>(() => ({ url, params }))`: **when any signal read inside changes, it re-fetches automatically and cancels the previous request** (no race where an old slow response overwrites a newer one). It exposes `value()`, `isLoading()`, `error()`, `reload()`, `hasValue()`.
  - *Why not `HttpClient.get().subscribe()` in `ngOnInit` (legacy):* you manually handle loading flags, error flags, unsubscribing, and cancellation. `httpResource` gives all of it declaratively.
  - Status: the resource APIs (`httpResource`, `rxResource`) were still new/experimental in the Angular 21 line, so say "check the current stability on angular.dev" if asked. Core signals (`signal`, `computed`, `effect`) are stable.
- `viewChild.required<ElementRef>('searchBox')`: signal-based query (replaces `@ViewChild`). Used for the `/` keyboard shortcut.
- `afterNextRender(() => { document.addEventListener(...) })`: runs **only in the browser, once, after first render**. *Why:* `document` does not exist on the server.
- Template: `@if (products.error(); as err) {...} @else if (products.value(); as result) {...} @else {...}`: three states (error / data / loading). `@for (p of result.data; track p.id; let first = $first)`: `track p.id` lets Angular reuse DOM rows; `$first` feeds the `priority` flag.
- `[class.opacity-60]="products.isLoading()"`: dims the old data while the next page loads, instead of flashing empty.
- Smart component: it knows HTTP, cart and live stock, and passes plain data to `ProductCard`.

### 4.17 `shared/ui/product-card.ts`: presentational component
- `product = input.required<Product>()`, `liveStock = input<number|undefined>()`, `priority = input(false)`, `addToCart = output<Product>()`.
- `stock = computed(() => this.liveStock() ?? this.product().stock)`: live websocket stock wins, else the stored value.
- `stockState = computed(...)` → `'out' | 'low' | 'ok'` and `@switch` in the template.
- `OnPush`: re-checked only when an input signal changes or an event fires inside.
- **Why signal inputs instead of `@Input()`:** type-safe, `required` is enforced at compile time, usable in `computed`, no `ngOnChanges`.
- **Why `output()` instead of `@Output() EventEmitter`:** simpler, no RxJS dependency.
- It knows nothing about the cart, router state or HTTP, so it is trivial to test (3 tests).

### 4.18 `shared/ui/quantity-stepper.ts`: `model()`
`value = model.required<number>()` is a writable signal input that **also emits `valueChange`**. The parent can use `[(value)]="qty"` (two-way, used on the detail page) or `[value]` + `(valueChange)` (one-way down, event up: used on the cart page, because the source of truth is the store). *Why `model`:* replaces the `@Input() value` + `@Output() valueChange` pair.

### 4.19 `features/catalog/product.resolver.ts`: functional resolver
- The router waits for it **before** activating the route, so the page renders with data already there (no flicker; SSR gets it too).
- Validates the id (`Number.isInteger(id) && id >= 1`), else redirect.
- `RedirectCommand(router.parseUrl('/not-found'), { skipLocationChange: true })`: redirect from a resolver without throwing (Angular 18+). `skipLocationChange` keeps the original URL in the address bar.
- `catchError(() => of(notFound()))`: a 404 from the API also goes to not-found.
- Result flows into `product = input.required<Product>()` on the page thanks to `withComponentInputBinding()`.
- **Why resolver instead of fetching in the component:** the component becomes "a pure function of its input", simple to render on the server and to test.

### 4.20 `features/catalog/product-detail.page.ts`: `@defer`, SEO, effect
- **Title/meta SEO:** `effect(() => { title.setTitle(...); meta.updateTag(...) })`. Re-runs when `product` changes (navigating `/products/1` → `/products/2` *reuses* the component). Runs on the server too, so crawlers see it. Verified: `curl /products/3` contains `<title>4K Monitor · ShopLab</title>`.
- **Two different `@defer` blocks (this is a favorite question):**

| Block | Trigger | What happens | Why |
|---|---|---|---|
| Related products | `@defer (hydrate on viewport)` | **Server renders it**, browser keeps it as inert HTML until it scrolls into view, then downloads JS and wakes it up | cheap and SEO-useful, so render on server but delay the JavaScript (**incremental hydration**) |
| Reviews | `@defer (on viewport; prefetch on idle)` | **Server renders only the placeholder.** Browser fetches chunk (prefetched when idle) and the data when visible | reviews are slow (1.5 s) and below the fold; rendering on the server would hold the whole page |

- `@placeholder (minimum 200ms)`, `@loading (after 100ms; minimum 500ms)`, `@error`: avoid flicker (no spinner for fast loads; once shown, stay long enough to not blink) and handle failures.
- `reviews.ts` and `related-products.ts` are separate components **because `@defer` can only defer a component/dependency**, not arbitrary markup. They became their own chunks (1.48 kB, 1.46 kB).

### 4.21 `features/auth/login.page.ts`: signal forms (experimental)
```ts
private readonly model = signal<LoginModel>({ email: '', password: '' });
protected readonly loginForm = form(this.model, (path) => {
  required(path.email); email(path.email);
  required(path.password); minLength(path.password, 8);
});
```
- The model is a **plain signal**; `form()` wraps it in field-state signals (`value()`, `errors()`, `touched()`, `invalid()`). `[formField]` binds an input. No `FormGroup`, no `valueChanges`, no subscribe.
- `submit(this.loginForm, async () => {...})` marks all fields touched and runs the action only if valid.
- `returnUrl` and `reason` are `input()`s bound from the query string by `withComponentInputBinding()`.
- 401 → "Wrong email or password"; otherwise "Is the API running?".
- **Honest note:** `@angular/forms/signals` is **experimental in v21**, so the API may change. I used it on the *small* login form to learn it, and kept the *complex* checkout form on **typed reactive forms**, which are stable and have richer features (nested groups, custom validators). This is a mature decision: new API where it's cheap to be wrong, stable API where it's expensive.

### 4.22 `features/checkout/checkout.page.ts`: typed reactive forms
- `NonNullableFormBuilder`: every control is `string`, not `string | null`, so `form.getRawValue()` is fully typed and matches `CheckoutPayload`.
- Nested groups: `shippingAddress` and `payment`.
- Custom validator `notExpired`: parses `MM/YY`, returns `{ expired: true }` or `null`. Format errors are left to the `pattern` validator. **Exported** so it can be unit-tested alone.
- `showError(path)`: show errors only after `touched || dirty`, so the form isn't red on first load.
- `submit()`: if invalid → `markAllAsTouched()` to reveal all errors at once, and don't call the API.
- `delete payload.shippingAddress.line2` when empty: API rejects an empty optional.
- `describe(err)` maps API errors: 400 → validation messages joined; **402 → "Payment declined"**; **409 → not enough stock**.
- Mirrors the API's validation for fast feedback. **The server is still the authority.**
- Signals for UI state: `submitting`, `serverError`, `confirmation`. After success `cart.clear()`.

### 4.23 `features/checkout/order.service.ts`: sequencing with RxJS
The API has its own server-side cart, but my cart lives in the browser. So placing an order is a sequence:
```
DELETE /cart  →  POST /cart/items (each line, in order)  →  POST /orders
```
- `switchMap` waits for the previous step; `concat(...)` keeps adds **sequential** (not parallel); `toArray()` collects them.
- **Why RxJS here:** an ordered chain of async steps is its natural fit.
- **Honest design note:** that this adapter is needed at all is a *design smell*. In a real product the order endpoint would accept the lines directly. I adapted to the API I had.

### 4.24 `features/admin/*`: Material, `rxResource`, hierarchical DI
- `admin.routes.ts`: **`providers: [{ provide: PRICE_FORMAT, useValue: { currency:'USD', display:'code' } }]` on the route.** This creates an environment injector for the admin subtree only. The same `priceFormat` pipe shows `$12.00` in the catalog and `USD 12.00` in admin. **That's hierarchical DI in one line.**
- `price-format.pipe.ts`: `PRICE_FORMAT` token with a `providedIn: 'root'` default factory; the pipe does `inject(PRICE_FORMAT)`. It's a **pure pipe**: re-runs only when the input changes, cheap in lists. Uses `Intl.NumberFormat` (legacy used `'$' + value.toFixed(2)`, which can't handle other currencies or locale rules).
- `admin-products.page.ts` (smart): owns data and side effects. `rxResource({ params: () => this.version(), stream: () => this.repository.list(...) })`: bumping the `version` signal re-runs it. *Why `rxResource` here instead of `httpResource`:* the data comes through `ProductRepository` which returns an Observable, so `rxResource` adapts any Observable source.
- `openForm`: `dialog.open(...).afterClosed().pipe(filter(draft => !!draft), switchMap(draft => product ? update : create)).subscribe(...)`. `filter` ignores cancel; `switchMap` chains the save after the dialog closes.
- `confirmRemove`: opens `ConfirmDialog`, deletes only if the result is truthy.
- `product-table.ts` (presentational): `input products`, `output edit`, `output remove`; no HTTP and no dialogs.
- `product-form.dialog.ts`: reactive form in a Material dialog; `MAT_DIALOG_DATA` gets the product and categories; `MatDialogRef.close(draft)`.
- **Why Material/CDK for admin only:** admin screens need tables, dialogs, form fields: mature accessible components I shouldn't hand-build. The customer storefront uses Tailwind for a custom look. **Material alone is ~277 kB, so it lives in a lazy route behind `canMatch`; no normal visitor downloads it.**
- **Why Tailwind in the storefront:** small CSS output, fast to write, no component bundle cost.

### 4.25 `shared/ui/confirm-dialog.ts`
Generic Material dialog; data via `MAT_DIALOG_DATA`; `[mat-dialog-close]="true"` on confirm. Reused for any "are you sure?". Tested with **component harnesses** (4.28).

### 4.26 `app.ts`: root component
Header with a live cart badge `{{ cart.count() }}` (a `computed`), `@if (auth.isAdmin())` shows the Admin link, `@if (auth.user(); as user)` shows name + sign out. `OnPush`. `logout()` clears the session and navigates home.

### 4.27 Change detection: OnPush and zoneless (a core topic)
- **Default change detection** (with zone.js): after *any* async event (click, timer, HTTP), Angular checks the *whole* component tree. Simple, but wasteful.
- **OnPush:** a component is checked only when an input changes or an event fires in it.
- **Zoneless (what the POC does):** no zone.js at all. Angular re-renders only when told to: a **signal changes**, an event listener fires, `markForCheck()`, or the `async` pipe emits. `setTimeout`/promises no longer trigger it by themselves.
- **Why:** smaller bundle (no zone.js), faster, clearer stack traces, and no monkey-patching of browser APIs.
- **Pitfalls I hit:** a pending HTTP request keeps a zoneless *test* "unstable": flush it before `await fixture.whenStable()`.
- All components are `OnPush`, **enforced by ESLint** (`prefer-on-push-component-change-detection`). Proof: `typeof Zone === 'undefined'` in the browser console.
- *Why signals make zoneless work:* Angular knows exactly which template reads which signal, so it knows what to refresh.

### 4.28 Testing: what, why, how many
| Layer | Tool | Count/what |
|---|---|---|
| Unit | Vitest + jsdom | cart logic (6), CartStore (3), guards (3), interceptors (3), resolver (3), pipe (2) |
| Component | Angular Testing Library + TestBed | ProductCard (3), CheckoutPage (2 + validator), AdminProductsPage (1) |
| Harness | CDK component harnesses | ConfirmDialog (2) |
| E2E | Playwright (system Edge) | 7 tests against the **real** API: browse/search/add, resolver + not-found, deferred reviews, guard redirect, customer cannot open /admin, full purchase, admin create + delete |

**29 unit/component tests in 10 files; 7 E2E.** Coverage: 68.7 % statements, 63.7 % branches (weak spots: `AuthService`, product form dialog, `OrderService`; **say it honestly**).

- **Why Vitest instead of Karma/Jasmine:** Karma is deprecated, needs a real browser, slow. Vitest is the new default for Angular.
- **Why Testing Library:** tests find things the way a user does (`getByRole('button', {name: 'Add to cart'})`), so tests survive refactors that change internals.
- **Why harnesses for Material:** they hide Material's internal DOM; the test says "click the Confirm button", not ".mat-mdc-button-base".
- **Why E2E on the real API:** proves the pieces really work together (the session bug in 4.9 was found only this way).
- **Why the in-memory repository helps testing:** the resolver test and admin test have **no HTTP mocking**.

### 4.29 Lint as architecture
`eslint.config.mjs`: `angular-eslint` rules (OnPush required, `prefer-inject`, selector prefix `app`, template accessibility) **plus** the `no-restricted-imports` boundary rules from 2.4. Regexes match **relative** imports only so `@angular/core/testing` is never caught by accident.

---

## Part 5: The master "why this instead of that" table

| Old way | Modern way (what I used) | Why (one line) |
|---|---|---|
| NgModules | **Standalone components** (`imports: [...]`) | Less boilerplate, each component lists what it uses, better tree-shaking and lazy-loading. |
| `*ngIf`, `*ngFor`, `ngSwitch` | **`@if`, `@for`, `@switch`** | Built into the compiler (no directive import), faster, `@for` **requires** `track`, supports `@empty`, easier to read. |
| `trackBy` function | `track p.id` in `@for` | Inline and mandatory; prevents the "forgot trackBy" performance bug. |
| Constructor injection | **`inject()`** | Works in functions (guards, interceptors), no constructor boilerplate, fewer problems with inheritance and class fields. |
| Class guard `implements CanActivate` | **`CanActivateFn`** | A function, not a class: tiny and testable. |
| Class resolver | **`ResolveFn`** | same |
| `HTTP_INTERCEPTORS` class | **`withInterceptors([fn])`** | Order visible, no DI token magic. |
| `HttpClientModule` | **`provideHttpClient(...)`** | Providers replace modules everywhere. |
| `@Input()` / `@Output()` / `@ViewChild` | **`input()` / `output()` / `model()` / `viewChild()`** | Signals: type-safe, required inputs checked at compile time, work in `computed`. |
| `BehaviorSubject` state + `async` pipe | **`signal`/`computed`** | Synchronous reads, no subscriptions, memoized derived state. |
| `ngOnInit` + `subscribe` for data | **`httpResource` / `rxResource`** | Loading, error, cancel, refetch all built in. |
| Manual `unsubscribe`/`takeUntil` | automatic via resources/`toSignal` | They clean up when the owner is destroyed. |
| `valueChanges.subscribe` to reset things | **`linkedSignal`** | A derived, still-writable signal; no effect needed. |
| `effect()` to sync state | **`computed` / `linkedSignal`** | `effect` is for side effects (storage, title); not for deriving state. |
| Classic NgRx Store (actions/reducers/effects) | **SignalStore** (for this size) | Same discipline, a fraction of the code. |
| Zone.js change detection | **Zoneless + OnPush** | Smaller, faster, explicit. |
| `ngModel`/untyped forms | **Typed reactive forms** (+ signal forms trial) | Compile-time types; `getRawValue()` is typed. |
| Eager routes | **`loadComponent` / `loadChildren`** | Smaller initial download. |
| `PreloadAllModules` | **Custom `SelectivePreloading`** | Don't preload the 277 kB admin. |
| `canActivate` for `/admin` | **`canMatch`** | Runs before the chunk downloads. |
| CSR only | **SSR + hydration + prerender** | SEO and faster first paint. Per-route modes, not all-or-nothing. |
| Full hydration | **Incremental hydration (`@defer (hydrate on …)`)** | Ship less JS up front. |
| `<img src>` | **`NgOptimizedImage`** | srcset, lazy, priority, CLS protection. |
| webpack builder | **esbuild `application` builder** | 423 → 291 kB on legacy; builds ~5× faster. |
| Karma + Jasmine | **Vitest** | Karma is deprecated; Vitest is fast. |
| Fragile DOM-class tests | **Testing Library + harnesses** | User-level, refactor-proof. |
| Hard-coded URL strings | **`InjectionToken`** | Overridable per environment/test. |
| Service talking `HttpClient` directly | **Repository abstraction** | Swap HTTP/in-memory without touching consumers. |
| "Please don't import across features" in a wiki | **ESLint boundary rules** | Enforced, not hoped for. |
| Micro-frontends | **Single app + lazy routes** (ADR 0001) | MFEs solve an *organizational* problem (many teams), cost runtime complexity. I have one team. |
| Hand-written Material-less UI for admin | **Angular Material + CDK** | Accessible, tested table/dialog/forms. |
| "Fast, I think" | **Budgets that fail the build** | Performance regressions can't merge silently. |

---

## Part 6: Metrics you can quote (measured)

| Measure | Value |
|---|---|
| Initial bundle (production) | **397.12 kB raw / 112.71 kB transfer** |
| Admin chunk kept out of initial | 277.23 kB raw / 50.94 kB transfer |
| `product-list-page` chunk | 50.09 kB; `login-page` 36.01 kB; checkout 6.31 kB; detail 3.96 kB; cart 2.41 kB |
| `@defer` chunks | reviews 1.48 kB; related 1.46 kB |
| SSR proof | `curl localhost:4200/ | grep -c "<app-product-card"` → **12** (client-only: 0) |
| Per-product SEO | `curl /products/3` contains `<title>4K Monitor · ShopLab</title>` |
| Prerender | "Prerendered 2 static routes" (`/about`, `/not-found`) |
| Zoneless proof | console `typeof Zone` → `"undefined"` |
| Hydration | no errors in console |
| Budget test | set to 300 kB → build failed (exit 1); restored to 600 kB |
| Legacy app after upgrade | 275.79 kB raw / 78.77 kB transfer; build 37 s cold, 3–6 s warm vs 16–27 s webpack |
| Tests | 29 unit/component + 7 E2E; coverage ~68.7 % statements |

**Lighthouse before/after is NOT filled in** (it's marked as yours to do in `docs/metrics/baseline.md`). Don't claim a Lighthouse score. If asked, say you measured bundle and SSR evidence and have a protocol for Lighthouse.

---

## Part 7: The backend, in 2 minutes (so you can answer "what does the server do?")
- **NestJS 11** + TypeORM, SQLite by default (`better-sqlite3`), Postgres optional via env.
- **Auth:** `POST /auth/login` returns `accessToken` (+ refresh token that rotates). **Global guards:** `ThrottlerGuard` (rate limit 600/min) → `JwtAuthGuard` → `RolesGuard`. Everything is private by default; `@Public()` opens a route; `@Roles(Role.Admin)` restricts.
- **Validation:** global `ValidationPipe({ whitelist: true, transform: true })`: unknown fields are stripped, types converted. Errors are `{ statusCode, message[], error }`.
- **Orders:** checkout runs in a **database transaction**: check stock for every line, decrement stock, create order, clear cart. If any step fails, nothing is saved. Card ending `0002` → **402**. Only last 4 digits are stored.
- **Realtime:** socket.io gateway `/live` emits `stock.updated` when an order changes stock.
- **Practice toggles:** `CHAOS_ENABLED` (random slow/failed responses), `REVIEWS_DELAY_MS` (1.5 s), `STOCK_TICKER`.

---

## Part 8: Likely interview questions with short answers

**1. Walk me through your POC.** → Use Part 0, then offer to dive into migration or architecture.

**2. How did you upgrade from 16 to 21?** → One major at a time with `npx @angular/cli@N update`, build + commit between each, read the migrations list, then run schematics in order, then hand-finish guards/resolvers/interceptors. (Part 3.)

**3. Why not jump straight to 21?** → Migration scripts exist only per single step; skipping them leaves breakage with no clear cause.

**4. What did the tools NOT do?** → Class guards/resolvers/interceptors to functional, routing modules removal, `track` keys, BehaviorSubject → signals. (3.5)

**5. What breaks most in real migrations?** → Third-party libraries with peer-dependency ranges (Material, NgRx), custom webpack config, `any`-typed templates when strict templates is on, and Node version requirements. (My legacy app was too small to hit most; say so.)

**6. Why standalone?** → Less boilerplate and indirection; each component declares what it uses; better lazy loading/tree-shaking. Default since v19.

**7. `*ngIf` vs `@if`?** → Built into the template compiler, no imports, better performance, `@for` forces `track`, adds `@empty`.

**8. `inject()` vs constructor?** → Works in functions (guards, interceptors, resolvers, factories), no constructor boilerplate, easier inheritance. ESLint rule `prefer-inject` enforces it.

**9. Signals vs RxJS: when each?** → Signals for state (a current value, synchronous). RxJS for streams over time: websockets, debounce, retries, cancellation. Bridge with `toSignal`/`toObservable`. In my app: cart/auth = signals; search debounce + websocket = RxJS.

**10. `computed` vs `effect` vs `linkedSignal`?** → `computed` derives read-only values (memoized). `effect` runs side effects (storage, title); not for deriving state. `linkedSignal` is a derived value you can also write (page reset to 1 on filter change).

**11. What is `httpResource`?** → A signal-based async data loader: a function of signals returns the request; it refetches when they change, cancels stale requests, and exposes `value/isLoading/error/reload`. New in the v21 line; confirm current stability.

**12. Service-with-signals vs SignalStore vs NgRx?** → Ladder in 4.13. I used a SignalStore for the cart because it's shared, has derived values, methods and persistence, but isn't big enough for classic NgRx.

**13. What does zoneless change?** → No zone.js patching; Angular re-renders only when signals change, events fire, `markForCheck`, or `async` pipe. Smaller bundle, faster, explicit. Gotchas: don't rely on `setTimeout` to refresh the UI; tests need `whenStable()` after flushing HTTP.

**14. Default vs OnPush?** → Default checks everything after any async event. OnPush checks only on input change or events inside. With signals, OnPush becomes natural.

**15. SSR vs prerender vs client?** → SSR = HTML per request (SEO/fresh). Prerender = HTML at build (static, fastest). Client = SPA. I chose per route (4.5).

**16. What is hydration? Incremental?** → Hydration reuses server HTML instead of re-creating it. Incremental hydration (with `@defer (hydrate on …)`) keeps blocks as inert HTML and loads their JS only when triggered.

**17. What did SSR force you to change in code?** → Guard every browser-only API: `isPlatformBrowser` before `localStorage`, `afterNextRender` for `document` listeners, skip websocket on server, `allowedHosts` set.

**18. Explain `@defer` triggers.** → `on viewport`, `on idle`, `on interaction`, `on timer`, `when expr`; `prefetch on …` downloads early; `hydrate on …` controls hydration. Sub-blocks: `@placeholder`, `@loading`, `@error`. (4.20)

**19. `canActivate` vs `canMatch`?** → `canMatch` runs before the lazy chunk is fetched; so non-admins never download admin code.

**20. Are guards secure?** → No: client guards are UX. Real security is server-side (JWT + roles guard in NestJS).

**21. Where do you store the token? Risks?** → `localStorage` in this POC: simple but readable by any XSS. Production alternative: httpOnly, Secure, SameSite cookies, short-lived access tokens + refresh rotation (the API already rotates refresh tokens). Know this tradeoff.

**22. How do interceptors work here?** → Functional, ordered array. Timing first (wraps everything), auth second. Adds token only to our API origin; handles 401 only if a session existed.

**23. How did you avoid race conditions in search?** → Debounce 300 ms + `distinctUntilChanged`, and `httpResource` cancels the previous request when params change.

**24. How did you reduce bundle size/load time?** → Lazy routes, `canMatch` to keep admin out, selective preloading, `@defer` for reviews/related, esbuild builder, `NgOptimizedImage`, budgets that fail the build. Initial 397 kB; admin 277 kB never loaded by shoppers.

**25. LCP/CLS/INP: what did you do?** → LCP: `priority` on first image, `preconnect`, SSR. CLS: `width`/`height` on images, placeholder sizes in `@defer`. INP: OnPush/zoneless reduce work per interaction.

**26. Why not micro-frontends?** → ADR 0001: MFEs solve organizational scaling (multiple teams, independent deploys). I have one team and one deployable; lazy routes already give the performance benefit; MFEs add runtime version alignment and harder debugging. Revisit if separate release cadences appear.

**27. How do you enforce architecture?** → ESLint `no-restricted-imports` rules per layer/feature (fails the build). With Nx, `@nx/enforce-module-boundaries` with tags. (2.4)

**28. What is an `InjectionToken` and why?** → A DI key for non-class values (config). `API_BASE_URL`, `PRICE_FORMAT`. Override per test/route/environment.

**29. Explain hierarchical DI with your example.** → `PRICE_FORMAT` default in root; admin route `providers` overrides for that subtree → same pipe prints `$12.00` vs `USD 12.00`.

**30. Why an abstract class as a DI token?** → Interfaces don't exist at runtime; abstract class does, and also documents the contract.

**31. How do you test?** → Pyramid: many fast unit tests (pure logic, guards, interceptors), component tests with Testing Library, harnesses for Material, a few E2E with Playwright on the real API. In-memory repository removes HTTP mocking.

**32. A bug your tests caught?** → (a) Out-of-stock item could be added: `clamp` returns `min` when `max < min`. (b) Playwright showed the session was lost on immediate navigation after login because persistence lived in an `effect()`; fixed with write-through.

**33. How did you use AI?** → AI/schematics for mechanical changes; I reviewed every diff with a checklist. The tool can't know your `track` key or rewrite class guards safely. (Add one concrete example of your own: where AI was right/wrong.)

**34. What would you do differently / next?** → Fill Lighthouse before/after; raise coverage on `AuthService`, form dialog, `OrderService`; move token to httpOnly cookie; make the order endpoint accept lines directly; adopt signal forms more widely once stable; consider Nx if it grows to multiple apps/teams.

**35. How would you migrate a REAL big app?** → Same loop but incremental: upgrade majors first (stay shippable), then adopt standalone per feature/route lazily, `@if/@for` via schematic, add `OnPush`/signals to new and touched code only, add tests *before* big refactors, track with metrics. Don't rewrite.

---

## Part 9: Honest weak spots (know these before they ask)
1. Signal forms are experimental in v21 (the code comment says so); the resource APIs were also new, so verify their current stability before the interview.
2. Legacy migration was on a tiny app, verified by build/typecheck rather than a browser run.
3. Lighthouse numbers not captured yet.
4. Coverage ~69 %; `AuthService`, product form dialog, `OrderService` are weakly tested.
5. Token in `localStorage` is an XSS risk.
6. `OrderService` adapts to the API's server-side cart (design smell).
7. The repository pattern is applied to products only (resolver + admin), while list/reviews use `httpResource` directly.
8. Hard-coded `http://localhost:3000` default in the token and `index.html`; a real deploy overrides it per environment.

---

## Part 10: One-page cheat sheet (read 5 minutes before the interview)

**Upgrade:** one major at a time → `npx @angular/cli@N update @angular/core@N @angular/cli@N` → build → commit. Then: app builder → standalone (convert, prune, bootstrap) → control flow → inject → lazy routes → cleanup. By hand: functional guard/resolver/interceptor, remove routing modules, `track` keys.

**Architecture:** `shared ← core ← features`, enforced by ESLint. Features never import each other.

**State:** component → `signal`; shared simple → service + signals; shared complex → SignalStore (cart); huge → NgRx.

**Data:** `httpResource` (declarative GET), `rxResource` (Observable source), repository abstraction for swappable data, RxJS for debounce/websocket/sequencing.

**Perf:** lazy + `canMatch` + selective preloading, `@defer`, `NgOptimizedImage` (priority on first), esbuild, budgets, SSR/prerender/client per route, incremental hydration, zoneless + OnPush.

**Quality:** Vitest + Testing Library + harnesses (29), Playwright (7), lint rules, budgets.

**Numbers:** 397 kB initial · 277 kB admin kept out · 12 SSR cards · 2 prerendered routes · 29 + 7 tests · 423→291 kB legacy builder win.

**Closing line:** "I treat modernization as a series of small, verified steps with measurements, and I let tools enforce the rules (budgets, lint boundaries, tests) so improvements don't regress."
