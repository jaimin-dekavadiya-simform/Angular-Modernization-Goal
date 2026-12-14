# HttpClient

Related: [rxjs-basics.md](rxjs-basics.md), [m1-routing-data-forms.md](../learnings/m1-routing-data-forms.md) (section 3, the exercise).

## 1. The simple idea

`HttpClient` is Angular's built-in way to talk to a server. Think of it as a **waiter in a restaurant**:

- You give the waiter an order (`http.get(...)`).
- The waiter doesn't leave until you say "go" (`subscribe`).
- The waiter comes back with food (success) or "kitchen is closed" (error).

Calling `http.get()` only creates the order slip. It doesn't send anything.

```ts
const req$ = this.http.get('/api/products'); // nothing sent yet
req$.subscribe(r => console.log(r));         // request sent now
req$.subscribe(r => console.log(r));         // a SECOND request is sent
```

The Observable is **cold**. Each `subscribe()` triggers a fresh request. Two common bugs come from this:

- You write `http.get()` and nothing happens, because you never subscribed.
- You use `| async` twice on the same Observable in a template, and two requests go out.

---

## 2. What happens inside

```
your code: http.get<Product[]>(url, {params})
        |
        v
 HttpClient builds an immutable HttpRequest object
        |
        v
 Interceptor 1 (e.g. add auth token)
        |
 Interceptor 2 (e.g. logging, retry)
        |
        v
 HttpBackend --> XHR (default)  OR  fetch() (if withFetch())
        |
        v
 Network --> server --> response bytes
        |
        v
 events stream: Sent -> ResponseHeader -> DownloadProgress -> Response
        |
        v
 HttpClient filters the stream (observe: 'body' by default)
        |
        v
 your subscriber gets the parsed JSON, then `complete`
```

Key internal facts:

- **Requests are immutable.** `HttpRequest`, `HttpHeaders` and `HttpParams` can't be changed in place. `.set()` and `.clone()` return new objects. This lets interceptors safely modify a clone.
- **It's an event stream underneath.** By default you only see the final body. With `{ observe: 'events', reportProgress: true }` you get upload and download progress, which is how progress bars work.
- **Unsubscribing cancels the request.** The backend calls `xhr.abort()` or `AbortController.abort()`. This matters for search-as-you-type.
- **The generic `<Product>` is only for TypeScript.** `get<Product>()` checks nothing at runtime. If the server returns `price` as a string, TypeScript still believes it's a number. That's why the exercise says "check them against the real JSON".
- **After one response, the Observable completes.** You don't need to unsubscribe manually to avoid a leak. You may still want `takeUntilDestroyed` so a destroyed component doesn't run callbacks.

---

## 3. `provideHttpClient(withFetch())`

Modern Angular has no `HttpClientModule`. You register it in `app.config.ts`:

```ts
export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideClientHydration(),
    provideHttpClient(withFetch()),
  ],
};
```

Why `withFetch()` for SSR:

| Backend | Based on | In SSR (Node) |
|---|---|---|
| default | `XMLHttpRequest` | Doesn't exist in Node, needs a polyfill |
| `withFetch()` | `fetch()` | Node 18+ has it natively, cleaner and faster |

Bonus: with SSR and hydration, Angular's **HttpTransferCache** can reuse the server's GET responses in the browser. Without it, the server fetches the products, the HTML ships, and then the browser fetches the same products again.

More features use the same pattern, e.g. `provideHttpClient(withFetch(), withInterceptors([authInterceptor]))`.

---

## 4. Typed GET and `HttpParams`

```ts
this.http.get<Paginated<Product>>('/api/products', {
  params: { search: 'shoe', page: 2, limit: 12 }
});
// GET /api/products?search=shoe&page=2&limit=12
```

You can pass a plain object, or build an `HttpParams`. `HttpParams` is **immutable**, so this is a classic mistake:

```ts
let params = new HttpParams();
params.set('page', 2);          // WRONG: result thrown away, params is still empty
params = params.set('page', 2); // RIGHT: reassign
```

`HttpParams` also URL-encodes values. A search for `"rock & roll"` becomes `rock%20%26%20roll`. Hand-building strings with `+` would break on it.

Skip empty filters yourself, so you don't send `?search=&category=`:

```ts
let params = new HttpParams().set('page', q.page).set('limit', q.limit);
if (q.search)   params = params.set('search', q.search);
if (q.category) params = params.set('category', q.category);
```

---

## 5. Model the API with interfaces

```ts
export interface Category { id: number; name: string; slug: string; }

export interface Product {
  id: number; name: string; slug: string; description: string;
  price: number; stock: number;
  imageUrl: string | null;
  images: { width: number; url: string }[];
  rating: number; reviewCount: number;
  category?: Category | null;
}

export interface Paginated<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}
```

Points to check against the real JSON:

- `Paginated<T>` is a **generic wrapper**. One definition covers products, orders and users.
- `imageUrl: string | null` forces you to handle a missing image (`@if (p.imageUrl)` or a placeholder).
- `category?: Category | null` can be absent or null, so use `p.category?.name`.

**Real-life scenario:** a backend dev renames `reviewCount` to `reviews`. Your code compiles, but the UI shows "undefined". Interfaces document the contract, they don't enforce it. For critical data, teams add runtime validation (e.g. Zod) or generate types from an OpenAPI spec.

---

## 6. Loading, success and error states

Every network call has **three** outcomes. Beginners render only success, so the user sees a blank page while loading and a blank page on failure.

```ts
type State<T> =
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; message: string };
```

**Service:**

```ts
@Injectable({ providedIn: 'root' })
export class ProductService {
  private http = inject(HttpClient);

  list(query: { page: number; limit: number; search?: string }) {
    let params = new HttpParams().set('page', query.page).set('limit', query.limit);
    if (query.search) params = params.set('search', query.search);
    return this.http.get<Paginated<Product>>('/api/products', { params });
  }
}
```

**Component:**

```ts
export class ProductGridComponent {
  private productService = inject(ProductService);
  private destroyRef = inject(DestroyRef);

  state = signal<State<Paginated<Product>>>({ status: 'loading' });

  constructor() { this.load(); }

  load() {
    this.state.set({ status: 'loading' });
    this.productService.list({ page: 1, limit: 12 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => this.state.set({ status: 'success', data: res }),
        error: (e: HttpErrorResponse) =>
          this.state.set({ status: 'error', message: this.toMessage(e) }),
      });
  }

  private toMessage(e: HttpErrorResponse): string {
    if (e.status === 0) return 'Cannot reach the server. Check your connection.';
    return e.error?.message ?? `Something went wrong (${e.status}).`;
  }
}
```

**Template:**

```html
@switch (state().status) {
  @case ('loading') { <p>Loading products...</p> }
  @case ('error') {
    <p class="error">{{ $any(state()).message }}</p>
    <button (click)="load()">Retry</button>
  }
  @case ('success') {
    <div class="grid">
      @for (p of $any(state()).data.data; track p.id) {
        <app-product-card [product]="p" />
      }
    </div>
  }
}
```

Retry just calls `load()` again, which sends a brand-new request. `$any` is a shortcut. To avoid it, use separate `loading`, `error` and `products` signals.

---

## 7. `HttpErrorResponse` in detail

| Field | Meaning |
|---|---|
| `status` | HTTP code. **`0` means no response at all**: offline, DNS failure, CORS block or server down |
| `statusText` | e.g. "Internal Server Error" |
| `error` | The response **body**. For a JSON API it's the parsed object, so `error.error.message` is the server's message |
| `message` | Angular's generic text ("Http failure response for..."), not user-friendly |
| `url` | Which request failed |

The confusing part is `error.error`. The outer `error` is the Angular wrapper, the inner `error` is what the server sent:

```json
// server sends 500 with body:
{ "message": "Database is down" }
// so e.error.message === "Database is down"
```

What to show the user:

- `0`: "You appear to be offline."
- `401`: redirect to login (usually handled globally in an interceptor).
- `404`: "Product not found."
- `422`: show field-level validation messages.
- `500+`: "Our servers had a problem. Try again." and log the details.

---

## 8. Testing the states

Add the query flag to **the API request URL**, not the browser address:

```ts
this.http.get('/api/products?delay=2000');   // loading text visible ~2s
this.http.get('/api/products?fail=500');     // forces the error UI + Retry
this.http.get('/api/products?failRate=0.3'); // 30% random failures: click Retry repeatedly
```

Remove them after testing. Real teams use mocks or Playwright network interception.

---

## 9. Pitfalls and real-world usage

1. **Search-as-you-type race condition.** The user types "s", "sh", "sho". Three requests go out, and the response for "s" might arrive last and overwrite the right results. `switchMap` unsubscribes from the previous request, which aborts it:

   ```ts
   query$.pipe(
     debounceTime(300),
     switchMap(q => this.productService.list({ page: 1, limit: 12, search: q }))
   )
   ```

2. **Double subscription.** Two `| async` pipes on the same `http.get()` send two requests. Subscribe once and keep the result in a signal.
3. **Keep HTTP calls in services**, not scattered across components.
4. **Interceptors are for cross-cutting concerns:** `Authorization: Bearer ...`, a global error toast, a loading bar, retry with backoff.
5. **Dev proxy / CORS.** If Angular runs on `:4200` and the API on another port, calling `/api/...` needs a proxy config (or CORS on the server). `status: 0` here is usually CORS.
6. **Newer alternative:** `httpResource()` is a signal-based wrapper that gives `value`, `isLoading` and `error` automatically. Learn plain `HttpClient` first, since it's built on it. Check the current docs for its stability in your Angular version.

---

## 10. Exercise checklist

- [ ] `provideHttpClient(withFetch())` is in `app.config.ts`
- [ ] Interfaces match the **real** JSON (open `/api/products` in the browser and compare)
- [ ] The service returns an `Observable<Paginated<Product>>` and doesn't subscribe itself
- [ ] The component shows loading, success and error states
- [ ] `?delay=2000` shows the loading text for about 2 seconds
- [ ] `?fail=500` shows the server's message and a working Retry button
- [ ] Bonus: `?failRate=0.3`, click Retry until it succeeds

---

## My notes

-

## Things that broke

-
