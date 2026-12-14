import { Injectable } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { Observable, of } from 'rxjs';

/**
 * M4: a custom preloading strategy. By default Angular downloads a lazy route only when the
 * user navigates to it. `PreloadAllModules` downloads everything right after startup, which
 * wastes bytes on the admin area nobody opens. This strategy preloads only routes that opt in:
 *
 *   { path: 'cart', data: { preload: true }, loadComponent: ... }
 */
@Injectable({ providedIn: 'root' })
export class SelectivePreloading implements PreloadingStrategy {
  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    return route.data?.['preload'] ? load() : of(null);
  }
}
