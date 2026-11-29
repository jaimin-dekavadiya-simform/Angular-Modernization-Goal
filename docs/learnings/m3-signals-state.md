# Milestone 3: Signals & Reactive State

> **How to use this page:** a workbook. Read **Inside**, do **Try it** in the POC, write **My notes**. Budget: **~80 minutes** of the 5-hour plan (see [STUDY-PLAN.md](../STUDY-PLAN.md)).

|                |                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------ |
| **Status**     |                                                                                                              |
| **Depends on** | [M2](./m2-upgrade-path.md) (`inject()`, functional style)                                                    |
| **Roadmap**    | [ROADMAP.md → Milestone 3](../ROADMAP.md), [GOAL.md → Week 2](../GOAL.md)                                    |
| **POC code**   | [`core/cart`](../../shoplab-poc/src/app/core/cart), [`features/catalog`](../../shoplab-poc/src/app/features/catalog), [`features/auth`](../../shoplab-poc/src/app/features/auth), [`features/checkout`](../../shoplab-poc/src/app/features/checkout), [`core/live`](../../shoplab-poc/src/app/core/live) |

**Goal:** manage state with signals, and know when RxJS is still the right tool.

**One-line summary:** _a signal is a value that tells its readers when it changes; `computed` derives from signals lazily; `effect` is for side effects only; RxJS stays for time and streams; pick the lightest state container that works._

---

## 1. Signals fundamentals

### `signal`, `computed`

```ts
const count = signal(0);                 // writable
const double = computed(() => count() * 2);   // read-only, derived
count.set(2); count.update(n => n + 1);  // double() is now 6
```

**Inside**

- A signal is a **getter function + a version number**. Reading `count()` inside a reactive context (a `computed`, an `effect`, or a template) **registers a dependency** automatically (like a spreadsheet cell). Writing notifies dependents.
- Dependency graph is **dynamic**: `computed(() => flag() ? a() : b())` depends on `b` only while `flag()` is false.
- `computed` is **lazy and memoised**: it recomputes only when read _and_ a dependency changed. Equality check (`===` by default): if the result is the same value, dependents are **not** notified (this is what makes it cheap).
- **Push-pull**: a write marks dependents _dirty_ (push); values are recalculated only when someone reads (pull). No glitches (never see half-updated state).
- Updates must be **immutable** for objects/arrays: `items.update(l => [...l, x])`, not `l.push(x)` (same reference = "no change").
- Template reads are reactive: Angular re-renders only the views that read a changed signal. This is what enables zoneless + OnPush to work well (M4).

### `effect`

Runs a function when the signals it reads change. **For side effects only** (logging, `localStorage`, DOM APIs, syncing to non-signal APIs). **Never** to derive state: that is `computed`/`linkedSignal`.

**Inside:** created in an injection context (constructor/field), runs asynchronously during change detection (not synchronously on `set`), cleans up with `onCleanup`. Writing signals inside an effect is allowed (since v19) but a smell: it usually means a `computed` or `linkedSignal` was the right tool, and it can create update loops.

> **Real bug the POC taught me:** `AuthService` first persisted the session with an `effect`. A hard navigation right after login outran the effect, so the session was lost (found by the Playwright test `a customer cannot open /admin`). Fix: write-through in `setSession()` ([`auth.service.ts`](../../shoplab-poc/src/app/core/auth/auth.service.ts)). The cart still uses an effect for `localStorage` because losing a few ms of cart persistence is harmless. **Rule:** if code must have run by the time the next line executes, don't put it in an effect.

### `linkedSignal`

A **writable signal that resets itself when a source changes**. Use for "state derived from a source but also editable": selected item that resets when the list changes, page number that resets on a new search.

```ts
protected readonly page = linkedSignal({
  source: () => ({ search: this.search(), category: this.category(), sort: this.sort() }),
  computation: () => 1,
});          // page.set(3) works; changing a filter snaps it back to 1
```

Here: [`product-list.page.ts`](../../shoplab-poc/src/app/features/catalog/product-list.page.ts).

**Learn**

- [ ] Reading signals outside a reactive context vs. inside (`untracked()`)
- [ ] `computed` vs. `effect` vs. `linkedSignal`: say which for each of the following: total price, save to localStorage, "selected row resets when filter changes"
- [ ] Signal equality and why mutation breaks it

**Try it (10 min):** in the browser console of any signal-based page you cannot reach the signals, so use a unit test: [`cart.store.spec.ts`](../../shoplab-poc/src/app/core/cart/cart.store.spec.ts). Add `store.lines().push(...)` (mutation) and see `count()` not update.

**My notes**

-

---

## 2. Signal inputs, outputs, `model()` and signal queries

| API | Replaces | Notes |
| --- | --- | --- |
| `input<T>()` / `input.required<T>()` | `@Input()` | a **read-only signal**; `computed()` over it just works; required = compile error if missing |
| `output<T>()` | `@Output() + EventEmitter` | `emit(v)`; not an RxJS subject (no `pipe`); use `outputToObservable` if you need one |
| `model<T>()` | `@Input() + @Output() xChange` | writable input; enables `[(value)]` two-way binding |
| `viewChild()` / `viewChildren()` | `@ViewChild` | signal; `viewChild.required` throws if absent; value available after first render |
| `contentChild()` / `contentChildren()` | `@ContentChild` | projected content |

**Inside:** inputs are written by Angular and read as signals, so a change of `[product]` invalidates only the `computed`s/templates that read it, no `ngOnChanges` needed. Transform with `input(0, { transform: numberAttribute })`.

Where in the POC:

- `input.required` + `output` + `computed`: [`product-card.ts`](../../shoplab-poc/src/app/shared/ui/product-card.ts)
- `model()` with `[(value)]` _and_ the one-way `[value]` + `(valueChange)` form: [`quantity-stepper.ts`](../../shoplab-poc/src/app/shared/ui/quantity-stepper.ts), used in product detail (two-way) and cart (one-way, since the store is the source of truth)
- `viewChild.required` + `afterNextRender` (DOM only in the browser): `searchBox` in the list page
- Route data as inputs: `product`, `returnUrl` (via `withComponentInputBinding()`)

**Learn**

- [ ] Why `input()` values are not available in the constructor (they are set after creation) and how `computed`/`effect` solve that
- [ ] `afterNextRender` / `afterRenderEffect`: DOM access that is skipped on the server
- [ ] The schematics: `ng generate @angular/core:signal-input-migration`, `:output-migration`, `:signal-queries-migration`

**My notes**

-

---

## 3. RxJS interop and when RxJS is still right

```ts
const query = signal('');
const debounced = toSignal(toObservable(query).pipe(debounceTime(300), distinctUntilChanged()), { initialValue: '' });
```

**Inside**

- `toObservable(signal)` uses an `effect` internally, so it emits **asynchronously** and only the latest value per tick (glitch-free, but not every intermediate set).
- `toSignal(obs, { initialValue })` subscribes immediately, **unsubscribes automatically** when the injection context is destroyed, and stores the latest value. Without `initialValue` the type includes `undefined`. Errors thrown by the source are rethrown when the signal is read.
- Must be called in an injection context (or pass `{ injector }`).

**Use Signals for:** state the UI renders (synchronous current value). **Use RxJS for:** things defined by _time or sequence_: debounce/throttle, `switchMap` cancellation, retries with backoff, combining event streams, **websockets**, polling.

| Need | Tool | POC example |
| --- | --- | --- |
| UI state, derived values | signal / computed | cart totals, `page` |
| Debounce typing | RxJS operator, bridged by `toSignal` | `search` in the list page |
| Server push | Observable (teardown!) → `toSignal` | [`stock-live.service.ts`](../../shoplab-poc/src/app/core/live/stock-live.service.ts) |
| One-shot HTTP | `httpResource` / `HttpClient` | list, reviews |
| Multi-step sequence | RxJS `switchMap`/`concat` | [`order.service.ts`](../../shoplab-poc/src/app/features/checkout/order.service.ts) |

**Try it:** enable the ticker (`STOCK_TICKER=true` in `shoplab-api/.env`, restart the API), open the catalog, watch stock numbers change without any component code subscribing. Then find where the socket is disconnected (the teardown function) and explain when it runs.

**My notes**

-

---

## 4. `resource`, `rxResource` and `httpResource`

**Idea:** async data as a signal with status. A resource has a **reactive request** (a function of signals) and a **loader**; when the request's signals change, it re-loads and **cancels the in-flight one**.

```ts
products = httpResource<Paginated<Product>>(() => ({ url: `${base}/products`, params: { page: this.page(), search: this.search() } }));
// products.value()   products.isLoading()   products.error()   products.status()   products.reload()   products.hasValue()
```

| API | Loader | Use when |
| --- | --- | --- |
| `httpResource` | `HttpClient` under the hood (interceptors, SSR transfer cache, testing all work) | plain GET reads |
| `rxResource` | returns an Observable | you already have a repository/Observable ([admin page](../../shoplab-poc/src/app/features/admin/admin-products.page.ts)) |
| `resource` | returns a Promise | `fetch`, any async function |

**Inside**

- Status: `idle | loading | reloading | resolved | error | local`. `value()` keeps the **previous** value while `reloading`, which is why the grid dims instead of flashing empty ([`opacity-60` while `isLoading()`](../../shoplab-poc/src/app/features/catalog/product-list.page.ts)).
- Returning `undefined` from the request function means "don't fetch" (conditional loading).
- Resources are meant for **reads**. Writes (POST/PUT/DELETE) stay as `HttpClient` calls, then you `reload()` or bump a signal ([`AdminProductsPage.saved()`](../../shoplab-poc/src/app/features/admin/admin-products.page.ts)).
- Status of the API: `resource`/`httpResource`/`rxResource` are the newest of these APIs; check angular.dev for stability labels before betting production code on them.

**Try it:** open DevTools → Network, type "watch" quickly in the catalog search: a single request after the pause. Change category while a slow request is in flight (`?delay=3000` on the URL in `product-list.page.ts` temporarily): the old one shows as cancelled.

**My notes**

-

---

## 5. Forms: typed reactive forms and signal forms

### Typed reactive forms (stable; used for checkout)

`NonNullableFormBuilder` gives `FormControl<string>` (not `string | null`), so `form.getRawValue()` is typed and assignable to the API payload. See [`checkout.page.ts`](../../shoplab-poc/src/app/features/checkout/checkout.page.ts): nested `FormGroup`s, a **custom validator** (`notExpired`), error display only after `touched`, `markAllAsTouched()` on invalid submit.

**Inside:** validators are pure functions `(control) => errors | null`; the form recomputes `status` after each change; `valueChanges`/`statusChanges` are Observables.

### Signal-based forms (experimental in v21: the API may change)

```ts
model = signal({ email: '', password: '' });
form  = form(this.model, p => { required(p.email); email(p.email); minLength(p.password, 8); });
// template: <input [formField]="form.email"> and form.email().errors() / touched() / valid()
await submit(form, async () => { ... });   // marks touched, runs only if valid
```

**Inside:** the **model signal is the source of truth**; `form()` wraps it in a tree of field-state signals (`value`, `errors`, `touched`, `dirty`, `valid`, `disabled` …). No `FormGroup`, no `valueChanges` subscription; it composes with `computed`. See [`login.page.ts`](../../shoplab-poc/src/app/features/auth/login.page.ts).

| | Typed reactive | Signal forms |
| --- | --- | --- |
| Stability | stable | experimental |
| Source of truth | form tree | your model signal |
| Reactivity | Observables | signals |
| Ecosystem (Material etc.) | full | growing |

**My notes**

-

---

## 6. State management: service, SignalStore, classic NgRx

You build the **same cart three ways** (roadmap steps 1–3). The finished one is in the POC; the first two are shown here so you can type them.

### Step 1: `BehaviorSubject` service (the "old" way)

```ts
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly _lines$ = new BehaviorSubject<CartLine[]>([]);
  readonly lines$ = this._lines$.asObservable();
  readonly count$ = this.lines$.pipe(map(ls => ls.reduce((n, l) => n + l.quantity, 0)));
  add(p: Product) { this._lines$.next(addToLines(this._lines$.value, p)); }
}
// template: {{ (cart.count$ | async) ?? 0 }}   // async pipe per usage; remember it
```

### Step 2: signal service

```ts
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly _lines = signal<CartLine[]>([]);
  readonly lines = this._lines.asReadonly();
  readonly count = computed(() => countOf(this._lines()));
  add(p: Product) { this._lines.update(ls => addToLines(ls, p)); }
}
// template: {{ cart.count() }}   // no pipe, no subscription, no null
```

### Step 3: NgRx SignalStore (what the POC uses): [`cart.store.ts`](../../shoplab-poc/src/app/core/cart/cart.store.ts)

`withState` → `withComputed` → `withMethods` (+ `patchState`) → `withHooks`. The pure business rules live in [`cart.logic.ts`](../../shoplab-poc/src/app/core/cart/cart.logic.ts), so **all three versions share them** and are unit-tested without Angular ([`cart.logic.spec.ts`](../../shoplab-poc/src/app/core/cart/cart.logic.spec.ts), which caught a real out-of-stock bug).

### Classic NgRx Store (read, optionally build "recently viewed")

`action → reducer → state → selector`, effects for side effects, DevTools time travel. Boilerplate for one `add`: an action, a reducer case, a selector, (an effect). Pays off with many teams/features sharing complex state and the need for strict audit/replay.

### Comparison (fill the last column from experience)

| | Signal service | SignalStore | NgRx Store |
| --- | --- | --- | --- |
| Boilerplate | lowest | low | highest |
| Structure enforced | by convention | by the store's shape (state/computed/methods/hooks) | strict (actions/reducers) |
| Testability | easy (plain class) | easy | easy but more pieces |
| DevTools / time travel | none | via plugin (`@angular-architects/ngrx-toolkit`) | built-in Redux DevTools |
| Learning curve | none | small | steep |
| Use when | one feature, simple state | shared feature state, want structure + hooks | large app/team, auditability, many cross-feature events |
| **My verdict** |  |  |  |

**Migrating a `BehaviorSubject` service:** (1) add signal state next to the subject, (2) expose `computed`s, (3) switch templates from `| async` to `()`, (4) bridge any leftover Observable consumer with `toObservable`, (5) delete the subject. Don't expose the writable signal; use `asReadonly()`.

**My notes**

-

---

## Adjacent topics (a glance)

- **Immutability helpers:** the store's `patchState` copies for you; for deep trees see `immer`-style helpers (not needed here).
- **Persisting state:** `localStorage` here; IndexedDB or server cart for real shops (this API has a server cart; the POC syncs it only at checkout, see `OrderService`).
- **`untracked()`, `effect` cleanup, `afterRenderEffect`:** read the signal docs page once.
- **Custom signal equality** (`signal(v, { equal })`): for objects you mutate deliberately.

---

## Feature checklist

- [ ] Cart end to end: add, change quantity, remove, header badge, persisted across reload
- [ ] Total updates with no manual subscription anywhere in the cart code
- [ ] List loads through `httpResource`; search debounced via RxJS + `toSignal`; page resets via `linkedSignal`
- [ ] Websocket stock stream bridged with `toSignal`
- [ ] Checkout is a typed reactive form; login is a signal form
- [ ] Steps 1 and 2 of the cart typed out by hand (from section 6) and compared with the store
- [ ] No `BehaviorSubject` left for plain state in the POC (`grep -r BehaviorSubject shoplab-poc/src` is empty)

## Definition of done

- [ ] I can say which of `computed`, `effect`, `linkedSignal`, RxJS fits a given requirement
- [ ] The comparison table is filled with my own verdict
- [ ] I can explain why an `effect` was the wrong place to persist the session

## Concepts in my own words

| Concept | In my own words |
| --- | --- |
| Signal graph, lazy `computed` |  |
| `effect` and when not to use it |  |
| `linkedSignal` |  |
| `model()` |  |
| `toSignal` / `toObservable` |  |
| `httpResource` status and reload |  |
| SignalStore building blocks |  |

## Resources

- [Signals overview](https://angular.dev/guide/signals) · [linkedSignal](https://angular.dev/guide/signals/linked-signal) · [Resource](https://angular.dev/guide/signals/resource) · [RxJS interop](https://angular.dev/ecosystem/rxjs-interop)
- [Signal inputs/outputs/model](https://angular.dev/guide/components/inputs) · [Signal forms](https://angular.dev/guide/forms/signals/overview) · [Typed forms](https://angular.dev/guide/forms/typed-forms)
- [NgRx SignalStore](https://ngrx.io/guide/signals/signal-store)
