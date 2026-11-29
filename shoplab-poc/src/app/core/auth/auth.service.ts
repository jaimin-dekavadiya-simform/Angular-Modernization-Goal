import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { tap } from 'rxjs';
import { AuthUser } from '../../shared/models/shop.models';
import { API_BASE_URL } from '../config/api-base-url.token';

interface Session {
  token: string;
  user: AuthUser;
}

interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}

const STORAGE_KEY = 'shoplab.session';

/**
 * M2 + M3: every dependency comes from `inject()` (no constructor parameters), and state is a
 * signal. Readers use `isLoggedIn()` / `user()`; nobody can mutate the session from outside.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly session = signal<Session | null>(this.restore());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly token = computed(() => this.session()?.token ?? null);
  readonly isLoggedIn = computed(() => this.session() !== null);
  readonly isAdmin = computed(() => this.user()?.role === 'admin');

  login(email: string, password: string) {
    return this.http
      .post<LoginResponse>(`${this.baseUrl}/auth/login`, { email, password })
      .pipe(tap((res) => this.setSession({ token: res.accessToken, user: res.user })));
  }

  logout(): void {
    this.setSession(null);
  }

  /**
   * Write-through: update the signal AND storage in the same tick. (An effect() would persist
   * later, and a hard navigation right after login could outrun it and lose the session.)
   */
  private setSession(value: Session | null): void {
    this.session.set(value);
    if (!this.isBrowser) return;
    try {
      if (value) localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* storage blocked (private mode): the session just lives in memory */
    }
  }

  private restore(): Session | null {
    if (!this.isBrowser) return null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Session) : null;
    } catch {
      return null;
    }
  }
}
