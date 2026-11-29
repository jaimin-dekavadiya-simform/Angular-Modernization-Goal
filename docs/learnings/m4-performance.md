# Milestone 4: Performance & Rendering

> **How to use this page:** a workbook. Rule of this milestone: **measure, don't guess.** Every technique below has a "Measure it" line; record numbers in [`docs/metrics/`](../metrics/baseline.md). Budget: **~70 minutes** of the 5-hour plan (see [STUDY-PLAN.md](../STUDY-PLAN.md)).

|                |                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------- |
| **Status**     |                                                                                                   |
| **Depends on** | [M3](./m3-signals-state.md) (signals drive modern change detection)                               |
| **Roadmap**    | [ROADMAP.md → Milestone 4](../ROADMAP.md), [GOAL.md → Week 3](../GOAL.md)                         |
| **POC code**   | [`app.config.ts`](../../shoplab-poc/src/app/app.config.ts), [`app.routes.ts`](../../shoplab-poc/src/app/app.routes.ts), [`app.routes.server.ts`](../../shoplab-poc/src/app/app.routes.server.ts), [`product-detail.page.ts`](../../shoplab-poc/src/app/features/catalog/product-detail.page.ts), [`product-card.ts`](../../shoplab-poc/src/app/shared/ui/product-card.ts), [`image-loader.ts`](../../shoplab-poc/src/app/core/config/image-loader.ts), [`angular.json`](../../shoplab-poc/angular.json) |
| **Metrics**    | [docs/metrics/baseline.md](../metrics/baseline.md)                                                |

**Goal:** make ShopLab measurably faster and prove it.

**One-line summary:** _ship less JavaScript (lazy + defer + budgets), run less of it (OnPush/zoneless), and show pixels sooner (SSR, hydration, image optimisation); then verify with Lighthouse._

---

## 1. Change detection: Default, OnPush, and how signals change it

**Idea:** change detection (CD) is how Angular finds out what to re-render.

**Inside**

- **Default strategy:** on every CD tick, Angular checks **every component in the tree**, top to bottom, re-evaluating every template binding. Cheap per binding, expensive for big trees.
- **Who triggers a tick (zone-based apps):** **zone.js** monkey-patches async APIs (`setTimeout`, promises, events, XHR). When any finishes, the zone tells `ApplicationRef.tick()` "something might have changed". Convenient, but it ticks even when nothing relevant changed, and costs bundle size (~15 kB) plus patched-API overhead.
- **OnPush:** a component (and its subtree) is checked only if (a) an `@Input`/`input()` reference changed, (b) an event handler fired inside it, (c) a **signal it reads in its template changed**, (d) `markForCheck()` (what `async` pipe does), or (e) it was explicitly marked.
- **Signals + templates:** a template is a **reactive consumer**. When a signal it read changes, Angular marks _just that view_ (and its ancestors up to the root, so they are visited) dirty. This is why `OnPush + signals` is the recommended default: precise, with nothing to remember.
- **Mutation trap with OnPush:** `this.items.push(x)` doesn't change the reference, so OnPush won't re-render. Immutable updates fix it (the same rule as signals).

**Measure it:** open Angular DevTools → Profiler → record while typing in search. Count components checked per tick before/after OnPush.

**Try it:** every component in the POC is `OnPush` (the lint rule `prefer-on-push-component-change-detection` enforces it: remove one `changeDetection` line and run `npm run lint`).

**My notes**

-

---

## 2. Zoneless change detection

**Idea:** run with **no zone.js**. Angular is told to re-render by explicit signals instead of by "something async happened".

**Inside:** the zoneless scheduler is notified by: signal writes read in templates, `markForCheck()`, the `async` pipe, `ComponentRef.setInput`, template event listeners, and attaching/removing views. Then it schedules a tick (coalesced with `setTimeout`/`requestAnimationFrame` race). **Anything else is invisible** to it.

**Status in this repo:** Angular 21 apps are **zoneless by default**: [`angular.json`](../../shoplab-poc/angular.json) has no `"polyfills": ["zone.js"]` and `app.config.ts` has no `provideZoneChangeDetection()`. Verify in the browser console: `typeof Zone` → `"undefined"`.

**Migration steps for an existing zone app**

1. Make everything `OnPush`-safe first (signals or immutable data, `async` pipe).
2. Replace plain fields mutated in `setTimeout`/promise callbacks with signals, or call `markForCheck()`.
3. Add `provideZonelessChangeDetection()` (on v21+ new projects need nothing); remove `zone.js` from `polyfills` (build + test configs) and from `package.json`.
4. Search for libraries that rely on zone (some animation and chart libs); test them.
5. Tests: no more `fakeAsync`/`tick` from zone; use `await fixture.whenStable()` and `TestBed.tick()` (see [`cart.store.spec.ts`](../../shoplab-poc/src/app/core/cart/cart.store.spec.ts)).
6. SSR: Angular waits for "stability" via `PendingTasks` (HTTP, `resource`s register themselves). Custom async work should use `inject(PendingTasks).run(...)`.

**Pitfalls**

- A value changes but the screen doesn't → it is a plain field changed outside Angular's knowledge. Make it a signal.
- `ExpressionChangedAfterItHasBeenChecked` becomes more likely if you write state during render; it is a design bug, not a zone bug.

**Measure it:** bundle size with and without zone.js (build with `"polyfills": ["zone.js"]` to compare initial transfer size).

**My notes**

-

---

## 3. `@defer`: deferrable views

**Idea:** wrap part of a template so its components (and their dependencies) are **split into a separate chunk** and loaded on a trigger.

```html
@defer (on viewport; prefetch on idle) {
  <app-reviews [productId]="product().id" />
} @placeholder (minimum 200ms) { <div class="h-32">Reviews load when you scroll here.</div> }
  @loading (after 100ms; minimum 500ms) { <div class="animate-pulse h-32"></div> }
  @error { <p>Reviews failed to load.</p> }
```

**Inside**

- The compiler turns the block's dependencies into a dynamic `import()`. **Condition: the deferred components must be standalone and not used outside `@defer` in the same file**, otherwise they're pulled into the main chunk anyway (check the build output: `reviews` and `related-products` appear as separate lazy chunks).
- **Triggers** (when to start loading): `on idle` (default), `on viewport`, `on interaction`, `on hover`, `on immediate`, `on timer(5s)`, `when <expression>`. **Prefetch** triggers (`prefetch on idle`) download the code earlier but render later. `on viewport` needs a **placeholder with exactly one root element** to observe.
- States: `@placeholder` (before trigger), `@loading` (while downloading; `after` avoids flicker on fast loads, `minimum` avoids flashing), `@error` (chunk failed).
- **SSR:** the server renders the **placeholder** only (viewport/interaction don't exist there). The reviews page of the POC deliberately benefits: the slow 1.5 s endpoint is never called during SSR.

**Measure it:** Network tab, throttle to "Fast 4G", load `/products/3`: the reviews chunk and `/reviews` request must **not** appear until the block is near the viewport. Resize the window very tall so the block is visible immediately: the request starts at once, which proves the trigger is the viewport.

**Try it:** change `on viewport` to `on timer(3s)` and `on interaction`; watch what changes. Then break it: import `Reviews` in the page's `imports` **and** use it outside `@defer`; watch the chunk disappear from the build output.

**My notes**

-

---

## 4. Lazy routes and preloading

- `loadComponent: () => import('./x').then(m => m.X)` / `loadChildren` split per route. Look at [`app.routes.ts`](../../shoplab-poc/src/app/app.routes.ts) and the build output: `admin-products-page` (277 kB raw, **Angular Material**) is not in the initial bundle.
- **Preloading strategies** decide when to fetch lazy chunks _after startup_:
  - default `NoPreloading`: fetch on navigation only (slow first click, smallest startup traffic)
  - `PreloadAllModules`: everything, quietly, after load (fast clicks, wasted bytes on admin)
  - **custom** ([`selective-preloading.ts`](../../shoplab-poc/src/app/core/config/selective-preloading.ts)): only routes with `data: { preload: true }` (the cart)
- Guards interplay: `canMatch` prevents the chunk fetch ([M2](./m2-upgrade-path.md)); preloading respects `canMatch` too.

**Measure it:** compare Network → JS requests after load for the three strategies.

**My notes**

-

---

## 5. SSR, hydration, incremental hydration, prerendering

| Mode ([`app.routes.server.ts`](../../shoplab-poc/src/app/app.routes.server.ts)) | HTML generated | Use for | POC |
| --- | --- | --- | --- |
| `RenderMode.Prerender` | at **build time**, static file | content that is the same for everyone | `/about`, `/not-found` |
| `RenderMode.Server` | **per request** | SEO + fresh data | `/`, `/products/:id` |
| `RenderMode.Client` | none (SPA) | user-specific, `localStorage`-dependent pages | cart, checkout, login, admin |

**Inside**

- **SSR** runs your app in Node, waits for stability, serializes the DOM. Win: first paint and crawlers get real content; cost: a Node server and server CPU.
- **Hydration:** the browser app **adopts** the server DOM instead of re-creating it (it reads `ngh` annotations on elements). No flicker, no layout shift. If your template renders different DOM on the client, you get **hydration mismatch** errors (`NG0500` family). Usual causes: reading `window`/`localStorage` during render, random/time values, invalid HTML nesting.
- **Event replay** (`withEventReplay()`): clicks made before hydration completes are recorded and replayed.
- **HTTP transfer cache:** GETs done on the server are serialized into the page and reused by the browser (no duplicate request). `httpResource` benefits automatically.
- **Incremental hydration** (`withIncrementalHydration()` + `@defer (hydrate on viewport)`): the server renders the block, the browser leaves it as **inert HTML** and downloads its code only on the trigger. Compare in [`product-detail.page.ts`](../../shoplab-poc/src/app/features/catalog/product-detail.page.ts): _related products_ use `hydrate on viewport` (cheap, useful for SEO, server-rendered); _reviews_ use plain `on viewport` (slow endpoint, kept off the server).
- **Prerender** (`outputMode: "server"` + `Prerender` routes) emits `about/index.html` at build time (build log: "Prerendered 2 static routes").
- **Server-safe code:** guard browser APIs with `isPlatformBrowser(inject(PLATFORM_ID))` or put them in `afterNextRender` ([`cart.store.ts`](../../shoplab-poc/src/app/core/cart/cart.store.ts), [`auth.service.ts`](../../shoplab-poc/src/app/core/auth/auth.service.ts)).
- **Security:** `security.allowedHosts` in `angular.json` protects against host-header SSRF. The POC allows `localhost`; without it SSR **silently falls back to client rendering** (we hit this).

**Measure it:** `curl http://localhost:4200/ | grep -c "<app-product-card"` → 12 (real HTML). `curl` the same with SSR off (`ng serve`) → 0.

**Try it:** add `localStorage.getItem(...)` directly in a component field initializer and watch the server log blow up; then fix with `afterNextRender`.

**My notes**

-

---

## 6. `NgOptimizedImage`, bundle budgets, tree-shaking

**NgOptimizedImage** (`<img [ngSrc]>`), what it does for you and how to read its warnings:

- `loading="lazy"` + `fetchpriority="auto"` by default; `priority` → eager + `fetchpriority="high"` (+ a preload hint during SSR). **Mark only the likely LCP image** (the POC: first card, detail image).
- Requires `width`/`height` (or `fill`) to reserve space → **prevents CLS**.
- Builds `srcset` from a **loader** ([`image-loader.ts`](../../shoplab-poc/src/app/core/config/image-loader.ts)): the API has 400 px and 800 px files, so the loader snaps to the nearest. `ngSrcset="400w, 800w"` + `sizes` let the browser choose.
- Dev-mode warnings: missing preconnect for the LCP origin (see `index.html`), image far larger than rendered, missing `priority`.
- Verify: `document.querySelector('img').srcset` and `.loading`/`fetchPriority` in the console.

**Budgets** ([`angular.json`](../../shoplab-poc/angular.json) → `budgets`): `initial` 450 kB warn / 600 kB **error**, per-component style, and the admin chunk. A regression **fails `ng build`** (proved by lowering the error to 300 kB: "bundle initial exceeded maximum budget", exit code 1).

**Tree-shaking:** the compiler drops unused exports _if_ they're side-effect-free and imported by name. Standalone `imports`, provider functions (`provideX`) and `providedIn: 'root'` services are all tree-shakable by design; barrel files with side effects and `import * as` are not friends.

**Learn**

- [ ] How to read `ng build` output: initial vs lazy chunks, raw vs transfer size
- [ ] Why `esbuild` source map explorer (`npx source-map-explorer dist/**/*.js`) is the next step when a budget fails

**My notes**

-

---

## 7. Profiling and Core Web Vitals

| Metric | Means | Good | Typical Angular culprit |
| --- | --- | --- | --- |
| **LCP** Largest Contentful Paint | when the main content is visible | ≤ 2.5 s | late/unprioritised hero image, client-only render |
| **INP** Interaction to Next Paint | responsiveness | ≤ 200 ms | long CD ticks, heavy handlers |
| **CLS** Cumulative Layout Shift | visual stability | ≤ 0.1 | images without dimensions, late content |
| **TBT** Total Blocking Time (lab proxy for INP) | main thread blocked | ≤ 200 ms | big bundles, hydration work |

- **Lighthouse** (DevTools tab, or `npx lighthouse <url> --view`): run on the **production build** (`npm run build && npm run serve:ssr`, port 4200) in an incognito window, 3 runs, take the median. Lab numbers vary ±5 points.
- **Angular DevTools → Profiler:** per-tick component check cost; find components checked too often.
- **Network tab throttling:** "Fast 4G" + 4× CPU slowdown shows what low-end phones see.

**Recording protocol (see [baseline.md](../metrics/baseline.md))**

1. Baseline before the change → table row. 2. Apply **one** technique. 3. Re-measure, same conditions. 4. Keep the row. A change without a row didn't happen.

**My notes**

-

---

## Adjacent topics (a glance)

- **View Transitions** (`withViewTransitions()` on the router) for animated navigation.
- **Service workers / PWA** (`@angular/pwa`): caching strategies; separate topic.
- **Web Workers** for CPU-heavy work (`ng generate web-worker`).
- **`@angular/ssr` caching/CDN:** put a CDN in front of `Server` routes with sensible `Cache-Control`.

---

## Feature checklist

- [ ] Baseline recorded in `docs/metrics/baseline.md` _before_ changes
- [ ] All presentational components `OnPush`; lint enforces it
- [ ] Routes lazy; custom preloading compared with `PreloadAllModules`
- [ ] `@defer (on viewport; prefetch on idle)` for reviews with placeholder/loading/error
- [ ] `NgOptimizedImage` with a loader; `priority` only on LCP image
- [ ] Zoneless confirmed (`typeof Zone === 'undefined'`) and nothing broke
- [ ] SSR + hydration + event replay + incremental hydration + prerendered `/about`
- [ ] Budgets fail the build when exceeded
- [ ] One real Angular DevTools finding written down

## Definition of done

- [ ] Before/after table with at least one improvement attributable to a specific technique (Lighthouse numbers filled by **you**; bundle numbers are pre-filled from real builds)
- [ ] I can explain why SSR alone doesn't make the page interactive faster, and what hydration adds
- [ ] I can explain which `@defer` variant I'd use for slow below-the-fold data vs. cheap SEO content

## Concepts in my own words

| Concept | In my own words |
| --- | --- |
| Default vs. OnPush |  |
| Zoneless: what notifies Angular |  |
| `@defer` triggers, placeholder, prefetch |  |
| Prerender vs. Server vs. Client |  |
| Hydration and mismatch |  |
| Incremental hydration |  |
| LCP / INP / CLS |  |

## Resources

- [Change detection](https://angular.dev/best-practices/runtime-performance) · [Zoneless](https://angular.dev/guide/zoneless) · [Defer](https://angular.dev/guide/templates/defer)
- [SSR](https://angular.dev/guide/ssr) · [Hydration](https://angular.dev/guide/hydration) · [Incremental hydration](https://angular.dev/guide/incremental-hydration)
- [NgOptimizedImage](https://angular.dev/guide/image-optimization) · [Budgets](https://angular.dev/tools/cli/build#configuring-size-budgets) · [web.dev vitals](https://web.dev/articles/vitals)
