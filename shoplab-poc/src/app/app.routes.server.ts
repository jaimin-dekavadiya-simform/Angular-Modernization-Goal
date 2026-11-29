import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Pick a rendering strategy per route:
 *  - Prerender: HTML generated once at build time (static, fastest). For pages with no per-user data.
 *  - Server:    HTML generated per request (fresh data, SEO). For catalog and product pages.
 *  - Client:    no server HTML, a plain SPA route. For user-specific pages that need localStorage.
 */
export const serverRoutes: ServerRoute[] = [
  { path: 'about', renderMode: RenderMode.Prerender },
  { path: 'not-found', renderMode: RenderMode.Prerender },
  { path: 'cart', renderMode: RenderMode.Client },
  { path: 'checkout', renderMode: RenderMode.Client },
  { path: 'login', renderMode: RenderMode.Client },
  { path: 'admin', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Server },
];
