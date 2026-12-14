import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject, isDevMode } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { API_BASE_URL } from '../config/api-base-url.token';

let requestCounter = 0;

/**
 * M2: logs how long each API call took and tags it with a request id.
 * Registered FIRST in `withInterceptors([...])`, so it wraps everything else and measures
 * the whole chain (including the auth interceptor).
 */
export const timingInterceptor: HttpInterceptorFn = (req, next) => {
  const baseUrl = inject(API_BASE_URL);
  if (!req.url.startsWith(baseUrl)) return next(req);

  const id = `req-${++requestCounter}`;
  const started = performance.now();
  const tagged = req.clone({ setHeaders: { 'X-Request-Id': id } });

  return next(tagged).pipe(
    finalize(() => {
      if (isDevMode()) {
        const ms = Math.round(performance.now() - started);
        console.debug(`[http] ${id} ${req.method} ${req.url} ${ms}ms`);
      }
    }),
  );
};

/**
 * M2: adds the Bearer token to API calls only (never leak it to other hosts) and reacts to
 * 401 by logging out and sending the user to /login. Requests are immutable, hence `clone`.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const baseUrl = inject(API_BASE_URL);

  const token = auth.token();
  const outgoing =
    token && req.url.startsWith(baseUrl)
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

  return next(outgoing).pipe(
    catchError((error: unknown) => {
      // A 401 on /auth/login just means "wrong password"; only react when we HAD a session.
      if (error instanceof HttpErrorResponse && error.status === 401 && auth.isLoggedIn()) {
        auth.logout();
        void router.navigate(['/login'], {
          queryParams: { returnUrl: router.url, reason: 'expired' },
        });
      }
      return throwError(() => error);
    }),
  );
};
