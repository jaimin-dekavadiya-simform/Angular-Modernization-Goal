# Milestone 3 Guide: Signals & Reactive State

> A self-contained learning guide for **Milestone 3** of the ShopLab roadmap. It assumes you know basic JavaScript plus what your M0, M1 and M2 notes cover (components, templates, DI, routing, `HttpClient`, basic RxJS, `inject()`, standalone components). Read it top to bottom once. Then use sections 10 (cheat sheet) and 11 (self-check) for revision.

**Written for:** Angular **21.2** (the version in `shoplab-poc`: `@angular/core` 21.2.26, `@ngrx/signals` 21.1.1, `rxjs` 7.8.2). Angular **22** is the current major as of December 2026; where v22 changes the story, the text says so.
**Companion files:** [ROADMAP.md → Milestone 3](../ROADMAP.md) · [m3-signals-state.md](../learnings/m3-signals-state.md) (your workbook) · [rxjs-basics.md](../notes/rxjs-basics.md) · [httpclient.md](../notes/httpclient.md) · code in [`shoplab-poc/`](../../shoplab-poc) and [`legacy-shop/`](../../legacy-shop).

> **Version honesty box.** Facts were checked against the type definitions installed in your repo (`node_modules/@angular/*/types/*.d.ts`, v21.2.26), plus one web search for v22.
> 1. In **v21.2** `resource`, `rxResource`, `httpResource` and **signal forms** (`@angular/forms/signals`) are tagged `@experimental`. `signal`, `computed`, `effect`, `linkedSignal`, `input`, `output`, `model`, signal queries, `toSignal`, `toObservable` are stable.
> 2. Third-party coverage says signal forms and the resource APIs became **stable in v22** (June 2026). This is *likely but unconfirmed*: check the stability label on angular.dev before using them in production.
> 3. `toSignal` in v21.2 has **no** `rejectErrors` option (options: `initialValue`, `requireSync`, `injector`, `manualCleanup`, `equal`, `debugName`).
> 4. The resource option for the reactive input is **`params`** in v21.2 (old v19 previews used `request`; old articles will not compile).

---

## 1. What you will be able to do after this

1. **Create and use** `signal`, `computed`, `effect` and `linkedSignal`, and pick the right one (derive, react, or reset-on-change).
2. **Build a component API** with `input()`, `input.required()`, `output()`, `model()`, and read children with `viewChild()` / `contentChild()`.
3. **Bridge** Signals and RxJS with `toSignal` / `toObservable`, and know when RxJS is still better (debounce, websockets, cancellation).
4. **Load server data** with `httpResource` (and `rxResource` / `resource`) and show loading, error and reload states.
5. **Write forms** two ways: typed reactive forms (stable) and signal forms (experimental in v21).
6. **Compare** three state containers (service with Signals, NgRx SignalStore, classic NgRx Store) and justify a choice.
7. **Migrate** a `BehaviorSubject` service to Signals in small safe steps and remove `| async`.
8. **Deliver the ShopLab Cart**: add/remove/quantity/total/badge, persisted via an `effect`, no manual subscriptions.

---

## 2. Prerequisites and basics refresher

Skim only what you do not already know.

| Idea | What you need for M3 |
|---|---|
| **Closure** | A function that keeps access to variables from where it was created. A signal is a closure that also knows *who read it*, so it can notify them. |
| **Immutability** | Build a *new* object/array instead of editing the old one: `const b = [...a, 4]`, not `a.push(4)`. JS compares objects by reference (`===`), and a signal uses that to decide "did it change?". Mutating in place = no notification. This is the number one signal bug (4.1). |
| **Observable / BehaviorSubject** | From [rxjs-basics.md](../notes/rxjs-basics.md): an Observable is a lazy stream; you must `subscribe` and later unsubscribe. A `BehaviorSubject` holds the latest value and replays it. In M3 you replace it for *plain state*. |
| **Injection context** | `inject()` only works while Angular knows "which injector is asking": field initializers/constructors of components/services/directives, provider factories, some framework callbacks. `effect`, `toSignal`, `toObservable`, `resource`, `httpResource`, `rxResource`, `form`, `signalStore` need it (they register cleanup on `DestroyRef`). Outside it: error `NG0203`; fix by passing `{ injector }`. |
| **Template calls** | In templates you *call* signals: `{{ cart.count() }}`. The call registers the dependency. `{{ cart.count }}` prints the function (most common beginner slip). |
| **Decorators vs functions** | Old: `@Input() name`, `@Output() clicked = new EventEmitter()`, `@ViewChild('x')`. New: `name = input<string>()`, `clicked = output<void>()`, `x = viewChild<ElementRef>('x')`. They return signals, so `computed()` works over them. |

Two kinds of data (the key distinction of M3):

| Kind | Example | Has a value "right now"? | Best tool |
|---|---|---|---|
| **State** | cart lines, logged-in user, selected category | yes, always | Signal |
| **Event stream** | keystrokes, websocket messages, clicks over time | no | Observable |

**Change detection (CD)** decides *when the screen updates*:

| | Zone-based (older default) | Zoneless (default for new v21 apps) |
|---|---|---|
| Trigger | zone.js patches `setTimeout`, promises, DOM events; re-checks the app after any | Angular is told: a signal read in a template changed, an event listener ran, `markForCheck()`, `async` pipe emitted |
| Mutating a plain field | usually "just works" by accident | **screen does not update** unless a signal changed |

ShopLab is **zoneless** (see [`app.config.ts`](../../shoplab-poc/src/app/app.config.ts)) and every component is `OnPush`. A template reading `cart.count()` is registered as a consumer, so Angular knows exactly which view is stale. Key sentence: **signals tell Angular what to refresh.** (M4 goes deeper.)

---

## 3. Big picture

### 3.1 The problem and the old way

ShopLab: clicking **Add to cart** must update the **header badge**, the **cart page**, and **storage**. Without a plan you write glue for each pair, and bugs appear as stale screens or leaked subscriptions. The old way, real code in `legacy-shop`:

```ts
// legacy-shop/src/app/core/cart.service.ts  (real file in this repo)
@Injectable({ providedIn: 'root' })
export class CartService {
  private items$ = new BehaviorSubject<Product[]>([]);
  readonly items = this.items$.asObservable();
  readonly count = this.items$.pipe(map((items) => items.length));
  add(p: Product): void { this.items$.next([...this.items$.value, p]); }
}
```
```html
<!-- legacy-shop product-list.component.html -->
<h2>Products (cart: {{ cart.count | async }})</h2>
```

Pain points: `| async` everywhere, value can be `null` before first emit, manual `.subscribe()` needs manual unsubscribe, every derived value is a new pipeline, and `.value` (synchronous!) shows this is really state, not a stream.

### 3.3 Mental model: a spreadsheet

| Spreadsheet | Signals |
|---|---|
| a cell you type in | `signal(0)` (writable) |
| a formula cell `=A1*2` | `computed(() => a() * 2)` (read-only, derived) |
| "when this changes, also do something outside the sheet" | `effect(() => save(a()))` |
| drawing pixels | the template (also a consumer) |

```text
  ┌───────────────┐ set/update ┌─────────────┐
  │ lines (signal)│◄───────────│ add(), ...  │   methods change state
  └──────┬────────┘            └─────────────┘
         │ dependency edges (created when a reader calls lines())
   ┌─────┴──────────┬──────────────────┐
   ▼                ▼                  ▼
 count (computed) subtotal (computed) effect(save to localStorage)
   ▼                ▼
 header badge     cart page total        ← templates are consumers too
```

**Push-pull:** a `set` *pushes* a "maybe stale" mark to dependents (cheap); values are only *pulled* (recomputed) when read. Unread computeds never run; a computed that recomputes to an equal value (`===`) does not disturb its dependents. So the graph does minimal work and never shows half-updated state.

### 3.4 Where RxJS fits afterwards

```text
 user types ─► searchInput (signal) ─► toObservable ─► debounceTime(300) ─► toSignal ─► search (signal)
 websocket  ─► Observable (needs teardown) ───────────────────────────────► toSignal ─► stock (signal)
```

Rule for the whole milestone: **state lives in signals; time-based logic stays in RxJS; `toSignal` / `toObservable` are the doors between them.**

### 3.5 Roadmap in one table

| Roadmap topic | Section |
|---|---|
| `signal`, `computed`, `effect`, `linkedSignal` | 4.1 – 4.3 |
| Signal inputs/outputs, `model()`, signal queries | 4.4 – 4.5 |
| `toSignal` / `toObservable`; when to keep RxJS | 4.6 |
| `resource` and `httpResource` | 4.7 |
| Typed reactive forms; signal-based forms | 4.8 – 4.9 |
| State options and trade-offs | 4.10 |
| Migrating a `BehaviorSubject` service | 4.11 |
| Feature: Cart (badge, page, `httpResource` list, debounced search, typed checkout, optional NgRx) | 6 |

---

## 4. The roadmap topics

Each topic: what, why, example, how it works, real-world, mistakes, best practices, exercise.

---

### 4.1 `signal` and `computed`

#### What it is

A **signal** is a box holding a value. Read it by *calling* it (`count()`), change it with `.set()` or `.update()`. A **`computed`** is a read-only signal whose value is a formula over other signals.

#### Why you need it (ShopLab)

The cart stores lines *once*; count and subtotal are *derived*, so they can never disagree.

#### Basic example

```ts
const quantity = signal(2), price = signal(10);
const total = computed(() => quantity() * price());
total();                      // 20
quantity.set(3); total();     // 30 (recomputed on read)
quantity.update(q => q + 1);  // derive new value from old
```

`computed` tracks whatever signals it **calls** inside. `.set` marks it stale; the next read recomputes and caches.

#### How it works internally

- A signal is a graph **node**: value, a **version** that bumps on real change, and its **consumers** (computeds, effects, template views).
- While a `computed` runs, Angular sets a global "active consumer"; each signal read registers itself. So you never list dependencies by hand (unlike React).
- Dependencies are **dynamic**: `computed(() => useMetric() ? km() : miles())` depends on `miles` only while `useMetric()` is false.
- **Lazy + memoised:** unread computeds never run; unchanged dependencies return the cache.
- **Equality:** new vs old is compared with `===`-style equality; equal means no version bump and no notification.
- A `computed` is pure on-demand evaluation, not "an effect that sets a signal". It must be **pure**; writing to a signal inside it throws.

#### Real-world example: the cart's derived values

Pure rules live in plain TypeScript with no Angular, so they are easy to test ([`cart.logic.ts`](../../shoplab-poc/src/app/core/cart/cart.logic.ts)):

```ts
// core/cart/cart.logic.ts (excerpt, real file)
export function countOf(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.quantity, 0);
}
/** Money in cents to dodge 0.1 + 0.2 floating point drift. */
export function subtotalOf(lines: CartLine[]): number {
  const cents = lines.reduce((sum, l) => sum + Math.round(l.price * 100) * l.quantity, 0);
  return cents / 100;
}
```

The signal service wraps them (roadmap *step 2*):

```ts
// core/cart/cart.service.ts (step 2 sketch; the real app uses the store in step 3)
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly _lines = signal<CartLine[]>([]);          // private, writable
  readonly lines = this._lines.asReadonly();                 // public, read-only
  readonly count = computed(() => countOf(this._lines()));
  readonly subtotal = computed(() => subtotalOf(this._lines()));
  readonly isEmpty = computed(() => this._lines().length === 0);

  add(product: Product, quantity = 1) {
    this._lines.update(ls => addToLines(ls, product, quantity));  // NEW array
  }
  setQuantity(id: number, q: number) { this._lines.update(ls => setLineQuantity(ls, id, q)); }
  remove(id: number) { this.setQuantity(id, 0); }
  clear() { this._lines.set([]); }
}
```

`asReadonly()` hides `.set`/`.update`, so components cannot bypass your rules (stock limits, "quantity 0 removes the line").

#### Options

| API | What it does |
|---|---|
| `signal(v, { equal })` | custom equality (objects you replace but consider "same") |
| `.set(v)` / `.update(fn)` | replace / derive from old |
| `.asReadonly()` | hide writes (public API of a service) |
| `computed(fn, { equal })` | avoid re-notifying when result is "equal enough" |
| `untracked(() => ...)` | read a signal without registering a dependency |

```ts
// log cart size on change, but do NOT re-run when the user changes
effect(() => {
  const n = cart.count();
  const who = untracked(() => auth.user());
  analytics.track('cart-changed', { n, who: who?.email });
});
```

#### Common mistakes

| Mistake | Wrong | Fix / why |
|---|---|---|
| Mutating | `lines().push(x)` | `lines.update(ls => [...ls, x])`. Same reference = "unchanged", badge never updates. |
| No parentheses | `{{ cart.count }}` | `{{ cart.count() }}`. Prints the function, registers nothing. |
| Side effect in `computed` | `computed(() => { http.post(...).subscribe(); ... })` | A computed runs any number of times or never. Use an `effect` or a method. |
| Exposing writable | `readonly lines = signal([])` | `private _lines = signal(...)` + `lines = _lines.asReadonly()` |
| Keeping a snapshot | `const snapshot = cart.count();` (a plain number, never updates) | keep the signal or `computed(() => \`Cart (${cart.count()})\`)` |

#### Best practices

- Store the **minimum**; **derive** the rest with `computed`.
- Keep state **private**; expose `asReadonly()` and computeds; change state via **intent-named methods**.
- Update immutably. Keep `computed` bodies short and pure; move rules to plain functions.
- Avoid `signal<any>` and a second signal you sync by hand.

#### Mini exercise

Create `items = signal([{name:'Lamp', price:30, qty:1}])`, a `total` and a `names` computed. Add a second item immutably, print both. Then `items().push(...)` and explain why `total()` does not change.

<details><summary>Solution</summary>

```ts
const items = signal([{ name: 'Lamp', price: 30, qty: 1 }]);
const total = computed(() => items().reduce((s, i) => s + i.price * i.qty, 0));
const names = computed(() => items().map(i => i.name).join(', '));

items.update(l => [...l, { name: 'Desk', price: 120, qty: 1 }]);
console.log(total(), names());                       // 150 "Lamp, Desk"
items().push({ name: 'Chair', price: 50, qty: 1 });  // mutation
console.log(total());                                // still 150: the reference never changed
```
`total` is memoised against the signal's version; `push` does not bump it.
</details>

---
### 4.2 `effect`

#### What it is

An **effect** is a function Angular runs *again whenever any signal it read changes*. It is for **side effects** outside the signal graph: `localStorage`, logging, non-signal APIs, the DOM, the page title.

A computed is a formula cell. An effect is someone watching the sheet who does something in the real world when a number changes.

#### Why you need it (ShopLab)

The cart must survive a reload: whenever `lines` changes, write to `localStorage`. Another real one: [`product-detail.page.ts`](../../shoplab-poc/src/app/features/catalog/product-detail.page.ts) sets the tab title and meta description when the `product` input changes.

#### Basic example

```ts
// core/cart/cart.persistence.ts (sketch)
@Injectable({ providedIn: 'root' })
export class CartPersistence {
  private readonly cart = inject(CartService);

  constructor() {                                  // constructor = injection context
    effect(() => {
      const lines = this.cart.lines();             // reading = subscribing
      localStorage.setItem('shoplab.cart', JSON.stringify(lines));   // side effect
    });
  }
}
```

`effect` must be created in an **injection context** so it is destroyed with its owner. The first run happens *later* (next change-detection pass), not instantly. Reading `lines()` registers the dependency.

#### How it works internally

- An effect is a consumer node with a *scheduler*. A write marks it dirty and queues it. It runs **asynchronously**, never inside `.set()`. Several writes cause **one** run (batched).
- **Component effects** run during that component's change detection; **service/root effects** run before component checking in the same tick.
- Dependencies are re-collected on every run.
- Destroyed automatically with its `DestroyRef` (`{ manualCleanup: true }` opts out). `effect(onCleanup => { ...; onCleanup(() => teardown()); })` runs the cleanup before the next run and on destroy.
- Since Angular 19, **writing signals inside effects is allowed** (`allowSignalWrites` is deprecated and ignored). Allowed does not mean wise.
- In **tests**, effects do not run until you call `TestBed.tick()` (see [`cart.store.spec.ts`](../../shoplab-poc/src/app/core/cart/cart.store.spec.ts)).
- On the **server (SSR)** an effect touching `localStorage`/`window` crashes. Guard with `isPlatformBrowser(inject(PLATFORM_ID))`.

#### Real-world example (real cart store)

```ts
// core/cart/cart.store.ts (excerpt), inside withHooks({ onInit(store) { ... } })
if (!isPlatformBrowser(inject(PLATFORM_ID))) return;       // no localStorage during SSR

try {                                                       // 1) restore once
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) patchState(store, { lines: JSON.parse(raw) as CartLine[] });
} catch { /* corrupt or blocked storage: start empty */ }

effect(() => {                                              // 2) persist on every change
  const lines = store.lines();
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(lines)); }
  catch { /* ignore quota/private-mode errors */ }
});
```

Real lesson from your project: `AuthService` first persisted the session with an effect. A hard navigation right after login outran the effect and the session was lost (a Playwright test caught it). The fix was **write-through** in `setSession()` ([`auth.service.ts`](../../shoplab-poc/src/app/core/auth/auth.service.ts)).

> **Remember:** if code *must* have run by the next line, do **not** put it in an effect.

#### Variations and decision table

| API | Use |
|---|---|
| `effect(fn, { injector })` | create outside an injection context |
| `onCleanup` | undo before re-run / destroy |
| `afterNextRender(fn)` | run **once** after first render, browser only (DOM measuring, focus). Used in [`product-list.page.ts`](../../shoplab-poc/src/app/features/catalog/product-list.page.ts) for the `/` shortcut |
| `afterEveryRender` / `afterRenderEffect` | after each render, browser only |
| `untracked(fn)` | read without subscribing |

| Requirement | Tool |
|---|---|
| Total price from lines | `computed` |
| Save cart to `localStorage` on change | `effect` |
| Selected row resets when filter changes | `linkedSignal` |
| Set page title from a signal | `effect` |
| After login, navigate to `/` | plain code in the method (not an effect) |
| Fetch when a signal changes | `httpResource` / `resource` (not an effect) |

#### Common mistakes

| Mistake | Wrong | Fix |
|---|---|---|
| Deriving state in an effect | `effect(() => this.total.set(price() * qty()))` (one tick late, extra signal, loops) | `total = computed(() => this.price() * this.qty())` |
| Effect outside injection context | `onClick() { effect(...) }` (`NG0203`, and each click makes another effect) | pass `{ injector }`, but usually the design is wrong |
| Tracking too much | `effect(() => log(this.count(), this.user()))` | `log(this.count(), untracked(() => this.user()))` |
| Unguarded `window`/`localStorage` in SSR | crash | `isPlatformBrowser`, or `afterNextRender` |
| Expecting synchronous run (tests) | `store.add(p); expect(localStorage...)` | `store.add(p); TestBed.tick(); expect(...)` |

#### Best practices

- Few effects per app; ask "is this really a side effect *outside* the signals world?"
- Keep them small and idempotent; wrap storage I/O in `try/catch`.
- Avoid deriving state, fetching, navigating, and chains of effects writing signals other effects read.

#### Mini exercise

Write an effect that sets the document title to `Cart (n)` when the count changes, without crashing on the server.

<details><summary>Solution</summary>

```ts
export class App {
  protected readonly cart = inject(CartStore);
  private readonly doc = inject(DOCUMENT);        // works on the server too
  constructor() {
    effect(() => { this.doc.title = `Cart (${this.cart.count()})`; });
  }
}
```
The injected `DOCUMENT` avoids the SSR crash (Angular's `Title` service also works, as the product page does).
</details>

---

### 4.3 `linkedSignal`

#### What it is

A **`linkedSignal`** is a **writable** signal that **resets itself** to a computed value whenever its *source* signals change. You can still `.set()` it between resets. Think: a "current page" bookmark you can move freely, which snaps back to page 1 when you swap books.

#### Why you need it (ShopLab)

On the catalog the user goes to page 3, then types a search. Page 3 of the new results makes no sense; it must snap back to 1. A plain `signal(1)` stays at 3. A `computed` resets but cannot be set by **Next/Previous**.

#### Basic example

```ts
const category = signal('lamps');
const page = linkedSignal({
  source: () => category(),      // when this changes...
  computation: () => 1,          // ...page resets to this
});

page.set(3);
console.log(page());   // 3
category.set('desks');
console.log(page());   // 1
```

`source` is reactive (like a computed body); `computation` receives the new source value and returns the new state. `page` is a `WritableSignal`.

#### How it works internally

A `computed` whose value can be overwritten. After `.set()` your value wins **until the source changes**, then the computation runs again. It remembers the previous source and value, so the long form gets `previous`: `computation: (newSource, previous) => ...`. Lazy, memoised, supports `equal`.

#### Real-world example (real file)

```ts
// features/catalog/product-list.page.ts (excerpt)
protected readonly page = linkedSignal({
  source: () => ({ search: this.search(), category: this.category(), sort: this.sort() }),
  computation: () => 1,
});
```
The `httpResource` below reads `this.page()`, so a filter change resets the page *and* triggers exactly one request.

Keeping a selection if still valid:

```ts
readonly selected = linkedSignal<Product[], Product | undefined>({
  source: () => this.products(),
  computation: (list, previous) => list.find(p => p.id === previous?.value?.id) ?? list[0],
});
```

#### Forms

| Form | Use |
|---|---|
| `linkedSignal(() => expr)` | short form: a "writable computed" |
| `linkedSignal({ source, computation, equal })` | long form, `previous`, custom equality |

#### Common mistakes

| Mistake | Fix |
|---|---|
| `effect(() => { this.search(); this.page.set(1); })` (a tick late, can flicker) | `linkedSignal({ source: this.search, computation: () => 1 })` |
| Expecting `set` to survive a source change | By design it does not. If the choice must persist, use a plain `signal`. |
| Unrelated reads in `source` | Every signal read in `source` is a reset trigger. Include only what should reset it. |

#### Best practices

Use for "derived from a source but also editable": pagination, selected item, a form default following a selection. Always prefer it over `effect` + `set`. If the value must never be edited, use `computed`.

#### Mini exercise

Build `selectedSize` defaulting to the product's first size, user-changeable, reset when the product changes.

<details><summary>Solution</summary>

```ts
const product = signal({ id: 1, sizes: ['S', 'M', 'L'] });
const selectedSize = linkedSignal(() => product().sizes[0]);

selectedSize.set('L');                      // "L"
product.set({ id: 2, sizes: ['M', 'XL'] });
console.log(selectedSize());                // "M" (reset)
```
</details>

---
### 4.4 Signal inputs, outputs and `model()`

#### What it is

| API | Role | Replaces |
|---|---|---|
| `input()` | value a parent passes **down** | `@Input()` |
| `output()` | event a child sends **up** | `@Output()` + `EventEmitter` |
| `model()` | value that flows down *and* can be written back up; enables `[(value)]` | `@Input() x` + `@Output() xChange` |

#### Why you need it (ShopLab)

`ProductCard` shows any product and tells the page "user clicked Add". `QuantityStepper` shows a number, lets the user press + / −, and keeps the parent in sync.

#### Basic example

```ts
// shared/ui/product-card.ts (trimmed from the real file)
export class ProductCard {
  readonly product = input.required<Product>();       // compile error if the parent omits it
  readonly liveStock = input<number | undefined>();   // optional
  readonly addToCart = output<Product>();             // event up: addToCart.emit(product())
  protected readonly stock = computed(() => this.liveStock() ?? this.product().stock);  // replaces ngOnChanges
}
```
```html
<app-product-card [product]="p" [liveStock]="liveStock()[p.id]" (addToCart)="cart.add($event)" />
```

#### How it works internally

- `input()` is a **read-only signal**; Angular writes into it when the parent binding changes. Readers (`computed`, templates, effects) are notified. With `OnPush`, a changed input signal marks the component for check.
- A required input has no value until first bound; reading earlier throws (`NG0950`). Read inputs in `computed`, templates and effects, not the constructor body.
- `output()` is **not an RxJS subject**. Use `outputToObservable(ref)` / `outputFromObservable` from `@angular/core/rxjs-interop` for bridges.
- `model()` is a writable signal **plus** an implicit output `<name>Change`. `value.set(5)` in the child updates the child and emits `valueChange(5)`; `[(value)]="qty"` writes it to the parent's signal.

```text
parent.qty (signal) ──[value]──► child.value (model)
        ▲                                  │
        └────────(valueChange)◄── value.set(n) in child
```

#### Real-world example (real files)

```ts
// shared/ui/quantity-stepper.ts (real file, trimmed)
@Component({
  selector: 'app-quantity-stepper',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" [disabled]="value() <= min()" (click)="value.set(value() - 1)">−</button>
    <span>{{ value() }}</span>
    <button type="button" [disabled]="value() >= max()" (click)="value.set(value() + 1)">+</button>
  `,
})
export class QuantityStepper {
  readonly value = model.required<number>();
  readonly min = input(1);
  readonly max = input(99);
}
```
```html
<!-- product-detail.page.ts: TWO-WAY, the page owns a local `quantity` signal -->
<app-quantity-stepper [(value)]="quantity" [max]="product().stock" />

<!-- cart.page.ts: ONE-WAY down + event up, because the CartStore is the source of truth -->
<app-quantity-stepper [value]="line.quantity" [max]="line.stock"
                      (valueChange)="cart.setQuantity(line.productId, $event)" />
```

Why two forms? In the cart the number must pass through the store's rules (clamp to stock, remove at 0). Two-way binding would skip them.

Route data also arrives as inputs: with `withComponentInputBinding()` (see [`app.config.ts`](../../shoplab-poc/src/app/app.config.ts)) `ProductDetailPage` declares `product = input.required<Product>()`, filled by the router resolver. Query params work the same: `LoginPage` has `returnUrl = input<string>()`.

#### Options and legacy mapping

| API | Notes |
|---|---|
| `input<T>(default)` | type inferred from default |
| `input(0, { transform: numberAttribute })` | coerce attribute strings; also `booleanAttribute` |
| `input(..., { alias })` / `output({ alias })` | public name differs from field |
| `model<T>(default)` / `model.required<T>()` | two-way capable |

| Old | New |
|---|---|
| `@Input() name!: string` | `name = input.required<string>()` |
| `@Output() saved = new EventEmitter<Product>()` | `saved = output<Product>()` |
| `@Input() v; @Output() vChange` | `v = model<T>()` |
| `ngOnChanges(changes)` | `computed` / `effect` over the input |

Old decorators still work and mixing both is fine. Migrate with schematics: `ng generate @angular/core:signal-input-migration`, `:output-migration`, `:signal-queries-migration` (or `@angular/core:signals` for all). It rewrites reads (`this.name` → `this.name()`); review the diff.

#### Common mistakes

| Mistake | Fix |
|---|---|
| `this.product.set(other)` (compile error, inputs are read-only) | copy to local state: `draft = linkedSignal(() => ({ ...this.product() }))` |
| Reading a required input in the constructor (`NG0950`) | read inside `effect` / `computed` / template |
| Mutating the input object (`this.product().name = 'x'`) changes the parent's object silently | treat inputs as read-only |
| `[(value)]` where the parent must validate | use `[value]` + `(valueChange)` |
| `product.name` instead of `product().name` | call the signal |

#### Best practices

- Everything in through `input()`, everything out through `output()` (presentational pattern, M5).
- `input.required` for essential data. Derive with `computed`; do not copy an input into another signal.
- `model()` only for control-like components (steppers, toggles, selects).

#### Mini exercise

Create `RatingStars` with `max = input(5)` and `value = model(0)`; clicking a star sets `value`. Use `[(value)]="rating"` in a parent.

<details><summary>Solution</summary>

```ts
@Component({
  selector: 'app-rating-stars',
  template: `
    @for (n of stars(); track n) {
      <button type="button" [attr.aria-label]="n + ' stars'" (click)="value.set(n)">{{ n <= value() ? '★' : '☆' }}</button>
    }
  `,
})
export class RatingStars {
  readonly max = input(5);
  readonly value = model(0);
  protected readonly stars = computed(() => Array.from({ length: this.max() }, (_, i) => i + 1));
}

// parent
@Component({
  imports: [RatingStars],
  template: `<app-rating-stars [(value)]="rating" /><p>Rating: {{ rating() }}</p>`,
})
export class Demo { protected readonly rating = signal(3); }
```
</details>

---

### 4.5 Signal queries: `viewChild`, `viewChildren`, `contentChild`, `contentChildren`

#### What it is

A **query** gets a reference to something in a template (DOM element, child component, directive). The signal versions return a **signal** (replacing `@ViewChild`/`@ContentChild`).

- **View** queries: the component's *own template*.
- **Content** queries: what the parent *projected in* via `<ng-content>`.

#### Why you need it (ShopLab)

The catalog has a search box and a global `/` shortcut that must focus it, so you need a handle on the `<input>` to call `.focus()`.

#### Basic example

```ts
private readonly searchBox = viewChild.required<ElementRef<HTMLInputElement>>('searchBox');  // <input #searchBox>
constructor() { afterNextRender(() => this.searchBox().nativeElement.focus()); }   // browser only, after first render
```

`#searchBox` is a **template reference variable**. The value exists only **after render**, so DOM work goes in `afterNextRender` (never runs on the server).

#### How it works internally

After each view pass Angular refreshes the query and, if matches changed, marks the signal dirty. Reading before first render: `viewChild` gives `undefined`; `viewChild.required` **throws** (`NG0951`). A `computed` over `viewChildren(...)` stays in sync as elements appear and disappear (for example inside `@if`).

#### Real-world example

```ts
// features/catalog/product-list.page.ts (real file, trimmed)
private readonly searchBox = viewChild.required<ElementRef<HTMLInputElement>>('searchBox');

constructor() {
  afterNextRender(() => {
    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && document.activeElement !== this.searchBox().nativeElement) {
        e.preventDefault();
        this.searchBox().nativeElement.focus();
      }
    });
  });
}
```

Content query: a `Tabs` component declares `readonly tabs = contentChildren(Tab);` (a `Signal<readonly Tab[]>`) and can pair it with `linkedSignal(() => this.tabs()[0])` for the active tab.

#### API table

| API | Returns |
|---|---|
| `viewChild('ref')` / `viewChild(Cmp)` | `Signal<T \| undefined>` |
| `viewChild.required(...)` | `Signal<T>` (throws if absent when read) |
| `viewChildren(...)` | `Signal<readonly T[]>` (plain array, no `QueryList`) |
| `contentChild(...)` / `.required` / `contentChildren(Cmp, { descendants: true })` | like view; content queries see only direct children unless `descendants: true` |
| `{ read: ElementRef }` | choose what to return |

Old: `@ViewChild('x') x!: ElementRef` set in `ngAfterViewInit` → new: `x = viewChild.required<ElementRef>('x')`. `@ContentChild` + `ngAfterContentInit` → `contentChild(...)`.

#### Common mistakes

| Mistake | Fix |
|---|---|
| Reading `viewChild.required` in the constructor (`NG0951`) | `afterNextRender(() => ...)` |
| `.required` on an element inside `@if` that may be false (throws) | `viewChild<ElementRef>('box')` and handle `undefined` |
| Touching `nativeElement` during SSR | keep DOM calls in `afterNextRender` / `afterRenderEffect` |
| Manual DOM writes where a binding works | prefer `[class.x]`, `[value]`, `[attr.aria-label]` |

#### Best practices

Prefer bindings to DOM access; use queries for focus, scroll, measuring, 3rd-party widgets; pair with `afterNextRender`; `.required` only for always-present elements.

#### Mini exercise

Add a "Clear" button that empties the search box and refocuses it.

<details><summary>Solution</summary>

```ts
private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('searchBox');

protected clear(): void {
  this.searchInput.set('');                  // the [value] binding updates the input
  this.box().nativeElement.focus();          // event handler: view already rendered, safe
}
```
```html
<button type="button" (click)="clear()">Clear</button>
```
</details>

---

### 4.6 RxJS interop: `toSignal`, `toObservable`, and when to keep RxJS

#### What it is

From `@angular/core/rxjs-interop`:

- **`toSignal(observable, options)`**: Observable → signal holding its *latest* value.
- **`toObservable(signal)`**: signal → Observable that emits when it changes.

#### Why you need it (ShopLab)

1. **Debounce** the search box (wait 300 ms of silence). Debouncing is *about time*, which RxJS is built for.
2. **Live stock** from a websocket: a never-ending stream needing teardown.

Everything else should be signals; the converters let the two worlds meet.

#### Basic example

```ts
// inside a component or service (injection context)
protected readonly searchInput = signal('');                       // updates on every keystroke

protected readonly search = toSignal(                              // updates 300 ms after typing stops
  toObservable(this.searchInput).pipe(debounceTime(300), distinctUntilChanged()),
  { initialValue: '' },
);
```

`initialValue` is what `search()` returns until the first emit; without it the type is `string | undefined`.

#### How it works internally

- **`toSignal`** subscribes **immediately**, writes each emission into an internal signal, and **unsubscribes automatically** when its context is destroyed.
- If the Observable **errors**, the error is **thrown when you read the signal**. If it **completes**, the last value stays.
- Initial value options: `initialValue: x`, `requireSync: true` (Observable must emit synchronously, e.g. `BehaviorSubject`), or neither (type includes `undefined`).
- **`toObservable`** uses an **effect** under the hood feeding a `ReplaySubject(1)`: values arrive **asynchronously** and **intermediate values are coalesced** (set 1, 2, 3 in one go → subscribers see only 3).
- Both need an **injection context** (or `{ injector }`).

```text
signal ──effect──► ReplaySubject ──► (debounce, switchMap, retry...) ──► toSignal ──► signal
```

#### Real-world example (real file)

```ts
// core/live/stock-live.service.ts (trimmed)
@Injectable({ providedIn: 'root' })
export class StockLiveService {
  private readonly events$ = new Observable<StockEvent>((subscriber) => {
    if (!this.isBrowser) return;                              // nothing to connect on the server
    const socket = io(`${this.origin}/live`);
    socket.on('stock.updated', (e: StockEvent) => subscriber.next(e));
    return () => socket.disconnect();                         // TEARDOWN when the owner is destroyed
  }).pipe(scan((acc, e) => ({ ...acc, [e.productId]: e.stock }), {} as Record<number, number>));

  readonly stock = toSignal(this.events$, { initialValue: {} as Record<number, number> });
}
```
```html
<app-product-card [product]="p" [liveStock]="liveStock()[p.id]" ... />
```
No component subscribes to anything. Being `providedIn: 'root'`, the socket lives as long as the app; provide it at route level (M5) to connect only while the catalog is open.

#### When to keep RxJS

| Need | Use |
|---|---|
| UI state, derived values | signal / computed |
| Debounce / throttle typing | RxJS (`debounceTime`) → `toSignal` |
| Cancel previous request when a new one starts | `httpResource` (does it) or `switchMap` |
| Websocket / SSE / polling | Observable → `toSignal` |
| Sequence of dependent requests | RxJS ([`order.service.ts`](../../shoplab-poc/src/app/features/checkout/order.service.ts)) |
| Retry with backoff, combine streams | RxJS |
| One-shot GET for a screen | `httpResource` |
| One-shot POST/PUT/DELETE | `HttpClient` (writes are actions, not state) |

#### Options

| Option | Notes |
|---|---|
| `toSignal(obs, { initialValue })` / `{ requireSync: true }` | avoid `undefined` |
| `{ injector }` / `{ manualCleanup: true }` / `{ equal }` | outside context / no auto-unsubscribe / custom equality |
| `takeUntilDestroyed()` | operator for the rare manual `.subscribe()` |

#### Common mistakes

| Mistake | Fix |
|---|---|
| `toSignal` in a click handler (`NG0203`) | create once as a field, or pass `{ injector }` |
| `computed(() => toSignal(http.get(...)))` (new subscription per change, leaks) | `httpResource(() => \`/search?q=${this.q()}\`)` |
| Expecting `toObservable` to emit every write | it coalesces; use a `Subject` if you need every write |
| Unhandled stream error (reading the signal throws) | `toSignal(http.get(...).pipe(catchError(() => of(null))), { initialValue: null })` |
| `async` pipe and `toSignal` on the same stream | pick one; prefer `toSignal` |
| Wrapping plain state in `BehaviorSubject` + `toSignal` | the old problem with extra steps |

#### Best practices

State in signals; RxJS only where time/streams matter; bridge at the edge; always give `toSignal` an `initialValue`; put `catchError` inside the stream; avoid `.subscribe()` in components.

#### Mini exercise

Show the *debounced* term below the search box and a counter of raw keystrokes. Which two signals?

<details><summary>Solution</summary>

```ts
protected readonly searchInput = signal('');                       // raw
protected readonly search = toSignal(                              // debounced
  toObservable(this.searchInput).pipe(debounceTime(300), distinctUntilChanged()), { initialValue: '' });
protected readonly keystrokes = signal(0);

protected onSearch(e: Event) {
  this.keystrokes.update(n => n + 1);
  this.searchInput.set((e.target as HTMLInputElement).value);
}
```
```html
<p>Searching for: {{ search() }} ({{ keystrokes() }} keystrokes)</p>
```
</details>

---
### 4.7 Async data as signals: `resource`, `rxResource`, `httpResource`

> **Stability:** all three are `@experimental` in v21.2. Reportedly stable in v22. Option names have changed between versions (`request` → `params`), so pin your version and read the `d.ts`.

#### What it is

A **resource** is *async data exposed as signals*. You give it a reactive function describing **what to load** (`params`) and a way to load it; you get `value()`, `status()`, `error()`, `isLoading()` and `reload()`.

| API | Loads with |
|---|---|
| `httpResource` | `HttpClient` (easy default for GET) |
| `rxResource` | an **Observable** |
| `resource` | a **Promise** (`fetch`, any async function) |

#### Why you need it (ShopLab)

The product list depends on search, category, sort and page. On any change you must refetch, **cancel** the old request, show loading, handle errors. By hand (`HttpClient` + `switchMap` + `BehaviorSubject`s) that is ~30 lines; with `httpResource` it is one expression.

#### Basic example

```ts
protected readonly categories = httpResource<Category[]>(() => `${this.baseUrl}/categories`);
```
```html
@if (categories.hasValue()) { @for (c of categories.value(); track c.id) { <li>{{ c.name }}</li> } }
@else if (categories.error()) { <button (click)="categories.reload()">Retry</button> }
@else { <p>Loading…</p> }
```

The function is reactive (signals read inside are dependencies). `hasValue()` narrows to non-`undefined`; `reload()` repeats the request. It loads when created and is cancelled when the component is destroyed.

#### How it works internally

- A **params computed** (your function) plus a **loader**. When params yield a new value the loader runs; a still-running previous load is **aborted** (`httpResource` unsubscribes, cancelling the request). That is the `switchMap` behaviour, built in.
- Loading runs from an **effect**, so the first request goes out on the next tick.
- Returning `undefined` from the params function means "do not fetch" (`idle`).

| Status | Meaning | `value()` |
|---|---|---|
| `idle` | no valid params | `undefined` |
| `loading` | loading **new** params | `undefined` (or `defaultValue`) |
| `reloading` | same params again (`reload()`) | **previous value kept** |
| `resolved` | loaded | the data |
| `error` | failed | reading it **throws** |
| `local` | you called `set()`/`update()` | your value |

- **Reading `value()` in `error` throws** (documented in your `d.ts`). Check `error()` first or use `hasValue()` (safe in every state).
- `httpResource` goes through **`HttpClient`**: interceptors, `withFetch()`, SSR transfer cache and `HttpTestingController` all apply. It adds `headers()`, `statusCode()`, `progress()`.

#### Real-world example (real file)

```ts
// features/catalog/product-list.page.ts (trimmed)
protected readonly products = httpResource<Paginated<Product>>(() => ({
  url: `${this.baseUrl}/products`,
  params: {
    page: this.page(),
    limit: PAGE_SIZE,
    sort: this.sort(),
    ...(this.search() ? { search: this.search() } : {}),
    ...(this.category() ? { category: this.category() } : {}),
  },
}));
```
```html
@if (products.error(); as err) {
  <div role="alert">Could not load products.
    <button type="button" (click)="products.reload()">Retry</button></div>
} @else if (products.value(); as result) {
  <div [class.opacity-60]="products.isLoading()">
    @for (p of result.data; track p.id) { <app-product-card [product]="p" … /> }
  </div>
} @else {
  <p aria-busy="true">Loading products…</p>
}
```

`error()` is checked **before** `value()`, so the throwing read is never reached; the last branch covers the first load.

**Behaviour to test yourself:** per the `d.ts`, when *params change* the status is `loading` and `value()` is `undefined`, while `reload()` keeps the old value. So the dimming only shows if the grid stays rendered, which depends on your version. To keep the old page visible while the next loads:

```ts
protected readonly lastResult = linkedSignal<Paginated<Product> | undefined, Paginated<Product> | undefined>({
  source: () => this.products.hasValue() ? this.products.value() : undefined,
  computation: (value, previous) => value ?? previous?.value,
});
```

Same pattern: [`reviews.ts`](../../shoplab-poc/src/app/features/catalog/reviews.ts), [`related-products.ts`](../../shoplab-poc/src/app/features/catalog/related-products.ts). The admin page uses `rxResource` because its repository returns Observables ([`admin-products.page.ts`](../../shoplab-poc/src/app/features/admin/admin-products.page.ts)):

```ts
private readonly version = signal(0);                       // bump after a write to reload
protected readonly products = rxResource({
  params: () => this.version(),
  stream: () => this.repository.list({ limit: 50, sort: 'newest' }),
});
// after create/update/delete:  this.version.update(v => v + 1);
```

#### Options

| API | Use |
|---|---|
| `httpResource<T>(() => ({ url, method, params, headers, body, ... }))` | custom request. `url` must **not** include query params; use `params` |
| `httpResource.text/.blob/.arrayBuffer` | non-JSON |
| `{ parse }` / `{ defaultValue }` | validate response / `value()` never `undefined` |
| `rxResource({ params, stream })` | Observable source |
| `resource({ params, loader })` | Promise; use the `abortSignal` argument |
| `.reload()` / `.set(v)` / `.update(fn)` / `.destroy()` | refetch / local value (optimistic UI, status `local`) / cancel |


| Situation | Choose |
|---|---|
| Screen data depends on signals | `httpResource` |
| Existing Observable service | `rxResource` |
| Non-HTTP async source | `resource` |
| Writes (POST/PUT/DELETE), sequences | `HttpClient` + RxJS ([`order.service.ts`](../../shoplab-poc/src/app/features/checkout/order.service.ts)), then `reload()` or bump a version signal |
| `retry` / `debounceTime` on the request | RxJS, or debounce the *params* (4.6 pattern) |

#### Common mistakes

| Mistake | Fix |
|---|---|
| `{{ products.value().data.length }}` while in `error` (throws) | `@if (products.hasValue()) { ... }` |
| Using a resource for writes (re-runs on params change, duplicates) | `HttpClient` in a method |
| `url: \`/products?page=${this.page()}\`` | `url: '/products', params: { page: this.page() }` |
| `httpResource(() => \`/users/${this.id()}\`)` fetches `/users/undefined` | `this.id() ? \`/users/${this.id()}\` : undefined` |
| Old names from blogs (`request`, `loader` on `httpResource`) | v21.2: `params`; `rxResource` takes `stream` |
| Expecting `reload()` to flip status immediately | `reloading` begins when the request is actually made |

#### Best practices

- Reads → resource; writes → methods + `HttpClient`, then `reload()` or bump a version signal.
- Render all four states: loading, error (with retry), empty, data.
- Debounce the *input signal*, not the resource.
- Use `params` rather than string-concatenating user input into URLs.

#### Mini exercise

Add a **Reload** button to `Reviews`, disabled while loading, and show the HTTP status code.

<details><summary>Solution</summary>

```html
<button type="button" (click)="reviews.reload()" [disabled]="reviews.isLoading()">Reload</button>
<small>HTTP {{ reviews.statusCode() }}</small>
```
`isLoading()` is true for `loading` and `reloading`. `statusCode()` exists on `HttpResourceRef` (undefined until a response arrives).
</details>

---

### 4.8 Typed reactive forms

> Your M1 notes covered reactive forms. This focuses on the **typed** part (stable since Angular 14).

#### What it is

A **reactive form** is defined in TypeScript (`FormGroup`, `FormControl`, `FormArray`), not in the template. **Typed** means each control knows its value type, so `form.value` / `getRawValue()` are compiler-checked.

#### Why you need it (ShopLab)

Checkout has nested groups (shipping, payment), custom rules (card not expired), and must send a payload matching `CheckoutPayload`. You want a compile error, not an API 400, when a field is renamed.

#### Basic example

```ts
private readonly fb = inject(NonNullableFormBuilder);
readonly form = this.fb.group({ email: ['', [Validators.required, Validators.email]] });

submit() {
  if (this.form.invalid) { this.form.markAllAsTouched(); return; }
  const { email } = this.form.getRawValue();   // string, not string | null
}
```
```html
<form [formGroup]="form" (ngSubmit)="submit()" novalidate>
  <input formControlName="email" aria-label="Email" />
  @if (form.controls.email.touched && form.controls.email.invalid) { <span role="alert">Invalid email</span> }
</form>
```

- `NonNullableFormBuilder`: `reset()` returns to the initial value (`''`), not `null`. `['', [validators]]` = `[initialValue, validators]`.
- `[formGroup]` + `formControlName` need `ReactiveFormsModule` in `imports`; `form.controls.email` is typed.
- `getRawValue()` includes **disabled** controls; `form.value` is `Partial` and skips them. Prefer `getRawValue()` for payloads.

#### How it works internally

- Each control holds `value`, `status` (`VALID`/`INVALID`/`PENDING`/`DISABLED`) and flags (`touched`, `dirty`). A **validator** is a pure function `(control) => errors | null`. After each change Angular re-runs validators, **bubbles status up** to parents, and emits on `valueChanges`/`statusChanges` (Observables).
- A **ControlValueAccessor** (`DefaultValueAccessor`) copies DOM events into the control and control values back to the DOM.
- Types are inferred from `group(...)`. `FormRecord` is for dynamic keys; `FormArray` for lists.
- It is **not signal-based**. In a zoneless `OnPush` component events still mark the view, but anything derived from `valueChanges` outside events needs `toSignal(form.valueChanges)`.

#### Real-world example (real file)

```ts
// features/checkout/checkout.page.ts (trimmed)
/** "MM/YY" must not be in the past. Returns null when valid. */
export function notExpired(control: AbstractControl<string>): ValidationErrors | null {
  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(control.value);
  if (!match) return null;                              // the pattern validator reports format problems
  const expiresAtEndOfMonth = new Date(2000 + Number(match[2]), Number(match[1]), 1);
  return expiresAtEndOfMonth > new Date() ? null : { expired: true };
}

readonly form = this.fb.group({
  shippingAddress: this.fb.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    // ... line1, line2, city, postalCode, country
  }),
  payment: this.fb.group({
    cardNumber: ['', [Validators.required, Validators.pattern(/^\d{16}$/)]],
    expiry: ['', [Validators.required, Validators.pattern(/^(0[1-9]|1[0-2])\/\d{2}$/), notExpired]],
    cvc: ['', [Validators.required, Validators.pattern(/^\d{3,4}$/)]],
  }),
});

protected submit(): void {
  if (this.form.invalid) { this.form.markAllAsTouched(); return; }   // reveal all errors
  const payload: CheckoutPayload = this.form.getRawValue();          // typed, matches the API
  ...
}
```

The page mixes worlds correctly: form state in the form tree, **UI flags as signals** (`submitting`, `serverError`, `confirmation`), cart data from the store.

#### Options

| Feature | Notes |
|---|---|
| `NonNullableFormBuilder` / `new FormControl('', { nonNullable: true })` | no `null` surprises |
| `FormGroup`, `FormArray`, `FormRecord` | fixed shape / list / dynamic keys |
| Custom + group-level validators | cross-field rules (password match) |
| Async validators | Observable/Promise; status `PENDING` |
| `updateOn: 'blur' \| 'submit'` | validate less often |
| `toSignal(form.valueChanges, { initialValue: form.getRawValue() })` | signal land |

| | Template-driven (`ngModel`, legacy) | Reactive |
|---|---|---|
| Defined in | HTML | TypeScript |
| Typing | none | full |
| Testing | harder | easy, no DOM |
| Use | tiny prototypes | **default for real apps** |

#### Common mistakes

| Mistake | Fix |
|---|---|
| `const p: CheckoutPayload = this.form.value` (Partial, skips disabled) | `getRawValue()` |
| `FormBuilder` gives `string \| null` everywhere | inject `NonNullableFormBuilder` |
| Errors shown immediately | gate on `touched \|\| dirty`; `markAllAsTouched()` on invalid submit |
| Forgot `ReactiveFormsModule` (NG8002 "Can't bind to 'formGroup'") | add to component `imports` |
| Missing `novalidate` | browser validation competes with yours |
| Validator returns `true`/`false` | return `null` (valid) or `{ expired: true }` |

#### Best practices

Type everything; keep the definition in one place; write validators as pure functions and unit test them; mirror server rules but also handle server errors (checkout maps 400/402/409); *form* for field values, *signals* for UI flags.

#### Mini exercise

Add a cross-field validator: `password` and `confirm` must match.

<details><summary>Solution</summary>

```ts
export function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  return group.get('password')?.value === group.get('confirm')?.value ? null : { mismatch: true };
}

readonly form = this.fb.group(
  { password: ['', [Validators.required, Validators.minLength(8)]], confirm: [''] },
  { validators: passwordsMatch },
);
```
```html
@if (form.hasError('mismatch') && form.controls.confirm.touched) { <span role="alert">Passwords do not match.</span> }
```
The error lives on the **group**, so use `form.hasError('mismatch')`.
</details>

---
### 4.9 Signal-based forms

> **Stability:** `@angular/forms/signals` is `@experimental 21.0.0` in v21.2, so the API may change. Reportedly stable in v22 (unconfirmed). Names moved during the preview: the binding directive was `[field]` early on and is **`[formField]`** in 21.2. Use it in low-risk screens; keep checkout on typed reactive forms, as the roadmap suggests.

#### What it is

A **signal form** wraps a plain **model signal** (your data) in a tree of **field state signals** (`value`, `errors`, `touched`, `valid`...). The model is the single source of truth: no `FormGroup`, no `valueChanges`.

#### Why you need it (ShopLab)

The login form has two fields and simple rules. "Is the form valid?", "show error after touched", "disable the button while invalid" become plain signal reads that compose with `computed`.

#### Basic example

```ts
import { FormField, email, form, minLength, required } from '@angular/forms/signals';   // component: imports: [FormField]

private readonly model = signal({ email: '', password: '' });
protected readonly loginForm = form(this.model, (path) => {
  required(path.email); email(path.email);
  required(path.password); minLength(path.password, 8);
});
```
```html
<input type="email" [formField]="loginForm.email" />
@if (loginForm.email().touched() && loginForm.email().invalid()) { <span role="alert">Enter a valid email.</span> }
<button type="submit" [disabled]="loginForm().invalid()">Sign in</button>
```

- `model` is an ordinary signal and *is* the data. `form(model, schemaFn)` returns a **field tree** mirroring it.
- `loginForm.email` is a **field**; calling it, `loginForm.email()`, gives its **state** signals: `value()`, `errors()`, `touched()`, `dirty()`, `valid()`, `invalid()`... `loginForm()` is the whole form.
- `[formField]` (directive `FormField`) binds an input both ways.

#### How it works internally

- `form()` lazily builds a tree of field nodes over the model signal. Each node's `value` is derived from and **writes back to** the model (it "does not maintain its own copy of the data"). `loginForm.email().value.set('a')` and `model.update(...)` hit the same state.
- Validators are logic functions in the schema; `errors()` is a `computed`. `valid`/`invalid` combine own and children's errors.
- All signals, so only the changed error message re-renders: no `valueChanges`, no `markForCheck`.

#### Real-world example (real file)

```ts
// features/auth/login.page.ts (trimmed)
private readonly model = signal<LoginModel>({ email: '', password: '' });
protected readonly loginForm = form(this.model, (path) => {
  required(path.email); email(path.email);
  required(path.password); minLength(path.password, 8);
});

protected async onSubmit(event: Event): Promise<void> {
  event.preventDefault();
  this.error.set(null);
  // submit() marks every field touched and runs the action ONLY if the form is valid.
  await submit(this.loginForm, async () => {
    const { email, password } = this.model();
    try {
      await firstValueFrom(this.auth.login(email, password));
      await this.router.navigateByUrl(this.returnUrl() || '/');
    } catch (err) {
      this.error.set(err instanceof HttpErrorResponse && err.status === 401
        ? 'Wrong email or password.' : 'Could not sign in. Is the API running?');
    }
  });
}
```

`returnUrl` is a route-bound `input()` (4.4). `firstValueFrom` turns the one-shot login Observable into a Promise.

#### API surface (`@angular/forms/signals`, 21.2)

| API | Use |
|---|---|
| `form(model, schema?, options?)` | create the form |
| `required`, `email`, `min`, `max`, `minLength`, `maxLength`, `pattern` | built-in validators on a path |
| `validate`, `validateAsync`, `validateHttp`, `validateTree` | custom / async / cross-field |
| `disabled`, `readonly`, `hidden` | conditional state |
| `debounce(path, ms \| 'blur')` | delay writing to the model |
| `apply`, `applyEach`, `applyWhen`, `schema` | reusable schemas, arrays, conditionals |
| `submit(form, action)` | runs action when valid; marks touched |

| | Typed reactive forms | Signal forms |
|---|---|---|
| Stability (v21.2) | **stable** | **experimental** |
| Source of truth | form tree (copy of data) | **your model signal** |
| Reactivity | Observables | signals |
| Legacy code you will meet | **everywhere** | rare |
| Pick when | production forms, big ecosystem needs | new simple/medium forms; revisit when stable |

#### Common mistakes

| Mistake | Fix |
|---|---|
| `loginForm.email.touched()` (the field is a function, not its state) | `loginForm.email().touched()` |
| Copying the model and editing the copy | pass a `signal(...)` you own; read back with `this.model()` |
| Old preview names `[field]` / `Field` | 21.2: `FormField` and `[formField]` |
| Forgot `imports: [FormField]` (NG8002) | add it |
| Betting a long-lived codebase on experimental API | isolate form code in a small component so a rename is a one-file change |

#### Best practices

Model as a plain interface with every field initialised; validation in the schema, submit logic in `submit()`; low-risk forms until stable; never mix a `FormGroup` and a signal form for the *same* data.

#### Mini exercise

Signal form for a **review** (`rating` 1–5, `comment` min 10 chars); button disabled until valid; log the model on submit.

<details><summary>Solution</summary>

```ts
interface ReviewModel { rating: number; comment: string }

private readonly model = signal<ReviewModel>({ rating: 5, comment: '' });
protected readonly reviewForm = form(this.model, (p) => {
  min(p.rating, 1); max(p.rating, 5);
  required(p.comment); minLength(p.comment, 10);
});

protected async send() {
  await submit(this.reviewForm, async () => { console.log(this.model()); });
}
```
```html
<input type="number" [formField]="reviewForm.rating" />
<textarea [formField]="reviewForm.comment"></textarea>
<button type="button" (click)="send()" [disabled]="reviewForm().invalid()">Send</button>
```
(`min`/`max` come from `@angular/forms/signals`.)
</details>

---

### 4.10 State management options: service with Signals, NgRx SignalStore, classic NgRx Store

#### What it is

**State management** = *where shared data lives and how it may change*. Three answers:

| Option | Idea |
|---|---|
| **Service with Signals** | plain `@Injectable` holding `signal`s/`computed`s and methods |
| **NgRx SignalStore** (`@ngrx/signals`) | the same idea with a *standard shape* from composable features (`withState`, `withComputed`, `withMethods`, `withHooks`) |
| **Classic NgRx Store** (`@ngrx/store`) | Redux: change only by dispatching **actions**, handled by **reducers**, read via **selectors**, side effects in **effects** |

Analogy: (1) shared notebook on the kitchen table; (2) same notebook with printed sections; (3) a bank, where every change is a signed form and there is a replayable ledger.

#### Why you need it (ShopLab)

The cart is read by the header badge, cart page, product detail (add), product list (add) and checkout (read + clear), and must persist. How much structure does that deserve?

#### The same cart, three ways

All three reuse the framework-free [`cart.logic.ts`](../../shoplab-poc/src/app/core/cart/cart.logic.ts).

**(1) Service with Signals** (roadmap step 2): see 4.1.

**(2) NgRx SignalStore** (roadmap step 3, real file [`cart.store.ts`](../../shoplab-poc/src/app/core/cart/cart.store.ts)):

```ts
export const CartStore = signalStore(
  { providedIn: 'root' },
  withState<CartState>({ lines: [] }),                           // one signal per property
  withComputed(({ lines }) => ({
    count: computed(() => countOf(lines())),
    subtotal: computed(() => subtotalOf(lines())),
    isEmpty: computed(() => lines().length === 0),
  })),
  withMethods((store) => ({                                       // the ONLY way to change state
    add(product: Product, quantity = 1): void {
      patchState(store, (s) => ({ lines: addToLines(s.lines, product, quantity) }));
    },
    setQuantity(productId: number, quantity: number): void {
      patchState(store, (s) => ({ lines: setLineQuantity(s.lines, productId, quantity) }));
    },
    remove(productId: number): void { patchState(store, (s) => ({ lines: setLineQuantity(s.lines, productId, 0) })); },
    clear(): void { patchState(store, { lines: [] }); },
  })),
  withHooks({
    onInit(store) { /* restore from localStorage, then effect() to persist (see 4.2) */ },
  }),
);
```
Use it like a service: `protected readonly cart = inject(CartStore);` then `cart.count()`, `cart.add(p)`.

**(3) Classic NgRx Store** (optional demo, *not installed* in `shoplab-poc`; `ng add @ngrx/store`). "Recently viewed":

```ts
const RecentActions = createActionGroup({ source: 'Recent', events: { 'Product Viewed': props<{ product: Product }>() } });
const recentFeature = createFeature({
  name: 'recent',
  reducer: createReducer({ items: [] as Product[] },
    on(RecentActions.productViewed, (s, { product }) => ({ items: [product, ...s.items.filter(p => p.id !== product.id)].slice(0, 5) }))),
});   // generates recentFeature.selectItems
// app.config: provideStore(), provideState(recentFeature), provideStoreDevtools({ maxAge: 25 })
// component: recent = inject(Store).selectSignal(recentFeature.selectItems);  dispatch(RecentActions.productViewed({ product }))
```

One "add" here costs an action, a reducer case, a selector, plus an optional effect. That is the **boilerplate** the roadmap wants you to *feel*.

#### How it works internally

- **Service:** a singleton class (`providedIn: 'root'`); changes are method calls; the only framework is the signal graph.
- **SignalStore:** `signalStore(...features)` returns an injectable class; each `with*` feature adds members:
  - `withState` makes each top-level property a **signal**; `withComputed` adds computeds; `withMethods` adds methods; `withProps` adds arbitrary members; `withHooks` adds `onInit`/`onDestroy`, run in an **injection context** (why `effect()` and `inject()` work there).
  - `patchState(store, partialOrUpdater)` shallow-merges **immutably**. Only **top-level** properties become signals, so keep slices flat.
  - Extras (all in your `@ngrx/signals` 21.1.1): `rxMethod` (RxJS pipelines, e.g. debounced search), `withEntities` (normalised collections), `signalStoreFeature` (reusable features), `signalMethod`.
- **Classic Store:** one immutable state tree (a `BehaviorSubject` underneath). `dispatch(action)` goes through pure reducers `(state, action) => newState`; selectors are memoised readers; `@ngrx/effects` handle side effects; DevTools records every action for time travel. Every change is a *named event*, which is the value proposition.

#### Real-world example: choosing for ShopLab

| Piece of state | Where | Why |
|---|---|---|
| Active category, search text, page | signals **in the page component** | local, short-lived |
| Auth session | **service with Signals** (`AuthService`) | tiny, one owner, needs write-through |
| Cart lines + totals + persistence | **SignalStore** (`CartStore`) | shared by 5 screens; fixed shape and hooks |
| Server data for a screen | **resource** (`httpResource`) | a cache of a read, not app state |
| Live stock | service exposing a `toSignal` | stream-fed |
| "Recently viewed" (demo) | classic NgRx Store | learn the boilerplate |

> **Rule of thumb:** *use the lightest container that works.* Local → component signals. A few screens → signal service. Shared feature state wanting structure, hooks, entities → SignalStore. Large app, many teams, audit trail/replay/time travel → classic NgRx.

#### Comparison table

| | Service + Signals | NgRx SignalStore | NgRx Store (classic) |
|---|---|---|---|
| **Boilerplate** | lowest | low | highest |
| **Structure enforced** | convention only | by store shape | strictly (one-way events) |
| **Change tracking** | none | none built in | every action recorded |
| **Testability** | easy (plain class) | easy (inject; pure logic extracted) | easy per piece, more pieces to wire |
| **DevTools / time travel** | none | via third-party plugin | **built in** |
| **Learning curve** | none | small | steep |
| **Side effects** | `effect`, methods, RxJS | hooks, `rxMethod` | `@ngrx/effects` |
| **Signals integration** | native | native | `selectSignal` bridges |
| **Scale it suits** | one feature | feature state, medium apps | large apps/teams |

Others you may see: component-level stores (`signalStore` in a component's `providers`), `ComponentStore` (older, superseded), Akita/NGXS (legacy), TanStack Query (server-state cache; overlaps with resources).

#### Common mistakes

| Mistake | Fix |
|---|---|
| Everything in a global store (page-local `searchInput` couples unrelated screens) | keep local state in the component |
| Mutating: `patchState(store, s => { s.lines.push(line); return s; })` (same reference) | `patchState(store, s => ({ lines: [...s.lines, line] }))` |
| Exposing writable state in a plain service | `asReadonly()` (SignalStore protects state by default) |
| Nested state, shallow merge: `patchState(store, { filters: { search: 'x' } })` drops `sort` | `patchState(store, s => ({ filters: { ...s.filters, search: 'x' } }))` |
| `effect()` inside `withMethods` (outside injection context) | create it in `withHooks.onInit` or pass an injector |
| Classic NgRx "because enterprise" for a 3-screen app | you pay boilerplate on every change for benefits you may never use |
| Business rules in the store class | pure functions (`cart.logic.ts`); this caught a real out-of-stock bug in a plain unit test |

#### Best practices

One source of truth, derive the rest; thin store shell over pure rules; methods named for intent (`add`, `checkout`), not setters; `isPlatformBrowser` around storage; persist via hook + effect (or write-through if it *must* be immediate); do not mix two store libraries for one feature.

#### Mini exercise

Add `couponCode` and `discountPercent` to the cart store; `total = subtotal * (1 - discount/100)` rounded to cents. Which parts: state, computed, method?

<details><summary>Solution</summary>

```ts
interface CartState { lines: CartLine[]; discountPercent: number; couponCode: string | null }

signalStore(
  { providedIn: 'root' },
  withState<CartState>({ lines: [], discountPercent: 0, couponCode: null }),
  withComputed(({ lines, discountPercent }) => {
    const subtotal = computed(() => subtotalOf(lines()));
    return {
      subtotal,
      total: computed(() => Math.round(subtotal() * (100 - discountPercent())) / 100),
    };
  }),
  withMethods((store) => ({
    applyCoupon(code: string, percent: number) { patchState(store, { couponCode: code, discountPercent: percent }); },
    clearCoupon() { patchState(store, { couponCode: null, discountPercent: 0 }); },
  })),
);
```
State: two properties. Computed: `total`. Methods: apply/clear. Better: put `applyDiscount` in `cart.logic.ts` and unit test it.
</details>

---
### 4.11 Migrating a `BehaviorSubject` service to Signals

#### What it is

A step-by-step refactor of a service that keeps plain state in a `BehaviorSubject` so it keeps it in a `signal`, without breaking its users.

#### Why you need it (ShopLab)

Your repo has the "before" for real: [`legacy-shop/src/app/core/cart.service.ts`](../../legacy-shop/src/app/core/cart.service.ts) (and `auth.service.ts`), used as `{{ cart.count | async }}`. Roadmap definition of done: *no `BehaviorSubject` left for plain state in the cart.*

#### Before → after

```ts
// BEFORE: legacy-shop/src/app/core/cart.service.ts (real)
@Injectable({ providedIn: 'root' })
export class CartService {
  private items$ = new BehaviorSubject<Product[]>([]);
  readonly items = this.items$.asObservable();
  readonly count = this.items$.pipe(map((items) => items.length));
  add(p: Product): void { this.items$.next([...this.items$.value, p]); }
  clear(): void { this.items$.next([]); }
}
```
```ts
// AFTER
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly _items = signal<Product[]>([]);
  readonly items = this._items.asReadonly();
  readonly count = computed(() => this._items().length);
  add(p: Product): void { this._items.update(items => [...items, p]); }
  clear(): void { this._items.set([]); }
}
```
```html
<!-- BEFORE --> <h2>Products (cart: {{ cart.count | async }})</h2>
<!-- AFTER  --> <h2>Products (cart: {{ cart.count() }})</h2>
```

#### The safe procedure

1. **Tests first** on the public API (`add`, `clear`, count); they must pass before *and* after.
2. **Add the signal next to the subject**; methods update **both** (temporary).
3. **Expose `computed`s** for every `map`/`combineLatest` pipe.
4. **Switch consumers one at a time**: `x | async` → `x()`; `.subscribe` → read the signal (or `toSignal`); `subject.value` → `signal()`.
5. **Bridge stragglers** that must stay RxJS: `items$ = toObservable(this.items)` (async and coalesced, see 4.6).
6. **Delete the subject**; run tests and `grep -r BehaviorSubject src` (the roadmap's check).
7. **Hide writes**: `asReadonly()`, mutations only in methods.

#### Why each translation is valid

| RxJS pattern | Signal equivalent |
|---|---|
| `new BehaviorSubject(x)` | `signal(x)` |
| `.next(v)` / `.value` | `.set(v)` / `signal()` |
| `.next(f(subject.value))` | `.update(f)` |
| `.pipe(map(f))` / `combineLatest([a$, b$])` | `computed(() => f(a(), b()))` |
| `distinctUntilChanged()` | built in (equality) |
| `shareReplay(1)` | not needed (a signal is a shared cached value) |
| `async` pipe | call `()` in the template |
| `.subscribe(...)` for side effects | `effect()` |
| `switchMap` + HTTP on param change | `httpResource` |
| `debounceTime`, `throttleTime`, `retry` | **keep RxJS** (bridge with `toSignal`) |

Differences to respect:
- A `BehaviorSubject` notifies **synchronously** on every `next`; signal consumers (`effect`, `toObservable`) see values **later and coalesced**. Code needing every intermediate emission needs a real stream.
- Subjects can `error`/`complete`; signals cannot. Model failure as data (a `status` signal).
- Pushing the *same reference* to a subject notifies; a signal does not.

#### Real-world path

```text
legacy-shop CartService (BehaviorSubject)        ← old way, real code
   → shoplab-poc step 2: signal service          ← 4.1 sketch
   → shoplab-poc step 3: CartStore (SignalStore) ← real file the app runs
```
Migrate `AuthService` the same way; the real [`auth.service.ts`](../../shoplab-poc/src/app/core/auth/auth.service.ts) holds `session = signal(...)` plus computeds `user`, `token`, `isLoggedIn`, `isAdmin`.

| Situation | Approach |
|---|---|
| Subject used only by templates | straight swap |
| Third-party code expects Observables | keep a `toObservable(signal)` facade |
| Subject used as an **event bus** (`Subject<void>` refresh) | a *stream*, not state: keep it, or use a version signal a resource reads |
| `ReplaySubject(n)` history | not state; keep RxJS |
| HTTP data cached in a subject | `httpResource` / `rxResource` |

#### Common mistakes

| Mistake | Fix |
|---|---|
| Turning event buses (toasts) into signals; a signal remembers and never "fires once" | keep a `Subject` for events; signal only for "currently visible message" |
| Keeping subject and signal in sync by hand forever | step 2 is temporary; finish |
| `toSignal(subject$)` as the "migration" | the state still lives in a subject; convert the *source* |
| Leaving `\| async` on a signal (NG02100 InvalidPipeArgument) | call `x()` |
| `this._items().push(p)` habit | `update` with a new array |

#### Best practices

Migrate leaf services first; move rules to pure functions during migration; keep public method names, change internals only; use the roadmap `grep` as the exit gate; no big-bang rewrites.

#### Mini exercise

Migrate `legacy-shop`'s `AuthService` field `private token$ = new BehaviorSubject<string | null>(null)`; add `isLoggedIn`; what happens to `token$.value` usages?

<details><summary>Solution</summary>

```ts
private readonly _token = signal<string | null>(null);
readonly token = this._token.asReadonly();
readonly isLoggedIn = computed(() => this._token() !== null);

setToken(t: string | null) { this._token.set(t); }
```
`token$.value` → `this.token()`; `token$.next(x)` → `this._token.set(x)`; `token$ | async` → `token()`. An interceptor or guard just calls `inject(AuthService).token()`.
</details>

---

## 5. Surrounding topics

### 5.1 Tooling

| Tool | Use in M3 |
|---|---|
| `ng generate @angular/core:signal-input-migration` / `:output-migration` / `:signal-queries-migration` / `:signals` | convert decorators to signal APIs (**review the diff**; typical misses: inputs read in `ngOnInit`, setter bindings, spec files) |
| `npm test`, `ng build` | Vitest tests; template type errors (forgot `()`) show at build |
| **Angular DevTools** | Components tab (inspect inputs/signals); Profiler (which components re-checked) |
| Browser **Network** tab | one debounced request; cancelled requests show "canceled" |
| **Application → Local Storage** | check `shoplab.cart`, `shoplab.session` |
| `debugName` option | `signal(0, { debugName: 'count' })` for readable DevTools names |

### 5.2 Alternatives and trade-offs

| Question | Option A | Option B | Guidance |
|---|---|---|---|
| Shared state | signal service / SignalStore | classic NgRx | see 4.10 |
| Forms | typed reactive | signal forms | typed reactive for production; signal forms for new simple forms once stable |
| Server data | `httpResource` | `HttpClient` + `toSignal` | resource when params are signals; `HttpClient` for writes |
| Observables in templates | `toSignal` | `async` pipe | `toSignal` for new code; `async` is fine in legacy |
| Child → parent | `output()` | `model()` | `output` for events, `model` for a two-way *value* |
| Derive vs react | `computed` | `effect` | derive unless a side effect is required |

### 5.3 How M3 connects to other milestones

| Milestone | Link |
|---|---|
| **M2** | `inject()` everywhere; `@if`/`@for` read signals |
| **M4** | signals + `OnPush` + zoneless; SSR transfer cache and effect guards; `@defer` |
| **M5** | smart vs presentational components, hierarchical injectors, Testing Library, repository pattern |

### 5.4 Legacy patterns you will meet

| Legacy code | Modern replacement |
|---|---|
| `BehaviorSubject` + `\| async` | signal + `computed` |
| `@Input() x; ngOnChanges` | `input()` + `computed`/`effect` |
| `@Output() e = new EventEmitter<T>()` | `output<T>()` |
| `@ViewChild` + `ngAfterViewInit` | `viewChild()` + `afterNextRender` |
| `destroy$ Subject` + `takeUntil` | `takeUntilDestroyed()`, `toSignal`, `async` pipe |
| `markForCheck()` after async work | signal writes |
| `*ngIf="x$ \| async as x"` | `@if (x(); as x)` |
| NgRx `Store.select` + `async` | `store.selectSignal(...)` |
| `ngModel` forms / `ComponentStore` | reactive forms / SignalStore |

Both styles run together. **Do not rewrite working legacy code just because it is old**; migrate when you touch it.

---

## 6. Putting it together: the Cart in ShopLab

Paths are relative to `shoplab-poc/src/app/`. **(real)** = already in the repo; read it, then re-type steps 1 and 2 yourself in a scratch branch so you *feel* the differences.

### 6.1 File layout

```text
core/cart/
  cart.logic.ts / cart.logic.spec.ts   (real) pure rules + tests, no Angular
  cart.store.ts / cart.store.spec.ts   (real) step 3: SignalStore (+ localStorage effect tests)
  cart.behavior-subject.ts             (you, scratch) step 1: old way
  cart.service.ts                      (you, scratch) step 2: signal service
core/live/stock-live.service.ts        (real) websocket → toSignal
features/cart/cart.page.ts             (real) cart page
features/catalog/product-list.page.ts  (real) httpResource + debounced search + linkedSignal
features/checkout/checkout.page.ts     (real) typed reactive form
features/auth/login.page.ts            (real) signal form
shared/ui/quantity-stepper.ts          (real) model()
app.ts                                 (real) header badge
```

### 6.2 Step 1: the `BehaviorSubject` cart

```ts
// core/cart/cart.behavior-subject.ts (scratch; do not wire in)
@Injectable({ providedIn: 'root' })
export class CartServiceRx {
  private readonly _lines$ = new BehaviorSubject<CartLine[]>([]);

  readonly lines$ = this._lines$.asObservable();
  readonly count$ = this.lines$.pipe(map(countOf));
  readonly subtotal$ = this.lines$.pipe(map(subtotalOf));

  add(p: Product, qty = 1)          { this._lines$.next(addToLines(this._lines$.value, p, qty)); }
  setQuantity(id: number, q: number) { this._lines$.next(setLineQuantity(this._lines$.value, id, q)); }
  remove(id: number)                 { this.setQuantity(id, 0); }
  clear()                            { this._lines$.next([]); }
}
```
Template: `{{ (cart.count$ | async) ?? 0 }}`. Costs: `| async` per use, `?? 0` (null before first value), `.value`, a pipeline per derived value.

### 6.3 Step 2: migrate to Signals

Use the 4.1 `CartService` and translate with the 4.11 table. Switch the template to `{{ cart.count() }}`. Compare what you no longer need (`pipe`, `async`, `?? 0`, `.value`).

### 6.4 Step 3: NgRx SignalStore (real)

Read [`cart.store.ts`](../../shoplab-poc/src/app/core/cart/cart.store.ts) against 4.10 and write down: same behaviour, what changed in structure, what you gained (`withHooks`, enforced shape, `patchState` immutability).

### 6.5 Header badge (real)

```ts
// app.ts (trimmed)
protected readonly cart = inject(CartStore);
```
```html
<a routerLink="/cart" data-testid="cart-link">
  Cart <span data-testid="cart-count">{{ cart.count() }}</span>
</a>
```
`count` is a store `computed`; adding an item anywhere updates only this text node.

### 6.6 Cart page (real)

[`cart.page.ts`](../../shoplab-poc/src/app/features/cart/cart.page.ts): `@if (cart.isEmpty())`, `@for (line of cart.lines(); track line.productId)`, the stepper with `(valueChange)="cart.setQuantity(line.productId, $event)"`, `Subtotal: {{ cart.subtotal() | priceFormat }}`. **No subscriptions, no `async`, no lifecycle hooks.**

### 6.7 Persist with an `effect` (real)

The `withHooks({ onInit })` in the store (4.2): restore once, then an `effect` writing `lines`; SSR-guarded and `try/catch`.

### 6.8 Product list (real)

[`product-list.page.ts`](../../shoplab-poc/src/app/features/catalog/product-list.page.ts):

```text
typing → searchInput (signal) → toObservable → debounceTime(300) → toSignal = search
filter change → page resets to 1 (linkedSignal)
search + category + sort + page → httpResource (refetch, cancel stale)
products.value() / error() / isLoading() → template states
liveStock() (websocket) → ProductCard input
```

### 6.9 Checkout (typed form) and login (signal form) (real)

[`checkout.page.ts`](../../shoplab-poc/src/app/features/checkout/checkout.page.ts) (4.8), [`login.page.ts`](../../shoplab-poc/src/app/features/auth/login.page.ts) (4.9). For the roadmap's "try signal forms in a branch": `git switch -c feat/signal-checkout`, port the checkout schema to `form(model, schema)` (`required`, `pattern`, `validate` for `notExpired`), compare effort.

### 6.10 Optional: classic NgRx "recently viewed"

Follow the 4.10 sketch on a throwaway branch (`ng add @ngrx/store`, `@ngrx/store-devtools`); count files and concepts; delete the branch.

### 6.11 How to verify it works

```powershell
cd shoplab-api; npm run seed; npm run start:dev    # terminal 1
cd shoplab-poc; npm start                          # terminal 2 -> http://localhost:4200
```

1. Add a product; the **header badge** changes at once.
2. `/cart`: stepper (cannot exceed stock), remove a line; **subtotal** and header count match.
3. **Reload**: cart persists (Local Storage → `shoplab.cart`).
4. **Network**: type "watch" quickly; one request after you pause. Change category during a slow request; the old one shows **canceled**.
5. Place an order at checkout; the cart empties.
6. Optional live stock: `STOCK_TICKER=true` in `shoplab-api/.env`, restart the API.

```powershell
cd shoplab-poc; npm test
Get-ChildItem shoplab-poc/src -Recurse -Filter *.ts | Select-String -Pattern 'BehaviorSubject'
```
The second is the roadmap's "no `BehaviorSubject` left" check; here it matches **one comment** in `cart.store.ts`, no real code.

---

## 7. Debugging and troubleshooting

| Symptom / message | Meaning and fix |
|---|---|
| `NG0203: inject() must be called from an injection context` (also `toSignal`, `effect`, `resource`, `form`) | created outside constructor/field initializer. Move it, or pass `{ injector }` |
| `NG0950: Input is required but no value is available yet` | required input read too early. Read in `computed`/template/`effect` |
| `NG0951: Child query result is required...` | `viewChild.required` read before render or when absent. Use `afterNextRender` or a non-required query |
| `NG0600: Writing to signals is not allowed...` | `set` inside a `computed` (always forbidden) or template. Use `computed`/`linkedSignal` (inside an `effect` it is allowed since v19) |
| `NG0100: ExpressionChangedAfterItHasBeenChecked` | value changed during rendering. Derive with `computed`; do not set state from template calls |
| `NG0103: Infinite change detection...` | an effect/template writes a signal it also reads. Remove the loop; `computed`/`untracked` |
| `NG02100: InvalidPipeArgument ... AsyncPipe` | `\| async` on a signal. Call `x()` |
| `NG8002: Can't bind to 'formGroup'/'formField'` | missing `ReactiveFormsModule` / `FormField` in `imports` |
| `NG0201: No provider for X` | add `providedIn: 'root'` or a provider |
| Screen does not update | mutation (same reference), plain field in zoneless app, or forgot `()`. Use `update` with a new array / a signal |
| Badge shows `function () {...}` | forgot `()` in template |
| `Cannot read properties of undefined` after `httpResource` | `value()` is `undefined` while loading. `hasValue()`, `@if (res.value(); as v)`, or `defaultValue` |
| Error thrown reading `res.value()` | resource in `error` state. Check `error()` first |
| Request to `/x/undefined` | return `undefined` from the params function when input is missing |
| Search sends a request per keystroke | debounce *before* the signal the resource reads |
| Cart empty after reload | storage blocked, SSR guard returned early, or (tests) missing `TestBed.tick()` |
| Persistence lost on fast navigation | effect is asynchronous. Write-through in the method (see `AuthService`) |
| `localStorage/window is not defined` | ran on the server. `isPlatformBrowser`, `afterNextRender` |
| `toObservable` misses intermediate values | coalesced per tick. Use a `Subject` as the source |
| `number \| undefined` errors on `input()` | `input.required<T>()` or give a default |
| Old blog code does not compile (`request`, `loader`, `[field]`) | API changed; check your installed `d.ts` / angular.dev |

**Approach:** read the `NGxxxx` code and the first line of your own code in the trace; look it up at angular.dev/errors; in **Angular DevTools → Components** inspect inputs and signal values; use the **Profiler** to see what re-rendered; `console.log` inside a `computed`/`effect` to see *when* the graph runs.

---
## 8. Testing this topic

Your repo uses **Vitest** (via `ng test`), **Testing Library** for components, **Playwright** for end-to-end.

### 8.1 Pure logic (fastest, no Angular)

```ts
// core/cart/cart.logic.spec.ts (real, excerpt)
it('never exceeds stock', () => {
  const lamp = makeProduct({ id: 1, price: 0.1, stock: 3 });
  expect(addToLines([], lamp, 99)[0].quantity).toBe(3);
});
it('does not mutate its input', () => {
  const lines = addToLines([], lamp);
  const snapshot = JSON.stringify(lines);
  addToLines(lines, lamp, 1);
  expect(JSON.stringify(lines)).toBe(snapshot);          // immutability check
});
it('sums money without floating point drift', () => {
  expect(subtotalOf(addToLines(addToLines([], lamp), desk))).toBe(0.3);
});
```
These need no `TestBed`, and found a real out-of-stock bug. That is why rules are extracted into functions.

### 8.2 Store/service with signals and effects

```ts
// core/cart/cart.store.spec.ts (real, excerpt)
it('derives count and subtotal from lines', () => {
  const store = TestBed.inject(CartStore);
  store.add(makeProduct({ id: 1, price: 10, stock: 5 }), 2);
  expect(store.count()).toBe(2);
  expect(store.subtotal()).toBe(20);
});

it('persists to localStorage through its effect and restores on next start', () => {
  const first = TestBed.inject(CartStore);
  first.add(makeProduct({ id: 7, stock: 5 }), 2);
  TestBed.tick();                                          // flush effects
  expect(JSON.parse(localStorage.getItem('shoplab.cart')!)[0].quantity).toBe(2);
  TestBed.resetTestingModule();                            // simulate a reload
  expect(TestBed.inject(CartStore).count()).toBe(2);
});
```
`computed`s need **no** ticking (pull-based); **effects need `TestBed.tick()`**; `resetTestingModule()` simulates a reload.

### 8.3 Components with signal inputs/outputs

```ts
// shared/ui/product-card.spec.ts (real, excerpt)
const result = await render(ProductCard, {
  inputs: { product: makeProduct({ name: 'Desk Lamp', price: 25 }), liveStock },   // signal inputs
  on: { addToCart },                                                               // output listener
  providers: [provideRouter([])],
});
await userEvent.click(screen.getByRole('button', { name: /add to cart/i }));
expect(addToCart).toHaveBeenCalledWith(expect.objectContaining({ name: 'Desk Lamp' }));
```
Use Testing Library's `inputs` option (never assign `component.product = ...`, it is a read-only signal) or `fixture.componentRef.setInput(...)`.

### 8.4 Resources and debounce

```ts
// sketch: httpResource-backed component
TestBed.configureTestingModule({
  providers: [provideHttpClient(), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: 'http://x/api' }],
});
const fixture = TestBed.createComponent(Reviews);
fixture.componentRef.setInput('productId', 7);
TestBed.tick();                                          // let the resource's effect issue the request
TestBed.inject(HttpTestingController)
  .expectOne('http://x/api/products/7/reviews').flush([{ id: 1, rating: 5, comment: 'Great', createdAt: '2026-01-01' }]);
await fixture.whenStable();
fixture.detectChanges();
expect(fixture.nativeElement.textContent).toContain('Great');

// sketch: debounce with fake timers
vi.useFakeTimers();
component.searchInput.set('wat'); component.searchInput.set('watch');
TestBed.tick(); vi.advanceTimersByTime(300); TestBed.tick();
expect(component.search()).toBe('watch');
vi.useRealTimers();
```
Timing varies with zoneless; the idea is *let effects run, advance virtual time, then assert*. See [`admin-products.page.spec.ts`](../../shoplab-poc/src/app/features/admin/admin-products.page.spec.ts) for the real `HttpTestingController` approach.

### 8.5 Forms, E2E, and what to test

| Area | How |
|---|---|
| Typed reactive forms | test validators as plain functions (`notExpired(new FormControl('01/20'))` → `{ expired: true }`); type into fields with Testing Library ([`checkout.page.spec.ts`](../../shoplab-poc/src/app/features/checkout/checkout.page.spec.ts)) |
| Signal forms | set the model, assert `form().valid()` / `form.email().errors()`; no DOM needed |
| End to end | [`e2e/shop.spec.ts`](../../shoplab-poc/e2e/shop.spec.ts) (where the `AuthService` effect-vs-navigation bug was caught): flows crossing timing boundaries (add to cart → reload → still there) |
| Test | pure rules, store methods and derived values, persistence, component contract (inputs → DOM, clicks → outputs), error paths |
| Do not test | that `computed` memoises or `signal.set` works |

---

## 9. Interview-style Q&A

1. **What is a signal, and `signal` vs `computed`?**
A reactive value container. Reading it in a reactive context (template, `computed`, `effect`) registers a dependency; writing notifies dependents. `signal` is writable state; `computed` is read-only, derived, lazy, memoised and must be pure.

2. **Why must signal updates be immutable?**
Change detection is a `===` check. Mutating in place keeps the same reference, so nobody is notified.

3. **What is `effect` for, and not for?**
Side effects outside the signal graph (storage, logging, DOM, title). Not for deriving (`computed`), resetting (`linkedSignal`), fetching (`resource`) or navigation.

4. **How do signal inputs differ from `@Input()`, and what does `model()` add?**
`input()` is a read-only signal: you can `computed` over it, required inputs are compiler-enforced, no `ngOnChanges`. `model()` is a writable signal input with an automatic `<name>Change` output, enabling `[(value)]`.

5. **What is the injection context and why do `effect`/`toSignal` need it?**
The moment `inject()` knows which injector to use (constructor, field initializers, factories). These APIs register cleanup with `DestroyRef`; outside it you get NG0203 unless you pass `{ injector }`.

6. **When would you still use RxJS?**
Time and streams: debounce/throttle, `switchMap` cancellation, retry with backoff, websockets/SSE/polling, ordered request sequences. Bridge with `toSignal`.

7. **What does `toObservable` guarantee? What if `toSignal`'s Observable errors?**
`toObservable` emits asynchronously via an effect and coalesces writes in the same tick. A `toSignal` error is stored and rethrown when the signal is read, so use `catchError` inside the stream and give `initialValue`.

8. **Explain `linkedSignal` with a use case.**
A writable signal that resets to a computed value when its source changes: pagination that resets on a new search.

9. **What states does a `resource` have, and `httpResource` vs `HttpClient`?**
`idle`, `loading`, `reloading`, `resolved`, `error`, `local`. Changing params aborts the in-flight load; `value()` throws in `error`. `httpResource` (built on `HttpClient`) is for reads that depend on signals; `HttpClient` for writes and sequences.

10. **What does "typed" buy in reactive forms?**
Compile-time checked control names and values. `NonNullableFormBuilder` makes `reset()` return to the initial value (`string`, not `string | null`); use `getRawValue()` for the full typed payload.

11. **Compare service+signals, SignalStore and classic NgRx.**
Service: least ceremony, convention-only. SignalStore: standard composable shape, entities, `rxMethod`, still small. Classic NgRx: actions/reducers/selectors/effects, strict event flow, built-in time-travel DevTools, most boilerplate. Pick the lightest that meets scale and audit needs.

12. **How do you migrate a `BehaviorSubject` service safely? Why can an `effect` persistence bug happen? SSR pitfalls?**
Add a signal alongside, mirror writes, expose computeds, switch consumers one by one, bridge stragglers with `toObservable`, delete the subject, keep tests green; keep event-bus subjects in RxJS. Effects are asynchronous, so a hard navigation can outrun them: use write-through for must-save data. For SSR, guard `window`/`localStorage` with `isPlatformBrowser`, use `afterNextRender`, inject `DOCUMENT`.

---

## 10. Cheat sheet

```ts
// ── State ──
const n = signal(0);                         n(); n.set(1); n.update(v => v + 1);
const d = computed(() => n() * 2);           // pure, lazy, memoised
const ro = n.asReadonly();
const p = linkedSignal({ source: () => s(), computation: () => 1 });
effect((onCleanup) => { save(n()); onCleanup(() => undo()); });   // side effects; async; injection ctx
untracked(() => other());

// ── Component API ──
readonly a = input<string>();  readonly b = input(5);  readonly c = input.required<Product>();
readonly t = input(0, { transform: numberAttribute });  readonly e = output<Product>();  this.e.emit(p);
readonly v = model(0);                       // [(v)]="sig"  or  [v]="x" (vChange)="..."
readonly el = viewChild.required<ElementRef>('ref');  readonly list = viewChildren(Child);
readonly ps = contentChildren(Tab, { descendants: true });

// ── RxJS bridge ──
const s2 = toSignal(obs$, { initialValue: '' });      // or { requireSync: true }
const o$ = toObservable(sig);                          // async, coalesced
// debounced: toSignal(toObservable(raw).pipe(debounceTime(300), distinctUntilChanged()), { initialValue: '' })

// ── Async data ──
const r1 = httpResource<T>(() => `/api/x/${id()}`);                         // undefined → idle
const r2 = httpResource<T>(() => ({ url: '/api/x', params: { page: page() } }));
const r3 = rxResource({ params: () => v(), stream: () => obs$ });
const r4 = resource({ params: () => v(), loader: async ({ params, abortSignal }) => ... });
r1.value() r1.hasValue() r1.status() r1.error() r1.isLoading() r1.reload() r1.set(x) r1.statusCode()
// status: idle | loading | reloading | resolved | error | local      value() THROWS in error

// ── Forms ──
const f = inject(NonNullableFormBuilder).group({ email: ['', [Validators.required, Validators.email]] });
f.getRawValue();  f.markAllAsTouched();
const model = signal({ email: '' });                                   // signal forms (experimental in 21.2)
const sf = form(model, p => { required(p.email); email(p.email); });
// <input [formField]="sf.email">   sf.email().touched()  sf.email().errors()  sf().invalid()
await submit(sf, async () => { ... });

// ── SignalStore ──
export const Store = signalStore({ providedIn: 'root' },
  withState({ lines: [] as Line[] }),
  withComputed(({ lines }) => ({ count: computed(() => lines().length) })),
  withMethods((s) => ({ add(l: Line) { patchState(s, x => ({ lines: [...x.lines, l] })); } })),
  withHooks({ onInit(s) { /* injection context: effect()/inject() allowed */ } }));
```

| Rule | Why |
|---|---|
| Call signals in templates: `x()` | otherwise you bind a function |
| Replace, never mutate | `===` equality |
| Derive with `computed`; react with `effect`; reset with `linkedSignal` | right tool for each |
| `effect`/`toSignal`/`resource`/`form` need an injection context | cleanup via `DestroyRef` |
| Inputs are read-only; read in `computed`/template/effect | not set in the constructor |
| State = signals, time = RxJS, bridge at the edge | simplest model |
| Reads → resource; writes → `HttpClient` | resources re-run on params change |
| Check `error()`/`hasValue()` before `value()` | `value()` throws on error |
| SSR: guard `window`/`localStorage` | no browser on the server |
| `TestBed.tick()` to run effects in tests | effects are asynchronous |

| Decision | Choose |
|---|---|
| Local UI state / shared simple state | component signals / signal service |
| Shared structured feature state | SignalStore |
| Large audited state | classic NgRx Store |
| Server data for a screen | `httpResource` |
| Forms in production now | typed reactive forms |

---

## 11. Self-check

### 11.1 Checklist mapped to the roadmap

**Theory**

- [ ] `signal`, `computed`, `effect`, `linkedSignal` and each one's role (4.1–4.3)
- [ ] Signal inputs/outputs, `model()`, `viewChild`/`contentChild` (4.4–4.5)
- [ ] `toSignal`/`toObservable` and when RxJS is still right (4.6)
- [ ] `httpResource` (and `resource`/`rxResource`) with all its states (4.7)
- [ ] Typed reactive form and signal form, and comparing them (4.8–4.9)
- [ ] Service+signals vs SignalStore vs classic NgRx (4.10)
- [ ] Migrating a `BehaviorSubject` service (4.11)

**Cart feature**

- [ ] Step 1 `BehaviorSubject` cart typed by hand (6.2); Step 2 migrated to Signals (6.3); Step 3 SignalStore read and compared (6.4)
- [ ] Header badge reads a `computed` (6.5); cart page with quantity controls persisted through an `effect` (6.6–6.7)
- [ ] Product list via `httpResource`, search debounced with RxJS bridged by `toSignal` (6.8)
- [ ] Checkout typed form; signal forms tried in a branch (6.9); optional NgRx demo (6.10)

**Definition of done (roadmap)**

- [ ] **Cart works end to end, total updates with no manual subscriptions** (6.11 steps 1–5; no `.subscribe(` in `core/cart` and `features/cart`)
- [ ] **Comparison table in my note**: service vs SignalStore vs NgRx Store (boilerplate, testability, devtools, when to use) in [m3-signals-state.md](../learnings/m3-signals-state.md); copy the 4.10 table and add your own verdict row
- [ ] **No `BehaviorSubject` left for plain state in the cart** (6.11 `Select-String`; only a comment matches)
- [ ] Learning note `docs/learnings/m3-signals-state.md` written (What I built / Concepts / What broke / Before vs after / Open questions)

### 11.2 Quiz (answers below)

1. What does `cart.lines().push(x)` do to a `signal<CartLine[]>`'s dependents?
2. Why is `computed(() => { this.x.set(1); return 2; })` an error?
3. Which tool: "set the tab title from `product()`"? And: "page resets when search changes, but Next/Previous still work"?
4. Difference between `[value]="n" (valueChange)="f($event)"` and `[(value)]="s"`?
5. What happens if `viewChild.required('box')` is read in the constructor?
6. Why might `toObservable` not emit every `set`?
7. What happens reading `res.value()` while `status()` is `error`? When does an `httpResource` abort a request?
8. Why `getRawValue()` instead of `value` for the checkout payload?
9. Why are `withHooks.onInit` effects fine but `effect()` in a `withMethods` method risky?
10. Name two things that stay in RxJS in ShopLab. Why did `AuthService` stop using an `effect` for persistence?
11. In a zoneless app, why does mutating a plain field not update the screen?

<details><summary>Answers</summary>

1. Nothing: same reference, equality says "unchanged". Use `update(ls => [...ls, x])`.
2. A `computed` must be pure; writing a signal inside it throws.
3. `effect` (as in `product-detail.page.ts`); `linkedSignal` with the filters as `source` and `computation: () => 1`.
4. The first is one-way down plus an event up, so the parent decides (cart page). The second is two-way: the child writes straight into the parent's signal (product detail).
5. It throws NG0951 (nothing rendered yet); read it in `afterNextRender` or an event handler.
6. It emits asynchronously via an effect and coalesces writes in the same tick.
7. It throws; check `error()` or `hasValue()` first. It aborts when its params change again (or on `destroy()` / owner destruction).
8. `value` is `Partial` and omits disabled controls; `getRawValue()` is complete and typed.
9. Hooks run in an injection context. Methods run later, outside one, so `effect()` throws NG0203 unless given an `injector`.
10. Search debounce and the stock websocket (also checkout request sequence). Effects are async; a hard navigation after login outran it and lost the session, so it now writes through in `setSession()`.
11. No signal changed and no event/`markForCheck` told Angular, and there is no zone.js to trigger a check.
</details>

---

## 12. Glossary and further reading

### Glossary

| Term | Meaning |
|---|---|
| **Signal / writable signal** | A value container that notifies readers on change; read by calling it; writable via `set`/`update`. |
| **`computed`** | Read-only signal derived from others; lazy and memoised. |
| **`effect`** | Function re-run (asynchronously) when signals it read change; for side effects. |
| **`linkedSignal`** | Writable signal that resets from a computation when its source changes. |
| **Reactive context** | Code in a `computed`, `effect` or template, where signal reads are tracked. |
| **Push-pull** | Writes push "dirty" marks; reads pull fresh values on demand. |
| **Glitch** | Seeing an inconsistent mix of old and new values; signals avoid it. |
| **Equality function** | Decides if a new value is "the same" and should not notify (default `===`). |
| **`untracked`** | Reads a signal without creating a dependency. |
| **Injection context** | A moment where `inject()` can find the current injector. |
| **`DestroyRef`** | Handle for registering cleanup that runs on destroy. |
| **Zone.js / zoneless** | Library patching async APIs to trigger CD / running without it, relying on signals. |
| **`OnPush`** | Re-check a component only on input/signal/event changes. |
| **Signal input / `output()` / `model()`** | Read-only signal set by the parent / child→parent event / writable input with implicit change output (`[(x)]`). |
| **Query** | Reference to view elements (`viewChild`) or projected content (`contentChild`). |
| **`afterNextRender`** | Runs once after first render, browser only. |
| **`toSignal` / `toObservable`** | Converters between Observables and signals. |
| **Teardown** | Cleanup function an Observable returns (e.g. close a socket). |
| **`switchMap`** | RxJS operator cancelling the previous inner Observable on a new value. |
| **Resource / `httpResource` / `rxResource` / `resource`** | Async data as signals / loaded via `HttpClient` / Observable / Promise. |
| **`params`** | Reactive function telling a resource what to load. |
| **Typed form / `NonNullableFormBuilder`** | Reactive form with typed controls / builder making non-nullable controls. |
| **Validator** | Function returning `null` (valid) or an errors object. |
| **Signal form** | Form built over a model signal with field-state signals (`@angular/forms/signals`). |
| **SignalStore / `patchState`** | NgRx's composable signal store / immutable partial state update. |
| **`withState/withComputed/withMethods/withHooks`** | SignalStore features: state, derived, methods, lifecycle. |
| **Action / reducer / selector / effect (NgRx)** | Event / pure state transition / memoised read / side-effect handler. |
| **Source of truth / write-through** | The one authoritative place for data / updating memory and storage in one step. |
| **SSR / transfer cache** | Server-side rendering / reuse of server HTTP responses on the client. |
| **Schematic** | Automated code transformation (`ng generate`, `ng update`). |
| **Smart / presentational component** | Owns data and side effects / only takes inputs and emits outputs. |

### Further reading (optional)

- angular.dev: **Signals**, **linkedSignal**, **Resources**, **Inputs / Outputs / Model inputs**, **Queries**, **RxJS interop**, **Typed Forms**, **Signal forms**, **Zoneless change detection**, **Error reference** (NG0203, NG0950, NG0951, NG0600, NG0103, NG02100), **Migrations**.
- NgRx docs: SignalStore (`withState`, `withMethods`, `withHooks`, `withEntities`, `rxMethod`), Store (actions, reducers, selectors, effects, `selectSignal`).

*Unverified (check before relying on them):* stability of signal forms and resource APIs in Angular 22 (third-party sources only); exact text of `NG0600`; whether your Angular DevTools shows the signal graph; the third-party `withDevtools` package; ESLint rule names for signals in your `angular-eslint`.
