import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideClientHydration, withEventReplay, withIncrementalHydration } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding, withPreloading } from '@angular/router';

import { routes } from './app.routes';
import { authInterceptor, timingInterceptor } from './core/http/http-interceptors';
import { provideProductRepository } from './core/data/product-providers';
import { provideProductImageLoader } from './core/config/image-loader';
import { SelectivePreloading } from './core/config/selective-preloading';

/**
 * The composition root: every app-wide decision is made here, in one readable list.
 *
 * Change detection: there is no zone.js in angular.json "polyfills" and no provideZoneChangeDetection()
 * here, so since Angular 21 the app is ZONELESS by default. Signals, async pipe, markForCheck()
 * and event listeners tell Angular when to re-render; setTimeout and promises no longer do.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),

    // withComponentInputBinding: route params, query params and resolver data become component inputs.
    // withPreloading: after startup, fetch only the lazy routes marked `data: { preload: true }`.
    provideRouter(routes, withComponentInputBinding(), withPreloading(SelectivePreloading)),

    // Functional interceptors run in array order on the way out, reverse order on the way back.
    // withFetch: use the Fetch API instead of XHR (recommended with SSR).
    provideHttpClient(withFetch(), withInterceptors([timingInterceptor, authInterceptor])),

    // Hydration reuses the server-rendered DOM instead of rebuilding it.
    // Event replay: clicks made before hydration finishes are replayed afterwards.
    // Incremental hydration: `@defer (hydrate on ...)` blocks stay inert HTML until triggered.
    provideClientHydration(withEventReplay(), withIncrementalHydration()),

    provideProductRepository(),
    provideProductImageLoader(),
  ],
};
