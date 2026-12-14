import { Routes } from '@angular/router';
import { productResolver } from './product.resolver';

export const PRODUCT_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./product-list.component').then((m) => m.ProductListComponent) },
  {
    path: ':id',
    loadComponent: () => import('./product-detail.component').then((m) => m.ProductDetailComponent),
    resolve: { product: productResolver },
  },
];
