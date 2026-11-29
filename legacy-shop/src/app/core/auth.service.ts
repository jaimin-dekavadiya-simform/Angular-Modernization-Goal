import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { LoginResponse } from './models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);

  private token$ = new BehaviorSubject<string | null>(null);

  get token(): string | null {
    return this.token$.value;
  }

  isLoggedIn(): boolean {
    return !!this.token$.value;
  }

  login(email: string, password: string): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>('http://localhost:3000/api/auth/login', { email, password })
      .pipe(tap((res) => this.token$.next(res.accessToken)));
  }

  logout(): void {
    this.token$.next(null);
  }
}
