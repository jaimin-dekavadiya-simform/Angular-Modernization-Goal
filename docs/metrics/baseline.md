# Metrics: ShopLab POC

**How to read this file:** rows marked ✅ are numbers I measured on this machine (build output, `curl`, browser console). Rows marked ☐ are **yours to fill**: Lighthouse needs a browser run you should do yourself (protocol in [m4-performance.md §7](../learnings/m4-performance.md)). Nothing here is invented; an empty cell means "not measured yet".

Environment: Windows 11, Node 24.11.1, Angular 21.2, production build (`npm run build`), SSR server `PORT=4200 npm run serve:ssr`, API `shoplab-api` on :3000.

## 1. Bundle size (production build) ✅

| Bundle | Raw | Transfer (gzip est.) |
| --- | --- | --- |
| **Initial total** (what every visitor downloads) | **397.12 kB** | **112.71 kB** |
| styles | 20.88 kB | 4.27 kB |
| Lazy: `admin-products-page` (Angular Material table, dialogs, form fields) | 277.23 kB | 50.94 kB |
| Lazy: `product-list-page` | 50.09 kB | 14.74 kB |
| Lazy: `login-page` (signal forms) | 36.01 kB | 10.05 kB |
| Lazy: `checkout-page` | 6.31 kB | 2.40 kB |
| Lazy: `product-detail-page` | 3.96 kB | 1.63 kB |
| Lazy: `cart-page` | 2.41 kB | 1.07 kB |
| Lazy: `reviews` (`@defer`) | 1.48 kB | 0.73 kB |
| Lazy: `related-products` (`@defer`) | 1.46 kB | 0.78 kB |

Reading it: Material alone is ~277 kB raw. Because `/admin` is a lazy route behind `canMatch`, **no visitor who isn't an admin ever downloads it**. If that route were eager, the initial bundle would grow by roughly that amount (estimate from the chunk size, **not** a measured rebuild).

## 2. Techniques and what was verified

| Technique | Evidence | Result |
| --- | --- | --- |
| Zoneless (no zone.js) | console `typeof Zone` | `"undefined"` ✅ |
| SSR | `curl localhost:4200/ \| grep -c "<app-product-card"` | 12 server-rendered cards ✅ (client-only: 0) |
| SSR per-product SEO | `curl /products/3` | `<title>4K Monitor · ShopLab</title>` present in HTML ✅ |
| Prerender | build log | "Prerendered 2 static routes" (`/about`, `/not-found`) ✅ |
| Hydration | browser console after load | no hydration errors ✅ |
| Slow reviews kept off the server | `curl /products/3` | only the placeholder text; reviews fetched in browser ✅ |
| `NgOptimizedImage` | first card `<img>` | `loading=eager`, `fetchpriority=high`, `srcset` 400w/800w; later images `lazy` ✅ |
| Custom preloading | `app.routes.ts` (`data.preload` on cart) | configured; compare in Network tab ☐ |
| Budget fails the build | set error to 300 kB | `bundle initial exceeded maximum budget … 397.12 kB`, exit code 1 ✅; restored to 600 kB |

## 3. Lighthouse / Core Web Vitals (YOU fill this) ☐

Production build, incognito, 3 runs, median. Change **one** thing at a time.

| Step | Perf score | LCP | CLS | TBT | Notes |
| --- | --- | --- | --- | --- | --- |
| Baseline (current POC, all techniques on) |  |  |  |  |  |
| Without SSR (`ng serve` client-only, or `RenderMode.Client` for `/`) |  |  |  |  | isolates SSR |
| Without `priority` on first image |  |  |  |  | isolates LCP hint |
| Without `@defer` for reviews (render `<app-reviews>` directly) |  |  |  |  | isolates defer |
| With `zone.js` polyfill added |  |  |  |  | isolates zoneless |

## 4. Reference point: legacy app ✅

`legacy-shop` (a different, tiny app) after the full upgrade: initial **275.79 kB raw / 78.77 kB transfer**. Not comparable to ShopLab (different features); recorded only so the capstone can quote the upgraded legacy build.
