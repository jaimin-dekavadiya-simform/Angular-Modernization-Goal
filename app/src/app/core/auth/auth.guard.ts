import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Router, UrlSegment } from '@angular/router';
import { AuthService } from './auth.service';

/**
 * M2: a functional guard is just a function that runs in an injection context,
 * so `inject()` works inside it. No class, no `implements CanActivate`.
 *
 * Return value: `true` = allow, `UrlTree` = redirect, `false` = cancel navigation.
 */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isLoggedIn()
    ? true
    : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

/**
 * `canMatch` runs BEFORE the lazy chunk is downloaded, so a visitor who may not enter
 * /admin never even fetches the admin code. `canActivate` runs after the chunk is loaded.
 */
export const adminMatchGuard: CanMatchFn = (_route, segments: UrlSegment[]) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLoggedIn()) {
    const returnUrl = '/' + segments.map((s) => s.path).join('/');
    return router.createUrlTree(['/login'], { queryParams: { returnUrl } });
  }
  return auth.isAdmin() ? true : router.createUrlTree(['/']);
};
