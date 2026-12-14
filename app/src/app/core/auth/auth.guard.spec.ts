import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlSegment, UrlTree, provideRouter } from '@angular/router';
import { adminMatchGuard, authGuard } from './auth.guard';
import { AuthService } from './auth.service';

describe('functional guards', () => {
  let router: Router;
  const state = (url: string) => ({ url }) as RouterStateSnapshot;

  function setup(user: { role: 'admin' | 'customer' } | null) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: { isLoggedIn: () => user !== null, isAdmin: () => user?.role === 'admin' },
        },
      ],
    });
    router = TestBed.inject(Router);
  }

  // A functional guard is a plain function: call it inside an injection context.
  const runAuth = (url: string) =>
    TestBed.runInInjectionContext(() => authGuard({} as ActivatedRouteSnapshot, state(url)));
  const runAdmin = (path: string) =>
    TestBed.runInInjectionContext(() => adminMatchGuard({} as never, [new UrlSegment(path, {})]));

  it('authGuard lets a logged-in user through', () => {
    setup({ role: 'customer' });
    expect(runAuth('/checkout')).toBe(true);
  });

  it('authGuard redirects anonymous users to /login with the return url', () => {
    setup(null);
    const result = runAuth('/checkout') as UrlTree;
    expect(router.serializeUrl(result)).toBe('/login?returnUrl=%2Fcheckout');
  });

  it('adminMatchGuard: anonymous -> login, customer -> home, admin -> allowed', () => {
    setup(null);
    expect(router.serializeUrl(runAdmin('admin') as UrlTree)).toBe('/login?returnUrl=%2Fadmin');

    TestBed.resetTestingModule();
    setup({ role: 'customer' });
    expect(router.serializeUrl(runAdmin('admin') as UrlTree)).toBe('/');

    TestBed.resetTestingModule();
    setup({ role: 'admin' });
    expect(runAdmin('admin')).toBe(true);
  });
});
