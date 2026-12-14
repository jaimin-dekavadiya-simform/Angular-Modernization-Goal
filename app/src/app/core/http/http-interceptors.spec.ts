import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { API_BASE_URL } from '../config/api-base-url.token';
import { authInterceptor, timingInterceptor } from './http-interceptors';

describe('HTTP interceptors', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let auth: { token: () => string | null; isLoggedIn: () => boolean; logout: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    auth = { token: () => 'abc', isLoggedIn: () => true, logout: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([timingInterceptor, authInterceptor])),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'http://api.test/api' },
        { provide: AuthService, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('adds Authorization and X-Request-Id to API calls', () => {
    http.get('http://api.test/api/products').subscribe();
    const req = controller.expectOne('http://api.test/api/products');
    expect(req.request.headers.get('Authorization')).toBe('Bearer abc');
    expect(req.request.headers.get('X-Request-Id')).toMatch(/^req-\d+$/);
    req.flush({});
  });

  it('never leaks the token to other hosts', () => {
    http.get('https://other.example/data').subscribe();
    const req = controller.expectOne('https://other.example/data');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('logs out and redirects to /login on 401 when a session existed', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    http.get('http://api.test/api/orders').subscribe({ error: () => undefined });
    controller.expectOne('http://api.test/api/orders').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.logout).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/login'], expect.anything());
  });
});
