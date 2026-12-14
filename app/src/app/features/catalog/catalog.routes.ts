import { Routes } from '@angular/router';
import { productResolver } from './product.resolver';

/**
 * Each page is its own lazy chunk (`loadComponent`). `title` sets document.title; the resolver
 * result is bound to the component's `product` input.
 */
export const CATALOG_ROUTES: Routes = [
  {
    path: '',
    title: 'Catalog · ShopLab',
    loadComponent: () => import('./product-list.page').then((m) => m.ProductListPage),
  },
  {
    path: 'products/:id',
    resolve: { product: productResolver },
    loadComponent: () => import('./product-detail.page').then((m) => m.ProductDetailPage),
  },
];
