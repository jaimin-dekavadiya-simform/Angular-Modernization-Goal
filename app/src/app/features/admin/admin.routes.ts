import { Routes } from '@angular/router';
import { PRICE_FORMAT } from '../../shared/pipes/price-format.pipe';

/**
 * M5: hierarchical injectors in one line. `providers` on a route creates an environment injector
 * for this route subtree only. Everything below (components, their pipes) sees the override;
 * everything outside still gets the root default. So the same `priceFormat` pipe prints
 * "$12.00" in the catalog and "USD 12.00" here.
 */
export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    title: 'Admin · ShopLab',
    providers: [{ provide: PRICE_FORMAT, useValue: { currency: 'USD', display: 'code' } }],
    loadComponent: () => import('./admin-products.page').then((m) => m.AdminProductsPage),
  },
];
