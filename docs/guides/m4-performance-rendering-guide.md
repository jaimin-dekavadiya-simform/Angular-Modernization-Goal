# Milestone 4 Guide: Performance & Rendering

> A self-contained learning guide for **Milestone 4** of the ShopLab roadmap. It assumes you know basic JavaScript plus what your M0 to M3 notes cover (components, templates, DI, routing, `HttpClient`, signals, `httpResource`). Read once top to bottom, then revise with sections 10 (cheat sheet) and 11 (self-check).

**Written for:** Angular **21.2** (the version in `shoplab-poc`: `@angular/core` 21.2.26, `@angular/ssr` 21.2.x, builder `@angular/build:application`). Angular **22** is the current major as of December 2026; where v22 changes the story, the text says so.
**Companion files:** [ROADMAP.md → Milestone 4](../ROADMAP.md) · [m4-performance.md](../learnings/m4-performance.md) (workbook) · [baseline.md](../metrics/baseline.md) (metrics) · [m3 guide](./m3-signals-reactive-state-guide.md) · code in [`shoplab-poc/`](../../shoplab-poc) and [`legacy-shop/`](../../legacy-shop).

> **Version honesty box.** Facts were checked against the type definitions installed in your repo (`shoplab-poc/node_modules/@angular/*/types/*.d.ts`, v21.2.26) plus one web search about v22.
> 1. In **v21.2** `ChangeDetectionStrategy` has `OnPush`, `Eager` and `Default`. `Default` is **deprecated** ("Use `Eager` instead"); both mean the old behaviour. A component with *no* setting is still checked eagerly.
> 2. Third-party coverage of **Angular 22** (June 2026) says components with no setting become **OnPush by default** and `ng update` adds `Eager` where the old behaviour is needed. I could not open the official notes, so treat this as *likely but unconfirmed*. Check the v22 update guide when you upgrade.
> 3. **Zoneless** is the default for *new* v21 apps. `shoplab-poc` has no `zone.js`. `legacy-shop` still lists `zone.js` and calls `provideZoneChangeDetection()`, so it is a *zone* app.
> 4. `@defer` hydrate triggers and `withIncrementalHydration()` exist in your installed v21.2 (`core.d.ts`, `platform-browser.d.ts`). Maturity labels were not re-checked; see angular.dev.
> 5. Lighthouse and Chrome DevTools menus change between versions; names below may move.

---

## 1. What you will be able to do after this

1. **Explain** how Angular decides what to re-render (Default vs `OnPush` vs signals) and switch a component to `OnPush` safely.
2. **Run an app zoneless** (no `zone.js`), find what breaks, fix it with signals or `markForCheck()`.
3. **Split code** with lazy routes and `@defer`, pick a preloading strategy and the right `@defer` trigger.
4. **Turn on SSR, hydration, incremental hydration and prerendering**, choose a render mode per route, write server-safe code.
5. **Optimise images** with `NgOptimizedImage` (custom loader, `priority`).
6. **Fail the build on a regression** with bundle budgets; read `ng build` output.
7. **Measure** with Lighthouse and Angular DevTools; read LCP / INP / CLS / TBT; record before/after tables.
8. **Deliver the ShopLab "Optimized Catalog"**: baseline first, then each technique with its own measured row.

---

## 2. Prerequisites and basics refresher

Short bullets so nothing feels like magic.

| Concept | What you need to know |
| --- | --- |
| Rendering pipeline | Browser downloads HTML → builds the DOM → downloads CSS/JS → layout + paint → JS may change the DOM and repeat. |
| Main thread | One worker runs your JS, handles clicks and does layout. JS running 400 ms = page frozen 400 ms. This is "the page feels slow". |
| Bytes cost twice | Download (network) then parse+run (CPU). 100 kB of JS costs more than 100 kB of image. |
| CSR app | Server sends an almost empty `<app-root></app-root>` + a script tag. User sees a blank page until JS downloads, Angular starts, router matches and data arrives. Crawlers that do not run JS see nothing. SSR (4.8) fixes this. |
| Bundler / chunks | esbuild (via `@angular/build:application`) produces output files called **chunks**. **Initial bundle** = needed for the first screen (everyone downloads it). **Lazy chunk** = loaded on demand. |
| Dynamic `import()` | `const mod = await import('./chart')` returns a Promise and puts `chart` into its own chunk, fetched when that line runs. **Lazy routes, `@defer` and preloading are all this one trick** in Angular syntax. |
| Tree-shaking | Bundler drops code nobody imports (works because `import { a } from './x'` is statically analysable). |
| Raw vs transfer size | `ng build` prints **raw** (minified, on disk) and **transfer (estimated)** (gzip/Brotli, what travels). Budgets compare *raw* (4.7). |
| Node for SSR | For SSR your app runs inside **Node** (fake DOM from `@angular/platform-server`), becomes an HTML string, and **Express** sends it. Node has no `window`, real `document`, `localStorage` or `IntersectionObserver`; code touching those crashes on the server (4.8). |
| "Who tells the framework?" | After async code (`setTimeout`, `fetch`, clicks) Angular must know "did data change?". Old answer: **zone.js** patches async APIs. New answer: **signals** say so themselves. 4.2 and 4.3 are about this. |

**What M4 builds on from earlier milestones**

| You already know | From | Why M4 needs it |
| --- | --- | --- |
| Standalone components, `imports: []`, `inject()` | M2 | `@defer` and lazy loading work per standalone component. |
| `canMatch` blocks a lazy chunk fetch | M2 | Lazy admin route (4.4). |
| `signal`, `computed`, `effect`, `input()` | M3 | Signals tell Angular *exactly* what changed: basis of `OnPush` and zoneless. |
| `httpResource` | M3 | Used in deferred components; takes part in SSR stability and HTTP transfer cache (4.8). |
| `toSignal(Observable)` | M3 | Safe bridge from RxJS to a zoneless template. |

---

## 3. Big picture

### 3.1 The problem

| Symptom | Real cause | Family of fixes |
| --- | --- | --- |
| Blank screen for a long time | Too much JS to download and run first | **Ship less JS** (lazy routes, `@defer`, budgets, tree-shaking) and **show pixels sooner** (SSR, prerender, image priority) |
| Page shows, but clicks lag | Main thread re-checking too many components | **Run less JS** (`OnPush`, signals, zoneless, `@defer`) |
| Things jump around while loading | Content arrives without reserved space | **Reserve space** (image `width`/`height`, placeholders) |

**One line:** *ship less JavaScript, run less of it, show pixels sooner, then prove it with numbers.*

**Life without M4:** one big initial bundle (about 670 kB raw: today's 397 kB plus the lazy admin chunk, an estimate) including the admin area with Angular Material (~277 kB) that 99% of shoppers never open; every click re-checks all ~300 bindings; product page waits 1.5 s on the slow reviews API; full-size 800 px images for 400 px cards; Google sees an empty `<app-root>`; nothing fails the build on a regression.

### 3.2 The map

```text
 request ──► HTML arrives ──► first paint ──► main content (LCP) ──► interactive ──► later clicks
   │   SSR / prerender:         │   NgOptimizedImage:       hydration + zoneless:     OnPush + signals:
   │   real HTML, not blank     │   priority image,         reuse server DOM,         re-check only
   │                            │   reserved size (CLS)     no zone.js                what changed
   └─ lazy routes, @defer, budgets: less initial JS = everything above starts earlier
   Measure: Lighthouse (lab) → LCP, CLS, TBT      Angular DevTools Profiler → CD cost
```

> **Remember:** nothing here is "turn it on and trust it". Each technique can *hurt* if misused (`priority` on every image, `PreloadAllModules` on a huge app, SSR on pages needing `localStorage`). Rule of the milestone: **measure, don't guess**.

---

## 4. The roadmap topics

The order is a learning order, not the roadmap order. We start with **measuring** because the roadmap says "baseline first".

| § | Topic | Roadmap item |
| --- | --- | --- |
| 4.1 | Measuring: Core Web Vitals, Lighthouse, Angular DevTools, baseline | Profiling; baseline first |
| 4.2 | Change detection: Default vs `OnPush`, and signals | Theory 1; `OnPush` on presentational components |
| 4.3 | Zoneless change detection | Theory 2; enable zoneless |
| 4.4 | Lazy routes and preloading strategies | Theory 4; lazy admin/checkout/cart |
| 4.5 | `@defer` | Theory 3; `@defer (on viewport)` for reviews |
| 4.6 | `NgOptimizedImage` | Theory 6; replace `<img>` |
| 4.7 | Bundle budgets and tree-shaking | Theory 6; budgets in `angular.json` |
| 4.8 | SSR, hydration, incremental hydration, prerendering | Theory 5; SSR chain |

---

### 4.1 Measuring: Core Web Vitals, Lighthouse, DevTools and the baseline

#### What it is

**Core Web Vitals (CWV)** are numbers Google defines to describe how a page *feels*. **Lighthouse** (built into Chrome) loads your page in a controlled setting and scores it. **Angular DevTools** is an extension showing what Angular does inside the page. Like a mechanic: write down numbers *before* touching anything, then again after.

#### Why you need it

"Is the new catalog faster?" without a before/after table is an opinion. Many "optimisations" change nothing (or hurt). Example: `@defer` on reviews may not move LCP (below the fold) but may improve **TBT**. Only measuring tells you.

#### The metrics

| Metric | Measures | Good | Poor | Usual Angular culprit |
| --- | --- | --- | --- | --- |
| **LCP** Largest Contentful Paint | Time until biggest visible element paints | ≤ 2.5 s | > 4 s | late hero image; client-only rendering; huge initial JS |
| **INP** Interaction to Next Paint | Delay from click/tap/key to next frame | ≤ 200 ms | > 500 ms | long change detection ticks, heavy handlers |
| **CLS** Cumulative Layout Shift | How much content jumps (unitless) | ≤ 0.1 | > 0.25 | images without width/height, late content with no reserved space |
| **TBT** Total Blocking Time | Lab-only: main thread blocked > 50 ms between first paint and interactive | ≤ 200 ms | > 600 ms | big bundles, hydration work |
| **FCP** First Contentful Paint | First text/image painted | ≤ 1.8 s | > 3 s | blank-page CSR |

> **Remember:** **INP needs a real interaction**, so Lighthouse (lab, no clicks) cannot measure it. It reports **TBT** as a *lab proxy*. For real INP use field data or the DevTools Performance panel while you click.

| | Lab (Lighthouse) | Field (real users) |
| --- | --- | --- |
| Source | One simulated load on your machine | Chrome UX Report / your own RUM script |
| Good for | Before/after, debugging | Truth about real devices |
| Weak at | Varies ±5 points per run; no interactions | Cannot reproduce one run |

This milestone uses lab data, with discipline to keep it comparable.

#### Basic example: your first Lighthouse run

```powershell
# terminal 1: the API (once: npm install; copy .env.example .env)
cd shoplab-api; npm run seed; npm run start:dev
```

```powershell
# terminal 2: production build + SSR server on port 4200 (API CORS allows 4200)
cd shoplab-poc
npm run build
$env:PORT = 4200; npm run serve:ssr
```

1. Open `http://localhost:4200` in **incognito** (extensions add noise).
2. DevTools (F12) → **Lighthouse** → **Navigation**, **Mobile**, **Performance** → Analyze.
3. Do it **three times**, take the **median** per metric.

Why: production build = minified, no dev checks; incognito = no extensions/cache; mobile = 4x CPU slowdown + throttled network (exposes slow JS); median damps noise.

#### How it works internally

Lighthouse launches Chrome, loads the page fast, then *computes* what it would have been on a slow connection ("Lantern" simulated throttling), collects a **trace**, and scores each metric. Weights (v10+, approx.): TBT 30%, LCP 25%, CLS 25%, FCP 10%, Speed Index 10%. So blocking, biggest paint and layout stability are 80%; less JS and LCP work move the score most.

**Angular DevTools** (Chrome/Edge extension, talks to a dev-mode hook). Panels (names vary): **Components** (tree, inputs, state), **Profiler** (record, interact, stop: bar chart per change detection tick + flame graph per component), **Injector Tree**, **Router Tree**.

> **Pitfall:** Angular DevTools only works with **dev builds**. Use `npm start` for DevTools, the *production* build for Lighthouse.

#### Real-world example: the recording protocol

Put numbers into [`docs/metrics/baseline.md`](../metrics/baseline.md):

1. **Baseline** current code; write the row *before* changing anything.
2. Apply **exactly one** technique.
3. Re-measure under the **same conditions** (build type, machine, browser, incognito, mobile, 3 runs, median).
4. Keep the row. **A change without a row did not happen.**

| Step | Perf score | LCP | CLS | TBT | Notes |
| --- | --- | --- | --- | --- | --- |
| Baseline (everything on) | 91 | 1.9 s | 0.00 | 120 ms | median of 3 |
| Without SSR (`RenderMode.Client` for `/`) | 72 | 3.4 s | 0.00 | 140 ms | isolates SSR |

(**Made-up illustration numbers**, not measurements of your app.)

```powershell
# optional CLI run; needs Chrome installed
npx lighthouse http://localhost:4200 --preset=perf --form-factor=mobile --output=json --output-path=./lh-run1.json
```

#### Variations and options

| Tool | Use it for |
| --- | --- |
| Lighthouse (DevTools) / `npx lighthouse` | Quick scores / repeatable runs, CI |
| Chrome **Performance** panel | Which function blocks the main thread (INP/TBT); red triangles = long tasks |
| Chrome **Network** panel | What downloads when; throttle "Fast 4G", disable cache |
| **Angular DevTools Profiler** | Change detection cost per component (dev build only) |
| `ng build` output | Exact, deterministic chunk sizes: your best numbers |
| `ng build --stats-json` + visualizer | *Which modules* make a chunk big (4.7) |
#### Common mistakes and gotchas

| Mistake | Fix |
| --- | --- |
| Measuring `ng serve` (score 38, "Angular is slow!"): dev builds are unminified with extra checks | `npm run build`, serve production output |
| Changing three things between runs | One change, one row |
| Trusting a single run | Median of three |
| Comparing across machines or during a download | Same machine, quiet network, plugged in |
| "TBT went down so INP improved" (TBT is a proxy) | Check the Performance panel with real clicks |

#### Best practices

- Record **bundle sizes first**: exact, free, repeatable.
- Use Lighthouse for *relative* change, not absolute truth.
- Keep numbers in the repo (`docs/metrics/baseline.md`).
- Throttle (mobile, Fast 4G, 4x CPU): a fast dev machine hides problems.
- Do not optimise what you have not measured.

#### Mini exercise

Build the POC for production; which chunk is the biggest lazy chunk and what is the *initial total*? Then run Lighthouse (mobile) three times and write the median LCP and TBT.

<details><summary>Solution</summary>

1. From `baseline.md`: initial total **397.12 kB raw / 112.71 kB transfer**; biggest lazy chunk `admin-products-page` at **277.23 kB raw** (contains Angular Material). Yours should be within a few kB.
2. Sort the three values, pick the middle. If two runs differ by more than ~10 points, the machine was busy: repeat.

</details>

---
### 4.2 Change detection: Default vs `OnPush`, and how signals change it

#### What it is

**Change detection (CD)** is how Angular finds what to update on screen after data changed. It walks the **component tree**, re-evaluates each **template binding** (`{{ price }}`, `[disabled]="x"`), and writes to the DOM only where the result differs.

**Analogy:** **Default** = after any event, check *every* desk in the class. **OnPush** = check only desks that raised a hand or got new material. **Signals** = students say exactly which line changed.

#### Why you need it

The catalog shows 12 `ProductCard`s. The user types one letter in search. With Default checking, Angular re-evaluates the page, header, all 12 cards and every pipe call. With 12 cards that is cheap; with 500 table rows typing stutters (poor **INP**).

#### Basic example

```ts
// product-card.ts (simplified from shoplab-poc/src/app/shared/ui/product-card.ts)
@Component({
  selector: 'app-product-card',
  changeDetection: ChangeDetectionStrategy.OnPush,   // <- the one line
  template: `<h3>{{ product().name }}</h3><p>{{ stockLabel() }}</p>`,
})
export class ProductCard {
  readonly product = input.required<{ name: string; stock: number }>();
  protected readonly stockLabel = computed(() => (this.product().stock > 0 ? 'In stock' : 'Out of stock'));
}
```

- `OnPush`: do **not** check on every tick; only when something it depends on changed.
- `input.required()` is a **signal input** (M3); it changes when the parent passes a new object.
- Reading `product()` in the template tells Angular "this template depends on `product`". `computed` is memoised.

If nothing this card reads changed, Angular **skips** the card and everything below it.

#### How it works internally

**1. Tick.** `ApplicationRef.tick()` runs CD for the whole app: root component, then children. Each component's **view** stores previous binding values; a refresh compares new vs old and touches the DOM only if different.

**2. Strategies.**

| Strategy | Checked when traversal reaches it | v21.2 enum |
| --- | --- | --- |
| **Eager** (old *Default*) | **Always** | `Eager` (and deprecated alias `Default`) |
| **OnPush** | Only if the view is **dirty** | `OnPush` |

**3. What makes an OnPush view dirty:**

| Trigger | Example |
| --- | --- |
| An **input** changed (new reference for plain `@Input`, new value for signal input) | parent passes a different `product` |
| An **event listener in its template** ran | `(click)="add()"` |
| A **signal read in its template** changed | `stock()` updated by websocket |
| `markForCheck()` called (the `async` pipe does this) | an observable emitted |
| `detectChanges()` manually, or view created/attached | rare |

**4. Signals and templates.** A template is a **reactive consumer**: while rendering it records every signal it reads. When one is written, Angular marks *that* view dirty (and ancestors "has a child to refresh"), then schedules a tick that refreshes only dirty views. That is why **`OnPush` + signals is the recommended default**: no manual `markForCheck()`, minimal work.

**5. Who starts the tick?** zone.js or zoneless (4.3). `OnPush` decides how much of the tree is checked.

```text
                    tick()
                      │
            App (OnPush, clean)  <- nothing dirty below? skipped
          ┌───────────┴────────────┐
   Header (clean) SKIPPED     ProductList  <- signal `products` changed: DIRTY, refreshed
                             ┌────┴────┐
                          Card 1    Card 2   <- input unchanged: SKIPPED
```

> **Under the hood:** in dev mode Angular runs a second pass, `checkNoChanges`, and throws `NG0100 ExpressionChangedAfterItHasBeenChecked` if a binding differs from the first pass. In v21.2 `provideCheckNoChangesConfig({ exhaustive: true })` (developer preview) treats every view as Eager for that check, surfacing errors hidden by `OnPush`. Useful when migrating to zoneless.

#### Real-world example: a card list that stays correct

The pattern that makes `OnPush` safe is **immutable data + signals**.

```ts
// cart-badge.ts (illustrative; real cart is core/cart/cart.store.ts)
@Component({
  selector: 'app-cart-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span>{{ cart.count() }}</span>`,
})
export class CartBadge { protected readonly cart = inject(CartStore); }  // count is a computed signal
```

When `CartStore.add()` runs `patchState(...)`, `lines` gets a **new array**, `count` recomputes, and *only that badge* refreshes. Real setup: [`cart.store.ts`](../../shoplab-poc/src/app/core/cart/cart.store.ts).

In ShopLab **every** component is `OnPush`, enforced by ESLint: [`eslint.config.mjs`](../../shoplab-poc/eslint.config.mjs) line 36, rule `@angular-eslint/prefer-on-push-component-change-detection` is `'error'` (test hosts exempt).

#### Variations and options

| Approach | When | Cost |
| --- | --- | --- |
| `OnPush` + signals | **Default for everything new** | None |
| `OnPush` + `async` pipe | Existing RxJS-heavy templates | `async` calls `markForCheck()` |
| `OnPush` + manual `markForCheck()` | Legacy code mutating fields in subscriptions | Easy to forget; convert to signals |
| `Eager` (old Default) | Legacy components not yet made safe; third-party libs | Checked every tick |
| `detach()` / `detectChanges()` | Extreme cases (60 updates/s) | Manual; stale UI risk |

**Keyword:** in v21.2 `Default` compiles but is **deprecated**: write `Eager` for "check always". In v22 (unconfirmed) omitting the property means `OnPush`.

#### Common mistakes and gotchas

**Mistake 1: mutating an object an `OnPush` component receives.**

```ts
cart.lines.push(newLine);                  // same reference: child (OnPush, plain @Input) stays stale
cart.lines = [...cart.lines, newLine];     // fix: new reference
lines.update((l) => [...l, newLine]);      // best: a signal
```

**Mistake 2: a plain field changes after an async event inside `OnPush`.**

```ts
export class Clock {
  now = new Date();
  constructor() { setInterval(() => (this.now = new Date()), 1000); }  // template never updates
}
```

Nothing marks the view dirty. Fix: `protected readonly now = signal(new Date())` and `this.now.set(new Date())`.

| Mistake | Fix |
| --- | --- |
| Heavy method call in template (`{{ expensiveTotal() }}` re-runs every check) | `computed()` or a **pure pipe** |
| Expecting deep mutation to be seen (`OnPush` compares references; signals use `Object.is`) | Immutable updates |
| Skipped OnPush parent also skips Eager children below it | Be careful when mixing |

#### Best practices

- `OnPush` on **every** component, enforced by lint.
- State in **signals**, derive with **`computed`**, update immutably.
- Simple templates; `track` expressions in `@for` (required) so rows are reused.
- Do not use `detectChanges()` as a "fix": find the missing signal.

#### Mini exercise

In `product-card.ts` temporarily delete the `changeDetection` line and run `npm run lint` in `shoplab-poc`. What happens? Then, in Angular DevTools Profiler, record typing in search with all `OnPush` vs `ProductCard` as `Eager`.

<details><summary>Solution</summary>

Lint fails with `@angular-eslint/prefer-on-push-component-change-detection`. Restore the line.

Typing changes `searchInput`, which only the search box reads; the grid changes after the 300 ms debounce and HTTP result. With `OnPush` the 12 cards are skipped on keystroke ticks; with `Eager` all 12 are checked each tick. The *count* of checked components is the clear signal (with 12 cards the time difference is tiny).

</details>

---

### 4.3 Zoneless change detection

#### What it is

**zone.js** monkey-patches the browser's async APIs so Angular is told whenever any async task finishes. **Zoneless** runs Angular **without** it: Angular re-renders only when a *specific* notification says so (signal changed, event fired, `markForCheck()`).

**Analogy:** zone.js is a doorbell on every door ringing the caretaker, who walks the whole building. Zoneless is residents saying "room 12 changed".

#### Why you need it

- **Less work:** no tick after every `setTimeout`, XHR or listener.
- **Smaller bundle:** zone.js is part of the initial JS (measure it, see "Measure it").
- **Simpler async:** native `async`/`await` works (zone.js could not patch it, so the CLI used to downgrade it, costing size).
- **Better stack traces**; Angular's direction is zoneless-first.

ShopLab: the live-stock websocket (`StockLiveService`) fires many events. Zone app: each causes a full tick. Zoneless + signals: only cards reading the changed stock refresh.

#### Basic example

In a **v21 new app** you do nothing: no `zone.js` in `polyfills`, no zone provider. That is `shoplab-poc`:

```ts
// shoplab-poc/src/app/app.config.ts (excerpt)
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),   // report uncaught errors to Angular's ErrorHandler
    provideRouter(routes, withComponentInputBinding(), withPreloading(SelectivePreloading)),
    // no provideZoneChangeDetection() -> zoneless by default in v21
  ],
};
```

For an **existing zone app** (or v20) opt in explicitly:

```ts
// app.config.ts
providers: [provideZonelessChangeDetection()],
```

```jsonc
// angular.json (build AND test targets)
"polyfills": []            // was ["zone.js"] (and ["zone.js", "zone.js/testing"] for tests)
```

Verify in the console: `typeof Zone` → `"undefined"` means zoneless.

#### How it works internally

**Zone.js (old):**

```text
 click → handler runs (in Angular's zone) → zone says "microtask queue empty" (NgZone.onMicrotaskEmpty)
       → ApplicationRef.tick() → whole tree checked (minus OnPush skips)
```

zone.js patches `setTimeout`, `Promise`, `addEventListener`, `XMLHttpRequest`...; it cannot patch native `async/await` or unknown newer APIs.

**Zoneless (new):** a **change detection scheduler** is notified by:

| Notifier | Example |
| --- | --- |
| A **signal** read in a template is written | `count.set(3)` |
| **`markForCheck()`** | manual, or by the `async` pipe |
| **`async` pipe** receives a value | `{{ stream$ \| async }}` |
| A **template/host event listener** runs | `(click)="add()"` |
| **`ComponentRef.setInput()`** | dynamic components |
| A view is **attached or removed** | `ViewContainerRef.createComponent` |

It **coalesces** many notifications into one tick (racing `setTimeout` against `requestAnimationFrame`). **Anything else is invisible**: a plain field changed in `setTimeout`, a promise callback or a library callback updates data but not the screen.

> **Remember:** zoneless is the **same** CD, just started by explicit notifications. `OnPush` + signals code is already zoneless-ready, which is why 4.2 comes first.

**Stability and SSR.** The server must know when the app is "done" before serialising HTML. Zoneless uses **`PendingTasks`**: `HttpClient`, `resource`/`httpResource` and the router register automatically. *Your own* async work must register:

```ts
export class Loader {
  private readonly pending = inject(PendingTasks);
  data = signal<unknown>(null);
  load() {
    this.pending.run(async () => {            // task pending until the Promise settles
      this.data.set(await fetch('/some/thing').then((r) => r.json()));
    });
  }
}
```

(`PendingTasks.run(fn)` and `add()` exist in your installed types.)

#### Real-world example: migrating a zone app (`legacy-shop`)

`legacy-shop` is the live zone app: `provideZoneChangeDetection()` in `app.config.ts`, `zone.js` in `angular.json`. Checklist:

| # | Step | Why |
| --- | --- | --- |
| 1 | Make every component **`OnPush`-safe** (signals, immutable data, `async` pipe) | Surfaces bugs while zone.js still protects you |
| 2 | Dev: `provideCheckNoChangesConfig({ exhaustive: true, interval: 1000 })` | Periodically verifies no view changed without notification (developer preview) |
| 3 | Plain fields changed in `setTimeout`/promise/`subscribe` → **signals** (or `markForCheck()`) | Scheduler cannot see plain fields |
| 4 | `NgZone.onStable`/`onMicrotaskEmpty` → **`afterNextRender`** / `afterEveryRender` | Zone events do not fire |
| 5 | Add `provideZonelessChangeDetection()` (v21: just remove the zone provider) and **remove `zone.js`** from `polyfills` in `build` **and** `test`, and from `package.json` | Otherwise zone still loads |
| 6 | Audit libraries that assumed zone.js | Update, or wrap callbacks in a signal write |
| 7 | Tests: `fakeAsync`/`tick` → `await fixture.whenStable()`; `TestBed.tick()` (see `cart.store.spec.ts`) | `fakeAsync` needs zone.js testing |
| 8 | SSR: wrap custom async in `PendingTasks.run(...)` | Server waits for it |

> **Pro tip:** do steps 1 to 4 **before** removing zone.js; each is safe and verified while zone.js protects you. Removing it is then a one-line change.

#### Variations and options

| Setup | Provider | Notes |
| --- | --- | --- |
| Zoneless | none (v21 default) or `provideZonelessChangeDetection()` | Recommended |
| Zone, tuned | `provideZoneChangeDetection({ eventCoalescing: true })` | Merges event bursts; cheap win while on zone.js |
| Zone, plain | `provideZoneChangeDetection()` | What `legacy-shop` does (`ng update` adds it explicitly in v21) |
| Hybrid | `NgZone.runOutsideAngular(fn)` | Zone only: run noisy listeners without ticks |

| Legacy | Zoneless equivalent |
| --- | --- |
| `NgZone.run`, `detectChanges()` after async | write to a signal |
| `ngZone.onStable` | `afterNextRender` |
| `fakeAsync` + `tick()` | `await fixture.whenStable()` |

#### Common mistakes and gotchas

**Mistake 1: a value changes, the screen does not.**

```ts
export class Toast {
  message = '';                                    // plain field
  show() { this.message = 'Saved'; setTimeout(() => (this.message = ''), 2000); }  // timeout is invisible
}
// Fix: protected readonly message = signal('');  this.message.set('Saved'); setTimeout(() => this.message.set(''), 2000)
```

**Mistake 5 (HTTP):** `this.http.get<Product[]>(url).subscribe((p) => (this.products = p))` leaves stale UI. Fix: `toSignal(...)`, `httpResource`, or `this.products.set(p)`.

| Mistake | Fix |
| --- | --- |
| `zone.js` left in `polyfills` "just in case": you pay its bytes and the app keeps behaving like a zone app, hiding bugs | Remove from **both** `build` and `test` |
| Writing state while rendering (`signal.set()` in template/getter → `NG0100`) | Design bug: derive with `computed` |
| Library callback (chart `onClick`) sets a plain field | Make it a signal |

#### Best practices

- Signals for every value a template shows; `toSignal` for RxJS.
- Keep `provideBrowserGlobalErrorListeners()` (without zone.js, unhandled errors reach Angular through it).
- `afterNextRender`/`afterEveryRender` for post-DOM work; `PendingTasks` for custom async SSR must wait for.
- Avoid `NgZone` in new code.

**Measure it:** temporarily put `"polyfills": ["zone.js"]` in build options (plus `provideZoneChangeDetection()`), run `npm run build`, compare *Initial total* with the pre-filled **397.12 kB** in `baseline.md`, then revert. Also fill the "With `zone.js` polyfill added" Lighthouse row.

#### Mini exercise

Write a `Countdown` component showing `5, 4, 3, 2, 1, Done` with `setInterval`, zoneless, `OnPush`.

<details><summary>Solution</summary>

```ts
@Component({
  selector: 'app-countdown',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p>{{ left() > 0 ? left() : 'Done' }}</p>`,
})
export class Countdown implements OnDestroy {
  protected readonly left = signal(5);            // signal, not a plain field
  private readonly id = setInterval(() => {
    this.left.update((n) => n - 1);               // signal write notifies the scheduler
    if (this.left() <= 0) clearInterval(this.id);
  }, 1000);
  ngOnDestroy() { clearInterval(this.id); }
}
```

With a plain `left = 5` the screen would never update zoneless. (For SSR, start the timer in `afterNextRender`.)

</details>

---

### 4.4 Lazy routes, lazy components and preloading strategies

#### What it is

**Lazy loading**: a route's code is not in the initial bundle; it downloads the first time someone navigates there. A **preloading strategy** decides whether Angular quietly downloads some lazy chunks *after* startup, before the user asks. (Restaurant: lazy = cook when ordered; preloading = prep the popular dish in a quiet moment.)

#### Why you need it

The admin area uses Angular Material: a **277 kB raw** chunk (`admin-products-page`, `baseline.md`) no shopper needs. If eager, every visitor downloads it and **LCP and TBT suffer for nothing**.

#### Basic example

```ts
// shoplab-poc/src/app/app.routes.ts (excerpt)
export const routes: Routes = [
  {
    path: 'cart',
    title: 'Cart · ShopLab',
    data: { preload: true },                 // custom flag read by our preloading strategy
    loadComponent: () => import('./features/cart/cart.page').then((m) => m.CartPage),
  },
  {
    path: 'admin',
    canMatch: [adminMatchGuard],             // not an admin? chunk never fetched
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
];
```

- `loadComponent` = **one** standalone component; `loadChildren` = a file exporting a **`Routes` array** (a feature area).
- `() => import(...)` is a **dynamic import** → separate chunk. It is a *function*, so nothing downloads until the router calls it.
- `.then((m) => m.CartPage)` picks the export (with a **default export** you can omit `.then`).
- `canMatch` runs *before* matching, so a failed guard stops the download. `canActivate` runs *after* the chunk is loaded (M2).

#### How it works internally

```text
 navigate('/admin')
   ├─ 1. recognize: walk route config, find first match (canMatch false → skip, try next)
   ├─ 2. loadChildren/loadComponent? call loader → import() → chunk downloads (cached afterwards)
   ├─ 3. canActivate / resolvers
   └─ 4. component created and rendered
```

**Preloading** hooks in *after* the first navigation. `RouterPreloader` walks the config for unloaded lazy routes and asks the **`PreloadingStrategy`**: `preload(route, load)`. Returning `load()` fetches in the background; `of(null)` does nothing. Because it returns an **Observable**, a custom strategy can add delay, network or role conditions.

```ts
// shoplab-poc/src/app/core/config/selective-preloading.ts
@Injectable({ providedIn: 'root' })
export class SelectivePreloading implements PreloadingStrategy {
  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    return route.data?.['preload'] ? load() : of(null);   // only routes that opt in
  }
}
```

Hooked up with `withPreloading(SelectivePreloading)`.

> **Under the hood:** the preloader respects `canMatch`, so a non-admin never downloads the admin chunk even with an aggressive strategy. Verify in the Network tab.

#### Real-world example: choosing a strategy by measuring

| Strategy | Behaviour after startup | Good for | Bad for |
| --- | --- | --- | --- |
| `NoPreloading` (default) | Nothing extra | Smallest startup traffic | First click on each route waits |
| `PreloadAllModules` | Downloads *every* lazy chunk | Small apps | ShopLab: wastes 277 kB on admin (unless `canMatch` stops it) |
| **Custom** (`SelectivePreloading`) | Only routes with `data.preload` (cart) | Most real apps | You must choose routes and revisit |

To compare (Network tab, filter `JS`, disable cache, Fast 4G): swap `withPreloading(SelectivePreloading)` for `withPreloading(PreloadAllModules)` (from `@angular/router`), production build, load `/`, wait 3 s **without clicking**, list JS files; repeat for `SelectivePreloading` and none. Record request count and transferred JS.

Expected: none = initial + catalog; Selective adds the cart chunk (~2.4 kB raw, `baseline.md`); `PreloadAllModules` adds everything `canMatch` allows.

#### Variations and options

| Option | What it does | When |
| --- | --- | --- |
| `loadComponent` / `loadChildren` | Lazy one component / a whole `Routes` array | Single page / feature area |
| `canMatch` | Prevent chunk fetch by condition | Role-protected areas |
| `withPreloading(Strategy)` | Choose preloading | table above |
| `@defer` (4.5) | Lazy-load a component *inside a page* | Below-the-fold widgets |
| `import()` + `createComponent` | Imperative lazy load | Dialogs, rare UI |

**Legacy:** `loadChildren: () => import('./admin/admin.module').then(m => m.AdminModule)` with `RouterModule.forChild(...)`, and `RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules })`. Still work; prefer `loadChildren` → `Routes` array and `provideRouter(routes, withPreloading(...))`.

#### Common mistakes and gotchas

**Mistake 1: a lazy route that is not lazy.**

```ts
import { AdminPage } from './features/admin/admin.page';   // static import!
{ path: 'admin', loadComponent: () => import('./features/admin/admin.page').then(m => m.AdminPage) }
```

The static import pulls the module into the initial bundle; the dynamic `import()` cannot split it. Fix: delete the static import. **Check `ng build`**: the chunk must appear under "Lazy chunk files".

| Mistake | Fix |
| --- | --- |
| `PreloadAllModules` on a big app defeats lazy loading | Selective strategy |
| `shared/` or `core/` imports something from a lazy feature → lands in initial chunk | Keep features independent (ShopLab lint forbids cross-feature imports) |
| Barrel file (`index.ts`) re-exporting everything drags features into wrong chunks | Import from the specific file |
| Expecting `canActivate` to save the download | Use `canMatch` |

#### Best practices

- Lazy-load every route except the first screen.
- `canMatch` for role-gated areas.
- Choose preloading from **evidence** (Network tab).
- Check `ng build` output after every route change.

#### Mini exercise

Add `data: { preload: true }` to the `login` route in a scratch branch and prove it preloads. Predict: does `PreloadAllModules` download the admin chunk for an anonymous visitor?

<details><summary>Solution</summary>

Add the flag, production build, open `/`. In Network you should see the `login-page` chunk (~36 kB raw per `baseline.md`) without visiting `/login`. For the prediction: the preloader respects `canMatch`; for an anonymous user `adminMatchGuard` returns false, so the admin chunk should **not** be fetched. Verify in Network rather than trusting this.

</details>

---

### 4.5 `@defer`: deferrable views

#### What it is

`@defer` says "load these components **later**, when a condition happens". The compiler moves the components inside the block into a **separate chunk**; Angular downloads and renders them when the **trigger** fires. (A shop window: show a "coming soon" card, bring the product out when a customer walks up.)

#### Why you need it

Lazy routes split by *page*; `@defer` splits by *part of a page*. The product detail page shows the product (important), "More in this category" (cheap) and **reviews from an API that deliberately takes 1.5 s**, below the fold. Without `@defer`, reviews code ships in the page chunk, the request starts at load, and on the server the 1.5 s delays the HTML. With `@defer (on viewport)` none of that happens until the user scrolls there.

#### Basic example

```html
<!-- shoplab-poc/src/app/features/catalog/product-detail.page.ts (template excerpt) -->
@defer (on viewport; prefetch on idle) {
  <section class="mt-10"><app-reviews [productId]="product().id" /></section>
} @placeholder (minimum 200ms) {
  <div class="mt-10 h-32 rounded border border-dashed border-slate-300 p-4 text-slate-400">
    Reviews load when you scroll here.
  </div>
} @loading (after 100ms; minimum 500ms) {
  <div class="mt-10 h-32 animate-pulse rounded bg-slate-100" aria-busy="true"></div>
} @error {
  <p class="mt-10" role="alert">Reviews failed to load.</p>
}
```

| Part | Meaning |
| --- | --- |
| `on viewport; prefetch on idle` | **Render** when the placeholder scrolls into view; **download code** earlier, when idle |
| main block | What appears after loading |
| `@placeholder (minimum 200ms)` | Shown **before** the trigger; once shown, stays at least 200 ms (no flicker) |
| `@loading (after 100ms; minimum 500ms)` | Shown **while downloading**; no spinner unless > 100 ms; once shown, at least 500 ms |
| `@error` | Shown if the download fails |

#### How it works internally

**Compile time.** The compiler sees `<app-reviews>` used *only* inside `@defer` and replaces the static reference with a dependency function, effectively `() => import('./reviews').then(m => m.Reviews)`, so a lazy chunk appears (build output: `reviews` 1.48 kB and `related-products` 1.46 kB raw).

**Rules for splitting:** the deferred component/directive/pipe must be **standalone**, and must **not be referenced elsewhere in the same file outside** `@defer` blocks (including a TS `import` used otherwise, or `ViewChild`). Otherwise it silently ships eagerly.

**Runtime state machine:**

```text
  PLACEHOLDER ─(trigger fires)─► LOADING (chunk downloading) ─► COMPLETE (main block)
                                        └──► ERROR (@error) if the import fails
```

- **`on viewport`** uses `IntersectionObserver` on the **placeholder's single root element**, so the placeholder needs exactly one root element (or give a reference: `on viewport(someRef)`).
- **`prefetch`** starts the `import()` early without rendering; when the main trigger fires, rendering is instant.
- `IntersectionObserver`/`requestIdleCallback` do not exist on the server, so **only the placeholder renders on the server** (unless a `hydrate` trigger, 4.8).

#### Real-world example: choosing triggers for ShopLab's product page

| Block | Characteristics | Trigger |
| --- | --- | --- |
| Reviews | Slow API, below fold, not SEO-critical | `@defer (on viewport; prefetch on idle)`: off the server entirely |
| Related products | Cheap, fast, useful SEO links | `@defer (hydrate on viewport)`: **server-rendered**, lazy hydration (4.8) |
| "Write a review" form (idea) | Only if user wants it | `on interaction(btn)` |
| Chat widget (idea) | Heavy | `on timer(5s)` or `on idle` |
| Admin-only panel (idea) | Condition | `when isAdmin()` |

**All triggers** (same list for `prefetch`; `hydrate` adds `never`):

| Trigger | Fires when | Notes |
| --- | --- | --- |
| `on idle` (default) | Browser idle (`requestIdleCallback`) | "Soon, not urgent" |
| `on viewport` | Placeholder (or reference) enters viewport | Below-the-fold |
| `on interaction` | Click/keydown on placeholder or reference | Needs an element |
| `on hover` | Hover or focus on placeholder/reference | Snappier than click |
| `on immediate` | Right after render | Still separate chunk; off critical path |
| `on timer(5s)` | After a delay | Non-urgent widgets |
| `when expr` | Boolean becomes `true` | **One-way**: never goes back |

Combine with `;`: `@defer (on viewport; on timer(10s))` fires on whichever comes first.

#### Variations and options

```html
<button #loadBtn type="button">Show chart</button>
@defer (on interaction(loadBtn); prefetch on hover(loadBtn)) { <app-chart /> }   <!-- reference trigger -->
@defer (when cart.count() > 0) { <app-cross-sell /> }                           <!-- condition -->
```

> **Pro tip:** `@defer` is for *UI*, not data. To delay code and data together, put the fetching **inside** the deferred component (as `Reviews` does with `httpResource`): no component, no request until the trigger fires.

#### Common mistakes and gotchas

**Mistake 1: chunk not split because the component is referenced elsewhere.**

```ts
@Component({ imports: [Reviews], template: `
  @defer (on viewport) { <app-reviews [productId]="id()" /> } @placeholder { <div></div> }
  <app-reviews [productId]="id()" />   <!-- also used OUTSIDE @defer -->
` })
```

The second usage forces `Reviews` into the main chunk; `@defer` delays *rendering* but not *downloading*. Fix: use it only inside `@defer`. (Breaking this on purpose, and watching the lazy chunk vanish from the build output, is a good exercise.)

| Mistake | Fix |
| --- | --- |
| `on viewport` with a text-only placeholder (nothing to observe; trigger never fires) | One root element: `@placeholder { <div class="h-32"></div> }` |
| Placeholder 20 px, real content 400 px → CLS | Reserve final height |
| Deferring above-the-fold content: fires immediately, extra request, may delay **LCP** | Never defer the LCP element |
| Expecting `when` to toggle (`when open()` loads once) | It never unloads |
| Forgetting the server: without `hydrate`, crawlers see only the placeholder | SEO content: use `hydrate` (4.8) |

#### Best practices

- Defer **heavy or rare** UI (charts, editors, maps, below-the-fold).
- Always a **sized placeholder**; `prefetch on idle` for likely-reached content.
- Never defer the **LCP** element; keep data fetching *inside* deferred components.
- Do not defer many tiny components: each chunk is a request.

**Measure it:** Network, "Fast 4G", load `/products/3`. The `reviews` chunk and `/reviews` request must **not** appear until the placeholder nears the viewport (prefetch may fetch the *chunk* earlier on idle; the *data* request still waits). A very tall window makes it visible at once and the request starts immediately. For numbers: render `<app-reviews>` directly and fill the "Without `@defer`" row in `baseline.md`.

#### Mini exercise

Change reviews to `on timer(3s)`, then `on interaction`; predict, then test. Then write a `@defer` loading a hypothetical `<app-size-guide>` only when a "Size guide" button is clicked.

<details><summary>Solution</summary>

`on timer(3s)`: loads 3 s after render regardless of scroll. `on interaction` (no argument) listens on the *placeholder*: click/keypress there loads reviews.

```html
<button #sizeBtn type="button">Size guide</button>
@defer (on interaction(sizeBtn); prefetch on hover(sizeBtn)) {
  <app-size-guide />
} @placeholder {
  <p class="h-24">Click “Size guide” to open.</p>
} @loading (after 100ms; minimum 300ms) {
  <p class="h-24" aria-busy="true">Loading…</p>
}
```

`#sizeBtn` is a template reference on an element outside the block; both triggers accept it.

</details>

---

### 4.6 `NgOptimizedImage`

#### What it is

A directive (`ngSrc`) replacing `src` on `<img>`. It applies image best practices: lazy loading, priority hints for the main image, responsive `srcset`, reserved space, and dev-mode warnings when you break a rule.

#### Why you need it

Images are usually the **LCP** element and the biggest bytes. With plain `<img src>` the browser finds the first card image late, there is no reserved height (layout shift), and off-screen images download immediately. `NgOptimizedImage` fixes these.

#### Basic example

```ts
// shoplab-poc/src/app/shared/ui/product-card.ts (excerpt)
imports: [NgOptimizedImage /* ... */],
template: `
  <img
    [ngSrc]="product().slug"
    ngSrcset="400w, 800w"
    sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 100vw"
    width="400" height="300"
    [priority]="priority()"
    [alt]="product().name"
  />`,
```

| Attribute | Meaning |
| --- | --- |
| `NgOptimizedImage` (from `@angular/common`) | add to `imports` |
| `[ngSrc]` | image *identifier*; passed to the **loader** (here a slug), or the URL itself with no loader |
| `ngSrcset="400w, 800w"` | candidate widths; Angular calls the loader per width to build `srcset` |
| `sizes` | rendered width per viewport so the browser picks a candidate |
| `width`/`height` | **intrinsic** size; reserves space (prevents CLS). **Required** (or `fill`) |
| `[priority]` | `true` only for the likely LCP image (catalog: first card only) |

The loader maps `(src, width)` to a URL:

```ts
// shoplab-poc/src/app/core/config/image-loader.ts (important part)
return (config: ImageLoaderConfig) =>
  `${origin}/images/${config.src}-${(config.width ?? 800) <= 400 ? 400 : 800}.svg`;
```

Provided with `IMAGE_LOADER` (`provideProductImageLoader()` in `app.config.ts`). The API only has 400 and 800 px files, so the loader *snaps* to the nearest.

#### How it works internally

1. `ngSrc` is an `@Input`; the real `src` is set later, after checks.
2. **Dev-mode assertions:** verifies `width`/`height` (or `fill`), warns if `priority` is missing on the LCP image, warns if the rendered size is much smaller than intrinsic, warns if the image origin lacks `<link rel="preconnect">` (why `index.html` has `<link rel="preconnect" href="http://localhost:3000">`).
3. **Attributes written:** non-priority → `loading="lazy"`, `fetchpriority="auto"`; `priority` → `loading="eager"`, `fetchpriority="high"`, and **during SSR** a `<link rel="preload" as="image">` in the document so the browser fetches before JS runs.
4. **`srcset`** built by running the loader once per width.

> **Under the hood:** `priority` works *with* SSR: the preload hint is in the **server HTML**. Client-only apps can only add it after JS runs, which is later.

Verify: `const img = document.querySelector('img'); [img.loading, img.fetchPriority, img.srcset]` → eager / high / "…400.svg 400w, …800.svg 800w" for the first card.

#### Real-world example: using a CDN loader

Production images usually come from an image CDN. Angular ships loaders (`provideImgixLoader`, `provideCloudinaryLoader`, `provideCloudflareLoader`, `provideImageKitLoader`, `provideNetlifyLoader`); check names in your installed `@angular/common` typings. For banners, `fill` (parent positioned and sized) replaces `width`/`height`: `<img ngSrc="banner" fill priority alt="Summer sale">`.

#### Variations and options

| Input | Purpose |
| --- | --- |
| `ngSrc` | Source (required) |
| `width`, `height` / `fill` | Intrinsic size (required unless `fill`) / fill parent |
| `priority` | LCP image: eager + `fetchpriority=high` + SSR preload |
| `ngSrcset`, `sizes` | Widths (`400w`) or densities (`2x`) / rendered width per viewport |
| `placeholder` | Blurry preview (`true` or a data URL) |
| `loaderParams`, `IMAGE_CONFIG` | Extra loader info / global settings |

**Legacy:** `<img src="assets/x.png" loading="lazy">`: fine for small decorative images and SVG icons. Prefer `ngSrc` for content images.

> **Pitfall:** `NgOptimizedImage` does not support **`data:` or `blob:`** URLs (dev-mode error). Use a plain `<img>`.

#### Common mistakes and gotchas

| Mistake | Why / Fix |
| --- | --- |
| `<img ngSrc="hero" alt="Hero" />` | Dev error: needs `width` and `height` (or `fill`) |
| `priority` on everything | Images compete; LCP gets *worse*. Only the 1-2 likely LCP images |
| Wrong `sizes` (`100vw` but renders at 25vw) | Browser downloads the big file. Describe rendered width truthfully |
| `width`/`height` read as rendered size | They are the *file's* intrinsic ratio; size with CSS (`h-auto w-full`) |
| No preconnect to the image origin (API on `:3000`) | DNS+TLS paid late; add `<link rel="preconnect">` |
| `ngSrc` shape differs from what the loader expects (full URL into ShopLab's slug loader) | One convention (slug or path) |

#### Best practices

- Always dimensions, plus `sizes` for responsive layouts.
- Only the LCP image `priority`; one loader at the root; preconnect to the image origin.
- Read the dev-mode warnings: they are the feature.

**Measure it:** fill the "Without `priority` on first image" row (`[priority]="false"` on the first card, rebuild, three Lighthouse runs). LCP should rise and the console warns that the LCP image lacks `priority`.

#### Mini exercise

In `product-card.ts`, what is the `loading` attribute of the **second** card's image and why? Change `ngSrcset` to `"400w, 800w, 1200w"`: what does the loader return for 1200?

<details><summary>Solution</summary>

Second card: `loading="lazy"`, because `priority` is only `true` for the first card (`first` from `@for ... let first = $first`). For 1200: `(config.width ?? 800) <= 400 ? 400 : 800` gives `-800.svg`, so `srcset` has `...-800.svg 1200w`, a file smaller than its descriptor claims (soft on large screens). The loader was written for two widths; `ngSrcset` should match it.

</details>

---

### 4.7 Bundle budgets and tree-shaking

#### What it is

A **bundle budget** is a size limit in `angular.json`. If the production build exceeds it, the build warns or **fails**. **Tree-shaking** is the bundler removing code nothing uses. (Luggage allowance: you find out at check-in, not at the destination.)

#### Why you need it

Performance rots slowly: one developer adds a charting library (+150 kB), another imports all of `lodash`. A budget makes the **build itself** the guard: a regression turns the pipeline red on the PR that caused it.

#### Basic example

```jsonc
// shoplab-poc/angular.json → ...build.configurations.production
"budgets": [
  { "type": "initial",           "maximumWarning": "450kB", "maximumError": "600kB" },
  { "type": "anyComponentStyle", "maximumWarning": "4kB",   "maximumError": "8kB"   },
  { "type": "bundle", "name": "admin-products-page", "maximumWarning": "350kB", "maximumError": "450kB" }
]
```

| Entry | Meaning |
| --- | --- |
| `initial` | Everything needed to start (what every visitor downloads). Today **397.12 kB**: ~53 kB headroom to warning, ~203 kB to error |
| `anyComponentStyle` | One component's CSS (catches a pasted huge stylesheet) |
| `bundle` + `name` | One named chunk (admin, 277 kB today) |
| `maximumWarning` / `maximumError` | Yellow message, build succeeds / `ng build` **exits with code 1** so CI fails |

Your notes record the proof: initial error lowered to 300 kB gave `bundle initial exceeded maximum budget … 397.12 kB` and exit code 1; restored to 600 kB.

#### How it works internally

```text
 TS + templates ─► Angular compiler (AOT) ─► JS ─► esbuild: bundle, tree-shake, minify, split chunks
   ─► output stats (name, raw, est. transfer) ─► budget checker vs angular.json ─► warn / error (exit 1) / OK
```

- **AOT** turns templates into plain JS instructions at build time (no template compiler in the browser).
- **Tree-shaking** works on ES modules (static `import`). A module with **side effects** (code that runs on import) is kept unless its package declares `"sideEffects": false`.
- Tree-shakable *by design*: standalone `imports`, provider functions (`provideRouter`, `provideHttpClient` with `withFetch`, `withInterceptors`), `providedIn: 'root'` services (un-injected ones are dropped).
- **Budget `type`s:** `initial`, `total`, `bundle` (named), `allScript`, `all`, `anyScript`, `any`, `anyComponentStyle`. Thresholds: `maximumWarning/Error`, `minimumWarning/Error`, or relative to a `baseline` with `warning/error`.

**Reading `ng build` output:**

```text
Initial chunk files   | Names         |  Raw size | Estimated transfer size
main-XXXX.js          | main          | 260.00 kB |  75.00 kB
Initial total         |               | 397.12 kB | 112.71 kB
Lazy chunk files      | Names                |  Raw size | Estimated transfer size
chunk-XXXX.js         | admin-products-page  | 277.23 kB |  50.94 kB
```

(Layout illustrative; *Initial total* and admin numbers are real, from `baseline.md`.) *Initial* = everyone pays; *lazy* = pay on demand.

#### Real-world example: a budget fails, now what?

A developer imports a heavy library in the catalog page and initial jumps over the warning.

```powershell
cd shoplab-poc
npx ng build --stats-json          # writes dist/shoplab-poc/stats.json
npx esbuild-visualizer --metadata dist/shoplab-poc/stats.json --open   # optional tool, downloads on first use
```

(`source-map-explorer` also works if source maps are enabled.) Then decide: lazy-load that part (`loadComponent`/`@defer`), use a smaller library, import by name, or (deliberately, explained in the PR) raise the budget.

| Budget | Today | Warning | Error | Rule of thumb |
| --- | --- | --- | --- | --- |
| initial | 397.12 kB | 450 kB | 600 kB | Warning ~15% headroom; error where users clearly feel it |
| admin chunk | 277.23 kB | 350 kB | 450 kB | Heavy but rare; generous |
| any component style | small | 4 kB | 8 kB | Component CSS should be tiny |

> **Remember:** budgets use **raw** sizes. 600 kB raw is roughly 170 kB over the wire (ShopLab compresses ~3.5x).

#### Variations and options

**Legacy:** the webpack builder had the same `budgets` schema (M2-migrated budgets keep working). Other budget types: `total`, `allScript`, `baseline`-relative thresholds. Tree-shaking friendly: `import { debounce } from 'lodash-es'` (not `import _ from 'lodash'`), specific files, `provideX()` functions, ES-module packages over CommonJS.

#### Common mistakes and gotchas

| Mistake | Fix |
| --- | --- |
| Budget never tested: only checked in the **production** configuration (`--configuration development` ignores them) | Run `npm run build` in CI |
| Warning-only budgets (nobody reads warnings) | Always set `maximumError` |
| Error far above reality (2 MB never fails) | Today's number + headroom; tighten as you improve |
| "Fixing" by raising the limit | Deliberate review decision with PR explanation |
| `bundle` `name` matching no chunk (never applies) | Copy name from the build output "Names" column |
| Importing a whole UI library in an eager/shared component | Keep heavy deps in lazy features (ShopLab's Material lives only in `admin`) |

#### Best practices

- **Initial** and **per-lazy-chunk** budgets, both with an error limit.
- Review the build table in every PR that adds a dependency.
- Prefer small ES-module libraries and the platform (`Intl`, `fetch`); keep heavy libraries lazy.

#### Mini exercise

Make the build fail on purpose, then repair it.

<details><summary>Solution</summary>

In `shoplab-poc/angular.json` → `build → configurations → production → budgets`, set the `initial` `maximumError` to `"300kB"`. Run:

```powershell
cd shoplab-poc
npm run build
echo $LASTEXITCODE        # should print 1
```

You see `bundle initial exceeded maximum budget` with the actual size. Restore `"600kB"`, rebuild, exit code `0`. (Do not commit the failing value.)

</details>

---

### 4.8 SSR, hydration, incremental hydration and prerendering

The biggest topic, built in layers: **SSR → hydration → render modes → prerender → incremental hydration → server-safe code**.

#### What it is

| Term | Meaning |
| --- | --- |
| **SSR** | Server runs your Angular app and sends **finished HTML** instead of an empty `<app-root>` |
| **Hydration** | Browser app *adopts* that HTML instead of throwing it away and rebuilding |
| **Prerendering / SSG** | HTML generated **once at build time**, served as a static file |
| **Incremental hydration** | Parts of the page stay inert HTML and "wake up" (download JS, attach listeners) only when needed |

Analogy: SSR = meal already plated; hydration = plugging in the appliances afterwards; prerender = frozen ready-meal; incremental = plugging in only what the guest reaches for.

#### Why you need it

| Problem (CSR) | Fix |
| --- | --- |
| Blank screen until JS runs → poor **FCP/LCP** | SSR / prerender |
| Crawlers/social previews see an empty page | Real HTML with `<title>`/`<meta>` per product |
| Replacing server DOM with client DOM flickers | Hydration reuses it |
| Hydrating the whole page costs **TBT** | Incremental hydration |

`curl http://localhost:4200/products/3` returns `<title>4K Monitor · ShopLab</title>` (per `baseline.md`), so Google and Slack previews work.

> **Remember (interview point):** **SSR alone does not make the page interactive sooner.** It makes *content visible* sooner. Until JS downloads and the app **hydrates**, buttons do nothing (event replay helps).

#### Basic example: SSR + hydration

New project: `ng new --ssr` or `ng add @angular/ssr`. ShopLab already has:

```ts
// src/main.server.ts: server entry
const bootstrap = (context: BootstrapContext) => bootstrapApplication(App, config, context);
export default bootstrap;
```

```ts
// src/app/app.config.server.ts
const serverConfig: ApplicationConfig = { providers: [provideServerRendering(withRoutes(serverRoutes))] };
export const config = mergeApplicationConfig(appConfig, serverConfig);
```

```ts
// src/app/app.config.ts (excerpt): browser opts into hydration
provideClientHydration(withEventReplay(), withIncrementalHydration()),
```

```jsonc
// angular.json → build.options
"server": "src/main.server.ts",
"outputMode": "server",              // Node server (vs "static")
"ssr": { "entry": "src/server.ts" }, // the Express file
"security": { "allowedHosts": ["localhost"] }
```

`provideServerRendering(withRoutes(...))` enables rendering with a per-route render mode list; `provideClientHydration(...)` reuses server DOM; `server.ts` is a small Express app serving static files and passing the rest to `AngularNodeAppEngine`.

#### How it works internally

```text
 Browser ──GET /products/3──► Express (server.ts) → angularApp.handle(req)
     bootstrap app in Node (platform-server, fake DOM); router navigates; resolver fetches product
     wait until STABLE (HttpClient/resource/router done, via PendingTasks)
     serialise DOM to HTML + hydration annotations (ngh="…") + HTTP responses in a TransferState <script>
 Browser ◄── HTML ── (user SEES the page now)
   downloads JS, boots → HYDRATION: walks existing DOM via ngh, matches nodes to templates,
   attaches listeners, keeps the DOM. HttpClient GETs hit the transfer cache → no duplicate requests.
```

| Mechanism | Detail |
| --- | --- |
| **Stability** | Server waits until nothing is pending (`HttpClient`, `resource`s, router, `PendingTasks`). Never settles → timeout (`NG0506` in logs) |
| **Hydration annotations / mismatch** | Compact `ngh` attributes let the client reuse nodes. If client DOM would differ from server DOM → **hydration mismatch** (`NG0500`/`NG0501`/`NG0502`). Causes: `window`/`localStorage`/`Date.now()`/`Math.random()` during render, direct DOM edits (`innerHTML`), **invalid nesting** (`<p>` in `<p>`, `<div>` in `<p>`, `<table>` without `<tbody>`) that the parser silently fixes |
| **Event replay** (`withEventReplay()`) | Records clicks/keys before hydration finishes and **replays** them after |
| **HTTP transfer cache** | Server `HttpClient` GET/HEAD responses are serialised into the page; browser reuses them. Skips requests with `Authorization`/`Proxy-Authorization`. `withHttpTransferCacheOptions(...)` customises, `withNoHttpTransferCache()` disables. `httpResource` benefits automatically |
| **`withFetch()`** | Fetch backend for `provideHttpClient`; recommended with SSR |
| **`allowedHosts`** | Guards against forged `Host` headers. Host not allowed → SSR **silently falls back to CSR** (you hit this). Add every real production host |

#### Render modes per route: SSR, prerender, or client

```ts
// shoplab-poc/src/app/app.routes.server.ts
export const serverRoutes: ServerRoute[] = [
  { path: 'about',     renderMode: RenderMode.Prerender },
  { path: 'not-found', renderMode: RenderMode.Prerender },
  { path: 'cart',      renderMode: RenderMode.Client },
  { path: 'checkout',  renderMode: RenderMode.Client },
  { path: 'login',     renderMode: RenderMode.Client },
  { path: 'admin',     renderMode: RenderMode.Client },
  { path: '**',        renderMode: RenderMode.Server },   // catalog, product pages
];
```

| `RenderMode` | HTML generated | Use for | ShopLab |
| --- | --- | --- | --- |
| `Prerender` | **Build time**, static file | Same for everyone | `/about`, `/not-found` |
| `Server` | **Per request** | SEO + fresh data | `/`, `/products/:id` |
| `Client` | Never on server (plain SPA) | User-specific / `localStorage` pages | cart, checkout, login, admin |

**First match wins**, so `'**'` goes last. In your `@angular/ssr` the enum is exactly `Server`, `Client`, `Prerender` (`ssr.d.ts`).

**Prerender details:** `outputMode: "server"` = hybrid; `"static"` = everything prerendered, deployable to any static host. For parameterised routes provide `getPrerenderParams` (e.g. all product ids), with `fallback` (`PrerenderFallback.Server`/`Client`/`None`) for other params. Build log says "Prerendered 2 static routes". Per-route `headers` (e.g. `Cache-Control` for a CDN) and `status` also exist.

#### Server-safe code (the rule that decides if SSR works)

The server has no real `window`, `localStorage` or `IntersectionObserver`. Three patterns:

```ts
// 1) Branch on platform (cart.store.ts, stock-live.service.ts)
const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
if (isBrowser) { localStorage.getItem('shoplab.cart'); }

// 2) Browser-only, after first render (product-list.page.ts)
constructor() { afterNextRender(() => document.addEventListener('keydown', onKey)); }  // never on server

// 3) Injected DOCUMENT instead of the global
private readonly doc = inject(DOCUMENT);
```

`afterNextRender`/`afterEveryRender` run **only in the browser**; prefer them to platform checks for DOM work.

> **Pitfall:** a browser-only library imported at the top of a file (`import Chart from 'chart.js'` touching `window` on import) crashes the server on load. Fix: lazy `import()` inside `afterNextRender`, or `RenderMode.Client` for that route.

#### Incremental hydration

Normal hydration hydrates **the whole page** at startup (all components get listeners, all JS downloaded). **Incremental hydration** uses `@defer` blocks as the unit: the **server renders the real content**, the browser leaves it inert and downloads/hydrates its code only when a **hydrate trigger** fires. Setup: `provideClientHydration(withIncrementalHydration())` (event replay is part of it).

```html
<!-- shoplab-poc/src/app/features/catalog/product-detail.page.ts -->
@defer (hydrate on viewport) {
  @if (product().category; as category) {
    <section class="mt-10">
      <app-related-products [categorySlug]="category.slug" [excludeId]="product().id" />
    </section>
  }
} @placeholder { <div class="mt-10 h-24"></div> }
```

| Content | Use | Server renders | Browser |
| --- | --- | --- | --- |
| Related products (cheap, SEO links) | `@defer (hydrate on viewport)` | **Real content** | Hydrates when scrolled into view |
| Reviews (slow 1.5 s endpoint, not SEO) | `@defer (on viewport; prefetch on idle)` | **Only the placeholder** | Fetched and rendered on viewport |
| Static, no interactivity | `@defer (hydrate never)` | Real content | Never hydrated, no JS |

**Hydrate triggers:** `hydrate on idle | viewport | interaction | hover | immediate | timer(…)`, `hydrate when expr`, `hydrate never`. They are separate from normal triggers; need SSR + hydration (no effect in plain CSR); interactions on dehydrated content are **captured and replayed**; nested blocks hydrate parent first.

#### Real-world example: verifying each layer on ShopLab

```powershell
cd shoplab-poc
npm run build                              # prerenders /about and /not-found
$env:PORT = 4200; npm run serve:ssr        # production SSR server
```

```powershell
# 1. Real HTML: expect 12 product cards (client-only would give 0)
curl.exe -s http://localhost:4200/ | Select-String -Pattern "<app-product-card" -AllMatches | ForEach-Object { $_.Matches.Count }
# 2. Per-product SEO: title is in the HTML
curl.exe -s http://localhost:4200/products/3 | Select-String "<title>"
# 3. Reviews NOT server-rendered: only placeholder text appears
curl.exe -s http://localhost:4200/products/3 | Select-String "Reviews load when you scroll"
```

In the browser (Network, "Disable cache"): the first request is the **document** and already has content; console shows **no hydration errors**; view-source shows `ngh` attributes and `<script id="ng-state" type="application/json">` (transfer cache).

> **Pro tip:** `baseline.md` records a `ng serve` run with 0 cards in the HTML; the reason was not re-verified. Test SSR with the production build and `serve:ssr`, the setup you deploy.

#### Variations and options

Options: `outputMode: "server"`/`"static"`; `withHttpTransferCacheOptions()`, `withNoHttpTransferCache()`, `withI18nSupport()`; `ngSkipHydration` on a host (last resort); `inject(REQUEST)`/`REQUEST_CONTEXT` for cookies/headers.

**Legacy:** SSR used **Angular Universal** (`@nguniversal/express-engine`, `AppServerModule`); hydration arrived in v16; v17+ moved SSR to `@angular/ssr`; newer versions added per-route `ServerRoute`. Entry point today: `ng add @angular/ssr`.

#### Common mistakes and gotchas

**Mistake 1: `localStorage` on the server.**

```ts
lines = JSON.parse(localStorage.getItem('cart') ?? '[]');   // crashes SSR: "localStorage is not defined"
```

```ts
// Fix: signal + afterNextRender (or isPlatformBrowser, or RenderMode.Client)
lines = signal<Line[]>([]);
constructor() { afterNextRender(() => this.lines.set(JSON.parse(localStorage.getItem('cart') ?? '[]'))); }
```

| Mistake | Why / Fix |
| --- | --- |
| `<p>Rendered at {{ now }}</p>` with `now = new Date()` | Server and client text differ → mismatch/flicker. Set client-only values after hydration (`afterNextRender` → signal) |
| `<p><div>Hello</div></p>` | Parser rewrites it → `NG0500`. Valid nesting |
| SSR silently falls back to CSR (`curl` shows empty `<app-root>`) | Check server log and `security.allowedHosts` |
| `nativeElement.innerHTML = ...` | Breaks hydration of that subtree. Use bindings; `ngSkipHydration` last resort |
| "SSR makes everything faster" | Adds Node CPU; a slow API now delays the *HTML*. ShopLab keeps the 1.5 s reviews off the server with plain `@defer` |
| Server-rendering user-specific pages (cart shows empty, then changes) | `RenderMode.Client` for those routes |
| Unregistered async work (custom `setTimeout`/`fetch` finishing after "stable") | `PendingTasks.run(...)`, or use `HttpClient`/`resource` |

#### Best practices

- Choose render mode **per route** by data freshness and user-specificity; prerender whatever is the same for everyone.
- Browser-only code in `afterNextRender` or behind platform checks.
- Always `withEventReplay()`; incremental hydration for heavy below-the-fold sections.
- Test the **production SSR build** with `curl` and the console.
- Avoid `ngSkipHydration` as a habit and server-rendering slow endpoints on the critical path.

**Measure it:** fill the "Without SSR" row (`RenderMode.Client` for `/`, rebuild, three Lighthouse runs). Expect FCP and LCP to get worse.

#### Mini exercise

(1) Add `console.log(localStorage.length)` to a component constructor, see how it breaks the server, fix with `afterNextRender`. (2) Change `/` to `RenderMode.Client` and re-run the `curl` count: what number and why?

<details><summary>Solution</summary>

(1) `serve:ssr` logs show `ReferenceError: localStorage is not defined`. Fix: `constructor() { afterNextRender(() => console.log(localStorage.length)); }`.
(2) **0** matches: the server sends only the shell; cards appear after JS runs (the CSR case from 2). Revert afterwards.

</details>

---
## 5. Surrounding topics

### 5.1 Alternatives and trade-offs

| Decision | A | B | Pick |
| --- | --- | --- | --- |
| CD driver | zone.js + `Eager` | Zoneless + `OnPush` + signals | B for new code; A only while legacy cannot be fixed |
| Where to split | Lazy route | `@defer` | Route: pages/feature areas. `@defer`: parts of a page |
| Preloading | `PreloadAllModules` | Custom selective | All: small app. Custom: apps with rarely used areas |
| First render | CSR | SSR / prerender | CSR: internal tools behind login. SSR/prerender: public, SEO/LCP matters |
| Static vs dynamic HTML | `Prerender` | `Server` | Prerender when identical for everyone and rarely changes |

Also: CDK virtual scroll for thousands of rows, Web Workers for CPU-heavy work, always `@for ... track` a stable id.

### 5.2 How this connects to other milestones

| Milestone | Link |
| --- | --- |
| M1 (routing) | Lazy routes, resolvers, `withComponentInputBinding` are the data path SSR waits on |
| M2 (upgrade) | `canMatch`, standalone components (needed by `@defer`), esbuild builder (budgets, `--stats-json`) |
| M3 (signals) | Signals notify `OnPush`/zoneless; `httpResource` integrates with SSR stability and transfer cache |
| M5 (architecture/testing) | Feature boundaries keep lazy chunks separate; tests run zoneless; Playwright for behaviour |
| Capstone | Before/after tables are part of the presentation |

### 5.3 How it looks in legacy (older Angular) code

| You see | It means | Modern replacement |
| --- | --- | --- |
| `"polyfills": ["zone.js"]` / `import 'zone.js'` | Zone app | Remove once code is signal-based |
| `provideZoneChangeDetection()` (`legacy-shop`) | Zone app, explicit in v21 | `provideZonelessChangeDetection()` or nothing |
| `detectChanges()` after subscribes | Manual patching | Signals |
| `ChangeDetectionStrategy.Default` | "Check always" (deprecated in 21.2) | `OnPush`, or `Eager` if deliberate |
| `*ngIf`/`*ngFor` without `trackBy` | Slow list rebuilds | `@for (...; track item.id)` |
| `loadChildren: ... .then(m => m.XModule)` | NgModule lazy route | `Routes` array or `loadComponent` |
| `@nguniversal/*`, `AppServerModule` | Angular Universal | `@angular/ssr` + `ServerRoute` |
| `webpack-bundle-analyzer` | Old builder tools | esbuild `--stats-json` + visualizer |
| `<img src>` everywhere | No optimisation | `NgOptimizedImage` |
| `RouterModule.forRoot(routes, { preloadingStrategy })` | Module-era | `provideRouter(routes, withPreloading(...))` |

In this repo: `legacy-shop/angular.json` has `"zone.js"` in `polyfills` for `build` (~line 20) and `test` (~line 80), and `legacy-shop/src/app/app.config.ts` provides `provideZoneChangeDetection()`. Its product list does `this.productService.list(12).subscribe(...)` into fields: exactly the pattern to convert before zone.js can go (4.3, step 3).

---

## 6. Putting it together: the Optimized Catalog in ShopLab

The deliverable. Every step: **change → measure → record**.

### 6.0 What "done" looks like

- `docs/metrics/baseline.md` has a before/after table (bundle size, LCP, CLS, TBT, Lighthouse score), one row per change.
- At least one improvement is attributable to one specific technique.
- The build **fails** if a budget is exceeded.

### 6.1 Step-by-step

**Step 0: Baseline.** `cd shoplab-poc; npm run build` (copy "Initial total" + lazy chunk table), then `$env:PORT = 4200; npm run serve:ssr` and Lighthouse x3 (mobile, incognito); record medians as the **Baseline** row in `baseline.md` section 3. The POC already has every technique on, so "baseline" = "all on"; to measure a technique you **turn one off**, measure, turn it back on.

| Step | Do | Measure |
| --- | --- | --- |
| 1 `OnPush` | `npm run lint`; Angular DevTools (`npm start`) record typing, note "components checked per tick"; compare with `ProductCard` as `Eager` | checked-per-tick count |
| 2 Lazy routes | Confirm `admin`, `checkout`, `cart` lazy in `app.routes.ts` and build (admin 277.23 kB, checkout 6.31 kB, cart 2.41 kB raw) | chunk sizes |
| 3 Preloading | Swap strategies (4.4) | JS request counts after load: `NoPreloading`, `PreloadAllModules`, `SelectivePreloading` |
| 4 `@defer` | Already in `product-detail.page.ts`; render `<app-reviews>` directly | "Without `@defer`" row |
| 5 Images | Already in `product-card.ts`/`product-detail.page.ts` | "Without `priority`" row |
| 6 Zoneless | `typeof Zone === 'undefined'`; add polyfill + `provideZoneChangeDetection()`, rebuild, revert | "With `zone.js`" row |
| 7 SSR chain | `curl` checks (4.8); confirm "Prerendered 2 static routes" | "Without SSR" row |
| 8 Budgets | Verify in `angular.json`; prove failure by lowering one (4.7) | exit code 1 |
| 9 DevTools finding | `npm start`, Profiler: record typing + one navigation; write one real finding from *your* recording (e.g. "typing triggers N checks; after OnPush M") | the finding |

### 6.2 Your metrics table (template to fill)

| Step (one thing changed) | Bundle initial (raw) | Perf | LCP | CLS | TBT | Attributable technique |
| --- | --- | --- | --- | --- | --- | --- |
| Baseline (all on) | 397.12 kB |  |  |  |  | n/a |
| SSR off (`/` as `RenderMode.Client`) | 397.12 kB |  |  |  |  | SSR |
| `priority` off on first image | 397.12 kB |  |  |  |  | `NgOptimizedImage priority` |
| `@defer` off for reviews | (measure) |  |  |  |  | `@defer` |
| `zone.js` added | (measure) |  |  |  |  | zoneless |
| Admin route eager (optional) | (expect ~ +277 kB) |  |  |  |  | lazy route |

**Reading the result:** the technique with the largest delta in the metric it targets is your "attributable improvement" (SSR on/off moves FCP/LCP; `priority` moves LCP; zoneless moves the initial bundle). One sentence per row: *what changed, which number moved, why*.

### 6.3 How to verify the whole thing works

```powershell
cd shoplab-poc
npm run lint     # OnPush rule + architecture boundaries pass
npm test         # unit/component tests (Vitest) pass
npm run build    # budgets pass; "Prerendered 2 static routes"
```

In the browser at `http://localhost:4200`: `typeof Zone` → `"undefined"`; no console errors (hydration); Network shows `reviews` only on scroll; first card image has `loading=eager` + `fetchpriority=high`.

---

## 7. Debugging and troubleshooting

### 7.1 Error and symptom table

| Message / symptom | Meaning | Fix |
| --- | --- | --- |
| **`NG0100` ExpressionChangedAfterItHasBeenChecked** | Binding changed between render pass and dev re-check | No state writes during render; `computed`; writes in events/`afterNextRender` |
| Screen not updating (zoneless/OnPush) | Plain field changed without notification, or object mutated | Signal or immutable update; patch: `markForCheck()`. Inspect in DevTools → Components |
| **`NG0500`/`NG0501`/`NG0502`** hydration | Server DOM ≠ client DOM | Fix invalid nesting, client-only values, direct DOM edits; `ngSkipHydration` last resort. Compare view-source with Elements |
| **`NG0506`** not stable / SSR timeout | Something never settles | `HttpClient`/`resource`; wrap custom async in `PendingTasks.run`. See server logs |
| **`NG0505`** no hydration info in server response | HTML not from SSR (e.g. CDN serves plain `index.html`) or `ngh` stripped | Serve SSR output; look for `ngh=` in view-source |
| `ReferenceError: window/document/localStorage is not defined` (server) | Browser API in server render | `isPlatformBrowser`, `afterNextRender`, `inject(DOCUMENT)` |
| SSR returns empty `<app-root>` | Silent CSR fallback (host not allowed) or `RenderMode.Client` route | `security.allowedHosts`; route order (`**` last); `curl` + server log |
| `bundle initial exceeded maximum budget` (error) / yellow warning | Budget exceeded | 4.7 workflow; investigate warnings before they become errors |
| `@defer` chunk not separate | Component also used outside `@defer`, or not standalone | Reference only inside the block; check `ng build` lazy list |
| `@defer (on viewport)` never fires | Placeholder missing / no single root / no size | One sized root element; check Elements panel |
| NgOptimizedImage: "neither width and height nor fill" | Missing dimensions | `width`/`height` or `fill` |
| NgOptimizedImage LCP / `priority` warning | LCP image lacks `priority` | Add to that image only |
| Image larger than rendered size / preconnect warning | Wrong `sizes`/`ngSrcset` / missing `<link rel="preconnect">` | Fix `sizes`, smaller candidates / add preconnect to `index.html` |
| Lighthouse score swings | Noise | Incognito, plugged in, quiet machine, median of 3 |

### 7.2 Which panel for which question

| Question | Panel |
| --- | --- |
| What downloaded, when, how big? | Chrome **Network** (filter `JS`, Fast 4G, disable cache) |
| What blocked the main thread? | Chrome **Performance** (long tasks, red corners) |
| Which JS never ran? | Chrome **Coverage** |
| Which component is checked too often? | **Angular DevTools → Profiler** (dev build) |
| Inputs/state of a component? | Angular DevTools → Components |
| Did the server send real HTML? | `curl.exe` or view-source |
| Is it zoneless? | Console: `typeof Zone` |
| Which module made the chunk big? | `ng build --stats-json` + visualizer |

> **Pro tip:** when a screen is stale in a zoneless app, **do not** add `detectChanges()`. Ask "which value changed, and why does Angular not know?" Nearly always: it is not a signal.

---

## 8. Testing this topic

Performance is mostly verified by **measurement**, but the code changes around it should be tested.

### 8.1 What to test, and how

| Thing | How | Note |
| --- | --- | --- |
| `OnPush` + signal inputs | `fixture.componentRef.setInput('product', p)`, `await fixture.whenStable()` | `setInput` marks dirty like a real parent; plain property + `detectChanges()` can hide `OnPush` bugs |
| Zoneless behaviour | No `fakeAsync`/`tick`; `await fixture.whenStable()`; `TestBed.tick()` (as `cart.store.spec.ts`) | Zone testing is not loaded |
| `@defer` blocks | `const blocks = await fixture.getDeferBlocks(); await blocks[0].render(DeferBlockState.Complete)` | Default `Playthrough`; `DeferBlockBehavior.Manual` steps states |
| Preloading strategy | Unit test `preload` with a fake route + `load` spy | Returns `load()` only with `data.preload` |
| Image loader | Call the loader function | 400 → `-400.svg`; 1200 → `-800.svg` |
| Server-safe code | Provide `PLATFORM_ID` as `'server'` | No `localStorage` access |
| Budgets and SSR | CI: `npm run build` succeeds | The build *is* the test |
| Reviews appear on scroll | Playwright (M5) | E2E |

### 8.2 Example: preloading strategy test

```ts
// selective-preloading.spec.ts (new file; Vitest)
describe('SelectivePreloading', () => {
  const strategy = new SelectivePreloading();
  it('loads routes that opt in', () => {
    const load = vi.fn(() => of('chunk'));
    strategy.preload({ path: 'cart', data: { preload: true } }, load).subscribe();
    expect(load).toHaveBeenCalledOnce();
  });
  it('skips routes that do not opt in', () => {
    const load = vi.fn(() => of('chunk'));
    strategy.preload({ path: 'admin' }, load).subscribe();
    expect(load).not.toHaveBeenCalled();
  });
});
```

With a plain field a zoneless component test fails (`fixture.whenStable()` then assert text): **a failing zoneless test is a migration to-do item**.

---

## 9. Interview-style Q&A

1. **Default (Eager) vs `OnPush`?** Default checks the component every tick. `OnPush` only when an input changed, an event fired inside it, a signal it reads changed, or `markForCheck()` ran. In v21.2 `Default` is a deprecated alias of `Eager`.

2. **What is zone.js and why did Angular use it?** It patches async browser APIs so Angular learns "something async finished" and ticks automatically. Plain fields "just work", at the cost of bundle size, overhead and extra ticks.

3. **How do signals change change detection?** A template reading a signal becomes a reactive consumer; when it changes, only that view is marked dirty and a tick is scheduled. `OnPush` + signals needs no manual `markForCheck()`.

4. **What notifies Angular in a zoneless app?** Signal writes read in templates, `markForCheck()`, the `async` pipe, template event listeners, `ComponentRef.setInput`, view attach/detach. Plain fields changed in timers/promises are invisible.

5. **Walk through a zoneless migration.** `OnPush`-safe components; plain fields → signals (or `markForCheck()`); `NgZone.onStable` → `afterNextRender`; `provideCheckNoChangesConfig` in dev; remove `zone.js` from build and test polyfills and `package.json`; audit libraries; tests use `whenStable`; custom async via `PendingTasks`.

6. **`canActivate` vs `canMatch` for lazy routes?** `canMatch` runs before matching and prevents the chunk fetch; `canActivate` runs after load. Use `canMatch` for role-gated areas like `admin`.

7. **What does `@defer` do, and why might it not create a separate chunk?** It moves its contents into a lazy chunk rendered on a trigger, with `@placeholder`/`@loading`/`@error`. No split if the component is not standalone or is referenced elsewhere in the file outside the block.

8. **Why doesn't SSR alone make a page interactive sooner?** It delivers HTML, so content shows early, but JS must still download and **hydrate**; until then handlers are not attached (event replay buffers early events).

9. **What is hydration and what causes a mismatch?** The client reuses server DOM (via `ngh` annotations). Mismatch: client-only values (time, random, `window`) in render, direct DOM manipulation, invalid HTML nesting.

10. **`hydrate on viewport` vs plain `on viewport`?** `hydrate` blocks are server-rendered and stay inert until triggered: for cheap SEO content (related products). Plain triggers render only the placeholder on the server: for slow non-SEO content (reviews). `hydrate never` for static content.

11. **Prerender vs Server vs Client?** Prerender: build-time HTML for identical-for-everyone content. Server: per request, SEO + fresh data. Client: no server HTML; user-specific or `localStorage` pages. Then measure the choice.

12. **A budget fails in CI. What do you do?** Read the build table for the grown chunk; `ng build --stats-json` + visualizer; find the cause (new dependency, eager import of a lazy feature); lazy-load, replace or import narrowly. Raise the limit only deliberately, noted in the PR.

---

## 10. Cheat sheet

**Change detection / zoneless**

```ts
@Component({ changeDetection: ChangeDetectionStrategy.OnPush })   // always (v21.2: omit = Eager; v22 omit = OnPush, unconfirmed)
provideZonelessChangeDetection()          // explicit (v20/migration); v21 new apps: nothing to add
// angular.json: remove "zone.js" from polyfills (build AND test);  typeof Zone === 'undefined'
inject(PendingTasks).run(async () => …)   // custom async SSR must wait for
afterNextRender(() => …)                  // browser-only DOM work
```

OnPush re-checks on: input changed · event in template · signal read changed · `markForCheck()`/`async` pipe. Rules: immutable updates, state in signals, `computed`, no heavy template method calls.

**Lazy + preloading**

```ts
{ path: 'x', loadComponent: () => import('./x.page').then(m => m.XPage) }
{ path: 'admin', canMatch: [guard], loadChildren: () => import('./admin.routes').then(m => m.ADMIN_ROUTES) }
provideRouter(routes, withPreloading(PreloadAllModules | CustomStrategy))
preload(route, load) { return route.data?.['preload'] ? load() : of(null); }
```

**`@defer`**

```html
@defer (on viewport; prefetch on idle) { <app-x /> }
@placeholder (minimum 200ms) { <div class="h-32"></div> }      <!-- ONE root element, sized -->
@loading (after 100ms; minimum 500ms) { … }  @error { … }
```

Triggers: `idle` (default) · `viewport` · `interaction` · `hover` · `immediate` · `timer(5s)` · `when expr` (one-way). `prefetch on …` downloads early; `hydrate on …`/`when`/`never` = incremental hydration. Splitting needs: standalone + used **only** inside `@defer`.

**Images / budgets:** `<img [ngSrc] ngSrcset sizes width height [priority]>` or `fill` (parent positioned); `priority` only on the LCP image; `<link rel="preconnect">`. Budgets: `initial` / named `bundle` / `anyComponentStyle` with `maximumWarning` + `maximumError`; production only, raw sizes, error = exit 1.

**SSR / hydration**

```ts
provideServerRendering(withRoutes(serverRoutes))                        // app.config.server.ts
provideClientHydration(withEventReplay(), withIncrementalHydration())   // app.config.ts
{ path: 'about', renderMode: RenderMode.Prerender | Server | Client }   // first match wins, '**' last
isPlatformBrowser(inject(PLATFORM_ID))  |  afterNextRender(...)  |  inject(DOCUMENT)
```

`angular.json`: `server`, `outputMode: "server"`, `ssr.entry`, `security.allowedHosts`.

**Metrics:** LCP ≤ 2.5 s · INP ≤ 200 ms · CLS ≤ 0.1 · TBT ≤ 200 ms (lab). Protocol: production build · incognito · mobile · 3 runs · median · one change per row.

---

## 11. Self-check

### 11.1 Checklist mapped to the roadmap

**Theory**

- [ ] Explain Default vs `OnPush` and how signals change change detection (4.2)
- [ ] Explain zoneless: what notifies Angular, migration steps and pitfalls (4.3)
- [ ] Use `@defer` with triggers, placeholders and prefetching (4.5)
- [ ] Set up lazy routes/components and compare preloading strategies (4.4)
- [ ] Explain SSR, hydration, incremental hydration and prerendering/SSG (4.8)
- [ ] Use `NgOptimizedImage`, configure budgets, explain tree-shaking (4.6, 4.7)
- [ ] Use Angular DevTools and Lighthouse; explain LCP, INP, CLS (4.1)

**Feature: Optimized Catalog**

- [ ] Baseline Lighthouse + bundle size recorded in `docs/metrics/baseline.md` *before* changes
- [ ] `OnPush` on all presentational components (lint enforces)
- [ ] `admin`, `checkout`, `cart` lazy; `PreloadAllModules` compared with the custom strategy
- [ ] `@defer (on viewport)` with placeholder for reviews/recommendations
- [ ] `<img>` replaced with `NgOptimizedImage` (`priority` on first/hero image)
- [ ] Zoneless enabled and what broke fixed
- [ ] SSR + hydration, then incremental hydration, then prerendered static pages
- [ ] Budgets configured so a regression fails the build
- [ ] Profiled with Angular DevTools, **one real finding** written down

**Definition of done**

- [ ] `docs/metrics/` before/after table (bundle size, LCP, CLS, TBT, Lighthouse) per change
- [ ] At least one measurable improvement attributable to a specific technique
- [ ] Build fails if a budget is exceeded
- [ ] `m4-performance.md` written, including metrics tables
- [ ] I can explain why SSR alone doesn't make the page interactive faster, and what hydration adds
- [ ] I can explain which `@defer` variant fits slow below-the-fold data vs cheap SEO content

### 11.2 Quiz

1. A parent does `items.push(x)` and passes `items` to an `OnPush` child via plain `@Input`. The child stays stale. Why, and two fixes?
2. Zoneless: a `setTimeout` sets `this.label = 'Done'` (plain field). What happens?
3. `canActivate` or `canMatch`: which skips downloading the admin chunk for non-admins?
4. You add `priority` to all 12 card images. Effect on LCP?
5. Why is the server rendering only the reviews placeholder *good* here?

<details><summary>Answers</summary>

1. Same array reference, so no input change seen. New array (`[...items, x]`) or a signal (`items.update(...)`).
2. Stale screen: nothing notifies the scheduler. Make `label` a signal.
3. `canMatch` (runs before matching).
4. Likely worse: priority images compete. Only the LCP image. Measure.
5. The endpoint takes 1.5 s; rendering it on the server would delay the HTML.

</details>

---

## 12. Glossary and further reading

### 12.1 Glossary

| Term | Meaning |
| --- | --- |
| **AOT** | Templates compiled to JS at build time |
| **Bundle / chunk / budget** | Output JS file(s); initial vs lazy / size limit in `angular.json` that warns or fails the build |
| **Change detection (CD) / tick** | Angular updating the DOM after data changes / one run (`ApplicationRef.tick()`) |
| **Coalescing** | Merging many notifications into one tick |
| **CSR / SSR / Prerender (SSG)** | Browser builds DOM / server builds HTML per request / HTML built at build time |
| **`@defer`** | Template block that lazy-loads contents on a trigger |
| **Eager / `OnPush`** | Check on every traversal (old Default) / check only when dirty |
| **Hydration (mismatch)** | Browser adopting server DOM (client DOM would differ; `NG0500` family) |
| **Incremental hydration / event replay** | Hydrating `@defer` blocks lazily / replaying early events after hydration |
| **LCP / INP / CLS / TBT / FCP** | Main content paint / responsiveness / layout shift / lab blocking time / first paint |
| **Lab / field data** | Simulated vs real-user measurement |
| **Main thread** | Browser's single thread for JS, layout, input |
| **`markForCheck()`** | Marks a view (and ancestors) for the next tick |
| **`NgOptimizedImage` / loader** | `ngSrc` directive / function mapping `(src, width)` to a URL |
| **`PendingTasks` / stability** | Registers async work / state where none is pending so SSR serialises |
| **Preloading strategy** | Policy for background-downloading lazy chunks |
| **Raw / transfer size** | Minified vs compressed size |
| **`RenderMode`** | Per-route `Server`, `Client`, `Prerender` |
| **Transfer cache** | Server HTTP GET responses reused by the browser |
| **Tree-shaking** | Dropping unused code while bundling |
| **Zone / zoneless** | zone.js patches async APIs to trigger CD / Angular without it |

### 12.2 Further reading (optional, official docs; search by page name on angular.dev)

- **Best practices → Runtime performance**; **Guides → Zoneless**, **Change detection**
- **Templates → Deferrable views**; **Routing → Lazy-loading and Preloading**, **Route guards**
- **Guides → Server and hybrid rendering**, **Hydration**, **Incremental hydration**, **Prerendering**
- **Guides → Image optimization**; **Tools → Angular CLI → Build** (budgets, stats); **Angular DevTools**
- web.dev: **Web Vitals**, **Optimize LCP / INP / CLS**; Lighthouse performance scoring

---

*Verification summary:* code excerpts come from `shoplab-poc/` and `legacy-shop/` as they exist in this repo; v21.2 claims were checked against installed type definitions; Angular 22 claims come from third-party coverage and are marked unconfirmed. Numbers in `baseline.md` are the only measurements quoted; other numbers are labelled illustrative.
