import { inject } from '@angular/core';
import { RedirectCommand, ResolveFn, Router } from '@angular/router';
import { catchError, of } from 'rxjs';
import { ProductRepository } from '../../core/data/product.repository';
import { Product } from '../../shared/models/shop.models';

/**
 * M2: a functional resolver. The router waits for it BEFORE activating the route, so the
 * component renders with its data already there (no loading flicker, and SSR gets it too).
 *
 * `RedirectCommand` (Angular 18+) lets a resolver redirect without throwing: an unknown id
 * (404 from the API) or a junk id ("/products/abc") lands on the not-found page.
 *
 * The result is bound to the component's `product` input by `withComponentInputBinding()`.
 */
export const productResolver: ResolveFn<Product | RedirectCommand> = (route) => {
  const repository = inject(ProductRepository);
  const router = inject(Router);
  const notFound = () => new RedirectCommand(router.parseUrl('/not-found'), { skipLocationChange: true });

  const id = Number(route.paramMap.get('id'));
  if (!Number.isInteger(id) || id < 1) return notFound();

  return repository.get(id).pipe(catchError(() => of(notFound())));
};
