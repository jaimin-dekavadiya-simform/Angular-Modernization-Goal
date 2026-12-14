# RxJS basics for Angular

## 1. The big picture

**A Promise is a parcel delivered to your door.** You order it, and it arrives once, either good or damaged. It starts moving the moment you order it, and you can't cancel it.

**An Observable is a YouTube channel (or a water tap).**
- Nothing happens until someone subscribes (opens the tap).
- It can send many values over time (videos, water drops).
- It can finish (`complete`) or break (`error`).
- You can unsubscribe whenever you want.

`HttpClient.get()` returns an Observable that sends one value (the response) and then completes. Angular uses Observables because they cover one-shot requests, typing events, WebSockets and timers with the same tools.

## 2. Observable vs Promise (with internals)

| | Promise | Observable |
|---|---|---|
| Starts | **Eagerly**, when created | **Lazily**, when subscribed |
| Values | Exactly one | 0, 1 or many |
| Cancel | No | Yes (`unsubscribe`) |
| Re-run | Never, it's cached | Each `subscribe` re-runs it (for "cold" observables) |
| Operators | `.then` chain | 100+ (`map`, `switchMap`, ...) |

### What an Observable really is

An Observable is **just a function that receives a "listener" and wires up some work**. You can write a mini version yourself:

```ts
const timer$ = new Observable<number>(subscriber => {
  // this body runs ONLY when someone subscribes
  let i = 0;
  const id = setInterval(() => subscriber.next(i++), 1000);

  // teardown: returned function runs on unsubscribe / complete / error
  return () => clearInterval(id);
});

const sub = timer$.subscribe(v => console.log(v)); // 0, 1, 2, 3...
setTimeout(() => sub.unsubscribe(), 3500);         // stops the interval
```

- `subscriber.next(v)`: emit a value.
- `subscriber.error(e)`: emit an error, which ends the stream.
- `subscriber.complete()`: finish normally.
- The returned function is the **teardown**. This is what makes cancellation possible.

`HttpClient` does the same thing internally. Roughly:

```ts
new Observable(subscriber => {
  const xhr = new XMLHttpRequest();
  xhr.open('GET', url);
  xhr.onload  = () => { subscriber.next(response); subscriber.complete(); };
  xhr.onerror = () => subscriber.error(err);
  xhr.send();                       // request fires HERE, at subscribe time
  return () => xhr.abort();         // teardown = cancel the HTTP call
});
```

That `xhr.abort()` is the reason cancelled requests show up in the Network tab.

## 3. `subscribe` and why un-subscribed calls do nothing

```ts
this.http.get('/api/products');          // ❌ nothing is sent. The tap is closed.
this.http.get('/api/products').subscribe(); // ✅ request fires now
```

Because the Observable is lazy, the code only describes the request. `subscribe` is what runs it.

```ts
this.http.get<Product[]>('/api/products').subscribe({
  next:     products => this.products = products, // each emitted value
  error:    err      => this.showError(err),      // stream failed
  complete: ()       => console.log('done'),      // finished
});
```

**Gotcha: each subscribe is a separate request.**

```ts
const products$ = this.http.get('/api/products');
products$.subscribe(...); // request #1
products$.subscribe(...); // request #2, a second HTTP call
```

This is what "cold observable" means: every subscriber gets its own run. To share one run you'd use `shareReplay(1)` (that's Milestone 3).

**Gotcha: long-lived streams leak if you never unsubscribe.** An HTTP call completes by itself, so it cleans up. A `valueChanges`, `interval` or WebSocket stream never ends. If the component is destroyed and you didn't unsubscribe, the callback keeps running, which is a memory leak and a source of ghost bugs. That's why the `async` pipe (section 5) matters.

## 4. `pipe` and the four operators

An **operator** is a function that takes an Observable and returns a new Observable. `pipe` chains them like an assembly line:

```ts
this.http.get<Product[]>('/api/products').pipe(
  tap(() => this.loading = true),
  map(list => list.filter(p => p.inStock)),
  catchError(err => { console.error(err); return of([]); }),
  finalize(() => this.loading = false),
).subscribe(list => this.products = list);
```

**Internals:** each operator subscribes to the one before it and forwards the values after doing its job. When you subscribe at the end, the subscription travels back up the chain to the source, and the data flows back down. Nothing runs until that final subscribe.

### `map`: transform each value
Same idea as `Array.map`, applied to values arriving over time.
```ts
map(res => res.data)                 // unwrap an API envelope
map(p => ({ ...p, price: p.price * 1.18 })) // add tax
```

### `tap`: peek without changing anything
Side effects only (logging, setting a flag). The value passes through untouched.
```ts
tap(res => console.log('got', res))
```

### `catchError`: recover from an error
It must **return a new Observable** to continue with.
```ts
catchError(err => of([]))                       // fall back to empty list
catchError(err => throwError(() => new Error('Custom'))) // re-throw
catchError(() => EMPTY)                         // swallow silently
```
Once an error hits a stream, the stream is dead. `catchError` is your chance to replace it with something alive.

### `finalize`: always runs at the end
It runs on complete, on error **and on unsubscribe/cancel**. It's the right place for `loading = false`, because a plain `next` handler would miss the error case.

**Real-life example: a loading spinner**
```ts
loadOrders() {
  this.loading = true;
  this.http.get<Order[]>('/api/orders').pipe(
    catchError(() => { this.error = 'Could not load'; return of([]); }),
    finalize(() => this.loading = false),   // spinner always stops
  ).subscribe(o => this.orders = o);
}
```

**Order matters.** `catchError` before `map` handles errors from the source only. After `map`, it also catches errors thrown inside your map.

## 5. The `async` pipe

Manual subscribing needs you to subscribe, store the value, and unsubscribe in `ngOnDestroy`. The `async` pipe does all three:

```ts
@Component({
  standalone: true,
  imports: [AsyncPipe],
  template: `
    @if (products$ | async; as products) {
      @for (p of products; track p.id) { <li>{{ p.name }}</li> }
    } @else { Loading... }
  `
})
export class ProductsComponent {
  products$ = inject(HttpClient).get<Product[]>('/api/products');
}
```

**Internals of the pipe:**
1. On first render it calls `subscribe` on the Observable.
2. When a value arrives, it stores it as `latestValue` and calls `markForCheck()`, so Angular re-renders.
3. It returns `latestValue` to the template.
4. If the Observable reference changes, it unsubscribes from the old one and subscribes to the new one.
5. On component destroy (`ngOnDestroy`), it unsubscribes.

**Gotcha: every `| async` on the same Observable is a separate subscription, so a separate HTTP call.**
```html
{{ (products$ | async)?.length }}
@for (p of products$ | async; track p.id) ...   <!-- 2nd request! -->
```
Fix: use one `@if (products$ | async; as products)` and reuse `products`, or add `shareReplay(1)`.

**Gotcha:** never build the Observable inside a method called from the template, like `getProducts() | async`. It's a new Observable every change detection, which causes an infinite re-subscribe loop. Always assign it to a property.

## 6. The search box: `debounceTime` + `distinctUntilChanged` + `switchMap`

The naive version:
```ts
search.valueChanges.subscribe(q => this.http.get('/api/search?q=' + q).subscribe(...));
```
Typing "angular" sends 7 requests (a, an, ang, ...). Responses can also arrive **out of order**, so "ang" may land after "angular" and show the wrong results.

The fix:

```ts
searchCtrl = new FormControl('', { nonNullable: true });

results$ = this.searchCtrl.valueChanges.pipe(
  debounceTime(300),          // 1. wait until the user pauses typing
  distinctUntilChanged(),     // 2. ignore if same text as last time
  switchMap(q =>              // 3. new query → cancel the previous request
    this.http.get<Product[]>('/api/search', { params: { q } }).pipe(
      catchError(() => of([])) // catch INSIDE so one failure doesn't kill the search box
    )
  ),
);
```
```html
<input [formControl]="searchCtrl" />
@for (p of results$ | async; track p.id) { <li>{{ p.name }}</li> }
```

### What each one does internally

**`debounceTime(300)`**: every incoming value starts (or restarts) a 300 ms timer and stores the value. If another value arrives before the timer fires, the old timer is cleared. When the timer finally fires, the last value is emitted.
```
typed:   a-an-ang--------angu-angul------
output:  ---------ang(300ms)-----angul---
```

**`distinctUntilChanged()`**: remembers the last emitted value and drops a new one if it's equal. Typing "ang", adding "u", then deleting "u" gives "ang" again. No new request is needed.

**`switchMap(fn)`**: "switch to the latest". It maps each value to an inner Observable (the HTTP call), subscribes to it, and **unsubscribes from the previous inner Observable**.

## 7. Why `switchMap` cancels the previous request

Internally `switchMap` keeps exactly one inner subscription:

```
outer value arrives ("ang")
  → innerSub?.unsubscribe()        // kill the previous inner one
  → innerSub = fn("ang").subscribe(...)  // start the new one
```

The unsubscribe triggers the inner Observable's teardown. For `HttpClient` that teardown is `xhr.abort()`, and the browser marks the request **(canceled)** in the Network tab. So the stale response can never arrive and overwrite fresh results, which removes the race condition.

**Comparing the flattening operators:**

| Operator | Behavior | Use for |
|---|---|---|
| `switchMap` | Cancel the old, run the new | **Search, autocomplete, route-param loading** |
| `mergeMap` | Run all in parallel | Independent fire-and-forget calls |
| `concatMap` | Queue, one after another | Saves where order matters |
| `exhaustMap` | Ignore new while one runs | **Login/submit button** (blocks double-click) |

Careful with `switchMap` for saves or deletes. If the user triggers a second one, you cancel the first on the client, but the server may already have processed it. Use `concatMap` or `exhaustMap` there.

## 8. The exercise: what you should see

1. Put the code above in a component and open DevTools → Network → filter `Fetch/XHR`.
2. Type fast and continuously. Because of `debounceTime`, the requests for "a", "an", "ang" **are never sent at all**. Only the final one fires after you pause.
3. To see **(canceled)** rows: set the throttle to **Slow 3G**, or lower the debounce to ~50 ms. Type a letter, pause just past the debounce, type another letter before the response returns. The first request shows `(canceled)` and the second completes.
4. Experiment: swap `switchMap` for `mergeMap`. Now nothing is cancelled and responses can arrive out of order.

## 9. Cheat sheet and common mistakes

- Observable = lazy function plus a teardown. `subscribe` runs it, `unsubscribe` runs the teardown.
- An un-subscribed HTTP call sends nothing.
- Each `subscribe` is a new request (cold).
- Prefer `async` pipe (or `toSignal`) over manual subscribe so cleanup is automatic.
- One `| async` per Observable, to avoid duplicate requests.
- Put `catchError` **inside** `switchMap`, or the first error kills the whole search stream.
- Use `finalize` for loading flags.
- Nested subscribes (`subscribe` inside `subscribe`) are a code smell. Use `switchMap`/`mergeMap` instead.
- For long-lived streams you do subscribe to manually, use `takeUntilDestroyed()`:
  ```ts
  constructor() {
    this.searchCtrl.valueChanges.pipe(takeUntilDestroyed()).subscribe(...);
  }
  ```

**Real-life mapping:**
- Search box / autocomplete → `debounceTime` + `distinctUntilChanged` + `switchMap`
- Product detail page when the route `:id` changes → `route.paramMap.pipe(switchMap(...))`
- Login button → `exhaustMap`
- Loading spinner → `finalize`
- Error fallback UI → `catchError`
- Template data binding → `async` pipe
