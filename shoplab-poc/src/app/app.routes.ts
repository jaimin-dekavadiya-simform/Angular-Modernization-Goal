import { Routes } from '@angular/router';
import { adminMatchGuard, authGuard } from './core/auth/auth.guard';

/**
 * Top-level routes only point at feature areas; each area owns its details.
 * `loadChildren` / `loadComponent` + dynamic `import()` = each area is its own lazy chunk,
 * downloaded the first time someone navigates there (and earlier if the preloading strategy says so).
 */
export const routes: Routes = [
  { path: '', loadChildren: () => import('./features/catalog/catalog.routes').then((m) => m.CATALOG_ROUTES) },
  {
    path: 'about',
    title: 'About · ShopLab',
    loadComponent: () => import('./features/about/about.page').then((m) => m.AboutPage),
  },
  {
    path: 'cart',
    title: 'Cart · ShopLab',
    data: { preload: true }, // small and likely next click: SelectivePreloading fetches it early
    loadComponent: () => import('./features/cart/cart.page').then((m) => m.CartPage),
  },
  {
    path: 'checkout',
    title: 'Checkout · ShopLab',
    canActivate: [authGuard],
    loadComponent: () => import('./features/checkout/checkout.page').then((m) => m.CheckoutPage),
  },
  {
    path: 'login',
    title: 'Sign in · ShopLab',
    loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'admin',
    canMatch: [adminMatchGuard],
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  {
    path: 'not-found',
    title: 'Not found · ShopLab',
    loadComponent: () => import('./features/about/not-found.page').then((m) => m.NotFoundPage),
  },
  { path: '**', redirectTo: 'not-found' },
];
