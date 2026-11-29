import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'products' },
  { path: 'products', loadChildren: () => import('./products/products.routes').then((m) => m.PRODUCT_ROUTES) },
  { path: 'admin', loadComponent: () => import('./admin/admin.component').then((m) => m.AdminComponent), canActivate: [authGuard] },
  { path: 'login', loadComponent: () => import('./admin/login.component').then((m) => m.LoginComponent) },
];
