import { InjectionToken } from '@angular/core';

/**
 * M5: the API address is a dependency, not a hard-coded string.
 * Default is the local shoplab-api. Override it per environment in app.config.ts
 * (or per test with `{ provide: API_BASE_URL, useValue: '/fake' }`).
 */
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => 'http://localhost:3000/api',
});
