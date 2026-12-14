# Legacy App Migration: Angular 16 → 21

A simple summary of what we did to migrate `legacy-shop/`.
(Full details: `docs/learnings/m2-upgrade-log.md`. Raw diffs and logs: `docs/upgrade-log/`.)

## 1. The starting point

- Small shop app built "the old way" on **Angular 16**.
- Used `NgModule`s: `AppModule`, `AppRoutingModule`, lazy `ProductsModule`, `SharedModule`.
- Templates used `*ngIf`, `*ngFor`, `ngSwitch`, `ngClass`.
- Constructor injection everywhere.
- Class-based guard, resolver and HTTP interceptor.
- `CartService` and `AuthService` used `BehaviorSubject`.
- Build passed on v16. This was the baseline.

## 2. The approach

- Upgraded **one major version at a time** (never skipped): 16 → 17 → 18 → 19 → 20 → 21.
- Command each time: `npx @angular/cli@N update @angular/core@N @angular/cli@N`.
- Ran `ng build` after every step so a break was easy to find.
- Saved each step's diff and logs in `docs/upgrade-log/`.

## 3. Version upgrades (done by `ng update`)

| Step | What changed automatically |
|------|----------------------------|
| 16 → 17 | `browserTarget` renamed to `buildTarget` in `angular.json` |
| 17 → 18 | `HttpClientModule` replaced by `provideHttpClient(withInterceptorsFromDi())` |
| 18 → 19 | Added `standalone: false` to every existing component and pipe (standalone became the default) |
| 19 → 20 | `moduleResolution: bundler` in tsconfig, and the old file-naming style kept in `angular.json` |
| 20 → 21 | `*ngIf/*ngFor/ngSwitch` converted to `@if/@for/@switch`, and an explicit `provideZoneChangeDetection()` added in `main.ts` |

- TypeScript and zone.js were bumped by `ng update` too (final: TS 5.9, zone.js 0.15).
- Node 18 was enough up to v19. v20 and v21 needed Node 24.

## 4. Build system switch

- Ran the optional `use-application-builder` migration.
- Moved from the webpack builder to the faster **esbuild application builder** (`@angular/build`).
- Builds got much faster (webpack 16–27 s, esbuild 3–6 s after the first build).
- Output folder changed to `dist/legacy-shop/browser` (check the deployment pipeline).

## 5. Move to standalone (done by schematics)

1. `standalone --mode=convert-to-standalone`: components and pipes now use `imports: [...]`.
2. `standalone --mode=prune-ng-modules`: removed the empty `SharedModule`.
3. `standalone --mode=standalone-bootstrap`: removed `AppModule`, `main.ts` now uses `bootstrapApplication`.

## 6. Other code modernisation (schematics)

- **`inject`**: constructors changed to `inject()` in 9 files.
- **`route-lazy-loading`**: 8 routes now use `loadComponent: () => import(...)`.
- **`self-closing-tag`**: `<router-outlet />`.
- **`ngclass-to-class`**: 2 `[ngClass]` bindings became `[class.low-stock]`.
- **`router-testing-module-migration`**: replaced `RouterTestingModule`.
- No changes needed: `common-to-standalone`, `cleanup-unused-imports`, `signals` (inputs/outputs/queries).

## 7. What we did by hand (tools can't do this)

- Class `AuthGuard` → functional `authGuard` (`CanActivateFn`).
- Class `ProductResolver` → functional `productResolver` (`ResolveFn`).
- Class `AuthInterceptor` → functional `authInterceptor` (`HttpInterceptorFn`), registered with `provideHttpClient(withInterceptors([...]))`.
- Deleted the last NgModules: `AppRoutingModule`, `ProductsRoutingModule`, `ProductsModule`.
- Created `app.routes.ts`, `products/products.routes.ts` and `app.config.ts`.
- `main.ts` is now just `bootstrapApplication(AppComponent, appConfig)`.
- Changed `track p` to `track p.id` in `@for` (the tool can't know the right key).
- Fixed the spec to use `provideRouter([])`.

## 8. The result

- Angular **21.2**, TypeScript 5.9, zone.js 0.15, rxjs 7.8.
- Final code check: 0 `NgModule`, 0 `*ngIf`, 0 `*ngFor`, 0 `ngSwitch`, 0 `ngClass`, 0 constructor injection, 0 class-based guards/resolvers/interceptors.
- Final build is green, with lazy chunks for product list, product detail, login, admin and product routes.
- Initial bundle: **275.79 kB raw / 78.77 kB transfer**.
- Spec files type-check with no errors.

## 9. Gotchas we hit

- `ng update` on the latest CLI (v22) refused Node 24.11.1. Fix: use Node 24.22.3 and pin `npx @angular/cli@21`.
- The app builder moves output to `dist/<name>/browser`.
- Routing modules are not removed by any schematic, so that was manual.

## 10. Honest limitations

- "Works" means **it compiles and type-checks**. We did not run it in a browser, run Karma tests, or start the backend.
- The app is tiny (no Material, NgRx, SSR or i18n), so a real app will be harder.
- `BehaviorSubject` is still used in `AuthService` and `CartService` (to be moved to signals later).
- zone.js is still on (`provideZoneChangeDetection()`); going zoneless was not part of this migration.
- `@angular/platform-browser-dynamic` is still in `package.json` but unused (safe to remove).

## 11. Quick playbook for the next migration

1. Commit first, so each diff is reviewable.
2. Check Node requirements for each major.
3. Upgrade one major at a time and build after each.
4. Read the migrations list in the output.
5. On the latest version, run the schematics: standalone → control-flow → inject → route-lazy-loading → self-closing-tag → cleanup-unused-imports.
6. Finish the rest by hand: functional guards/resolvers/interceptors, leftover NgModules, `track` keys, tests.
7. Grep for `NgModule`, `*ngIf`, `*ngFor`, `constructor(`, then build.
