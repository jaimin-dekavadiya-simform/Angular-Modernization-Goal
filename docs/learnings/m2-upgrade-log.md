# Milestone 2 - Upgrade log: Angular 16 -> 21 (legacy-shop)

Everything below was actually run on this machine (Windows, Git Bash). The app is `legacy-shop/` (repo root). Full per-step diffs and raw CLI logs are in `docs/upgrade-log/` (`step-NN-*.diff`, `.stat.txt`, `.update.log`, `.build.log`). No git commits were made; snapshots of each state were kept outside the repo and diffed with `git diff --no-index`.

## 0. The starting app (v16, built "the old way")

Generated with `npx @angular/cli@16 new legacy-shop --standalone=false --routing --style=css --skip-git` (Node 18.20.8). I then hand-wrote ~20 small files: `AppModule`, `AppRoutingModule`, a lazy `ProductsModule` + `ProductsRoutingModule`, `SharedModule` declaring `PriceFormatPipe`, `ProductListComponent` / `ProductDetailComponent` (`*ngIf`, `*ngFor`, `ngSwitch`, `ngClass`, constructor injection), `ProductService`, `AuthService`, `CartService` (`BehaviorSubject`), class-based `AuthGuard` (`CanActivate`), `ProductResolver` (`Resolve`), `AuthInterceptor` (`HttpInterceptor` via `HTTP_INTERCEPTORS`). `ng build` passed on v16. The backend was never started; only its URLs/response shape are used.

## (a) Summary table

| # | Step | Versions after | Node | Command | Result | Time* |
|---|------|----------------|------|---------|--------|-------|
| 1 | v16 baseline | core 16.2.12, TS 5.1, zone 0.13 | 18.20.8 | `npx @angular/cli@16 new ...` + `npm install` | build OK | ~1.3 min scaffold + 2 min install |
| 2 | 16 -> 17 | core 17.3.12, CLI 17.3.17, TS 5.4.5, zone 0.14.10 | 18.20.8 | `npx --yes @angular/cli@17 update @angular/core@17 @angular/cli@17 --allow-dirty` | build OK | ~2.6 min |
| 3 | 17 -> 18 | core 18.2.14, CLI 18.2.21 | 18.20.8 | same with `@18` | build OK | ~2.9 min |
| 4 | 18 -> 19 | core 19.2.25, CLI 19.2.27, TS 5.8.3, zone 0.15.1 | 18.20.8 | same with `@19` | build OK | ~3.5 min |
| 5 | 19 -> 20 | core 20.3.35, CLI 20.3.43 | 24.11.1 | same with `@20` | build OK | ~3.1 min |
| 6 | 20 -> 21 | core 21.2.26, CLI 21.2.31, TS 5.9.3 | 24.11.1 | same with `@21` | build OK | see note below |
| 7 | `use-application-builder` | adds `@angular/build` 21.2.31 | 24.22.3 | `npx --yes @angular/cli@21 update @angular/cli --name use-application-builder --allow-dirty` | build OK (esbuild builder) | ~1 min |
| 8 | standalone x3 (convert / prune / bootstrap) | | 24.22.3 | `ng generate @angular/core:standalone --mode=... --path=src` | build OK | <1 min each |
| 9 | control-flow, inject, route-lazy-loading, self-closing-tag, router-testing-module, common-to-standalone, ngclass-to-class, signals, cleanup-unused-imports | | 24.22.3 | `ng generate @angular/core:<name>` | build OK | seconds each |
| 10 | Hand work: functional guard/resolver/interceptor, routes + app.config, remove last NgModules | | 24.22.3 | editor | build OK | - |

\* Times are `date` stamps around each command, including the npm install. **Step 6 note:** the stamps show ~64 minutes, which is NOT a real measure of the upgrade: my session was stalled while the v21 install ran. Treat v21 as similar to the others (a few minutes). Also, for step 2 (v17) I only kept the tail of the CLI output, so there is no `step-01-v17.update.log`; the changes themselves are fully in `step-01-v17.diff`.

## (b) Per-step detail

### Step 2: 16 -> 17 (diff: `step-01-v17.diff`)
- Command: `npx --yes @angular/cli@17 update @angular/core@17 @angular/cli@17 --allow-dirty` (Node 18.20.8 was enough).
- Migrations that ran: CLI: replace `@nguniversal` builders (no change), replace deprecated `angular.json` options (**changed**: `browserTarget` -> `buildTarget`), browser-sync dependency (no change). Core: control-flow `@`/`}` escaping (no change), TransferState import move (no change), remove `useJit` compiler option (no change), invalid two-way bindings (no change).
- Files changed: `angular.json`, `package.json` only. zone.js was bumped by `ng update` itself (0.13 -> 0.14.10); rxjs was untouched (~7.8).
- Problems: none.

### Step 3: 17 -> 18 (`step-02-v18.diff`, `step-02-v18.update.log`)
- Same command with `@18`. Node 18.20.8 (>=18.19) worked.
- Migrations: two-way binding (none), **"Replace deprecated HTTP related modules with provider functions"** changed `app.module.ts`: `HttpClientModule` became `provideHttpClient(withInterceptorsFromDi())` (this is why the class-based interceptor kept working), `afterRender` phase (none), `BootstrapContext` for SSR (none).
- It printed an *optional* migration `use-application-builder` (not run until step 7).
- Files: `package.json`, `src/app/app.module.ts`.

### Step 4: 18 -> 19 (`step-03-v19.diff`)
- Migration **"Updates non-standalone Directives, Component and Pipes to `standalone:false`..."** touched 6 files: every declared component/pipe got an explicit `standalone: false`. Reason: in v19 standalone became the default, so existing NgModule-declared classes must say they are not standalone. Other migrations (PendingTasks, BootstrapContext) changed nothing. An optional `provide-initializer` migration was offered; not applicable (no APP_INITIALIZER used).
- `ng update` bumped TypeScript 5.4 -> 5.8 and zone.js 0.14 -> 0.15.1.
- Files: `package.json` + the 6 component/pipe files.

### Step 5: 19 -> 20 (`step-04-v20.diff`) - switched to Node 24.11.1
- Node 18 cannot run the v20 CLI (needs >=20.19). I used the system Node 24.11.1.
- Migrations: CLI: "Update workspace generation defaults to maintain previous style guide behavior" (**changed** `angular.json`; v20 changed generated file naming and this keeps the old behaviour), `moduleResolution: bundler` (**changed** `tsconfig.json`), SSR migrations and default-karma-config removal (none). Core: `DOCUMENT` import move, `InjectFlags`, `TestBed.get` (none). Optional ones offered: `control-flow-migration`, `router-current-navigation`.
- Files: `angular.json`, `package.json`, `tsconfig.json`.

### Step 6: 20 -> 21 (`step-05-v21.diff`)
- Node 24.11.1 worked for this command (temporary CLI installed was 21.2.31).
- Migrations: **"Migrates deprecated bootstrap options to providers"** changed `src/main.ts` (it now passes `applicationProviders: [provideZoneChangeDetection()]`; v21 apps are zoneless by default, so this keeps the zone.js behaviour explicit). **The control-flow migration ran automatically** in v21 and converted `*ngIf/*ngFor/ngSwitch` in two templates to `@if/@for/@switch` (so the later `control-flow` run said "Nothing to be done"). `Router.lastSuccessfulNavigation` migration (none). `tsconfig.json` also changed slightly (see the diff).
- Gotcha: afterwards, running `ng update` with the local CLI tried to fetch the "latest" CLI (v22), which refused Node 24.11.1 ("requires v22.22.3 or v24.15.0 or v26"). Fix: use Node 24.22.3 (the second unpacked toolchain) and pin the CLI with `npx @angular/cli@21`.

### Step 7: switch to the application builder (`step-06-app-builder.diff`)
- `ng update @angular/cli --name use-application-builder`. It is an *optional* migration: it is listed from v17/v18 on but never runs unless asked. I ran it **after** reaching v21 to avoid mixing two changes; it could be run as early as v17.
- Changed `angular.json` (builder `@angular-devkit/build-angular:browser` -> `@angular/build:application`, etc.), `package.json` (swapped `@angular-devkit/build-angular` for `@angular/build`), `tsconfig.json`. The tool warned that output moves from `dist/legacy-shop` to `dist/legacy-shop/browser` (check your deployment pipeline).
- Observed: first build 37 s (cold), later builds 3-6 s (webpack builder: 16-27 s). Initial bundle 291 kB raw vs 423 kB before.

### Step 8: standalone schematic, three modes, in order (`step-07a/b/c-*.diff`)
- `ng generate @angular/core:standalone --mode=convert-to-standalone --path=src`: removed `standalone: false` and added `imports: [...]` to each component/pipe, moved module declarations to imports (9 files).
- `--mode=prune-ng-modules`: deleted only `SharedModule` (it became empty). It did **not** delete `ProductsModule`, `ProductsRoutingModule`, `AppRoutingModule` because they still hold routing (`forRoot` / `forChild`).
- `--mode=standalone-bootstrap`: deleted `app.module.ts`, rewrote `main.ts` to `bootstrapApplication(AppComponent, { providers: [importProvidersFrom(BrowserModule, AppRoutingModule), {provide: HTTP_INTERCEPTORS...}, provideHttpClient(withInterceptorsFromDi())] })`. Build passed. Three NgModules still remained.

### Step 9: other schematics (`step-08-inject.diff`, `step-09-other-schematics.diff`, logs `step-08*/09*.log`)

| Schematic | Effect here |
|---|---|
| `control-flow` | Nothing to be done (already done by the v21 `ng update`) |
| `inject` | constructors -> `inject()` in 9 files (services, guard, interceptor, resolver, components) |
| `route-lazy-loading` | 8 routes: `component: X` -> `loadComponent: () => import(...)`, 0 skipped |
| `self-closing-tag` | `<router-outlet></router-outlet>` -> `<router-outlet />` |
| `router-testing-module-migration` | `RouterTestingModule` -> `RouterModule` in the spec (I later hand-edited it to `provideRouter([])`) |
| `common-to-standalone` | 0 references (nothing to do) |
| `ngclass-to-class` | 2 `[ngClass]` -> `[class.low-stock]` bindings (optional style modernisation) |
| `signals` (input + output + queries combined) | no `@Input/@Output/@ViewChild` in the app, so 0 migrated |
| `cleanup-unused-imports` | no unused imports found (this one rejects `--path`) |

Not run separately: `signal-input`, `outputs`, `signal-queries` (covered by `signals`, nothing to migrate); `ngstyle-to-style` (no `ngStyle`).
The control-flow migration used `track p` (identity). I changed it by hand to `track p.id`; the schematic cannot know your key.

### Step 10: what the schematics do NOT do (by hand, `step-10-manual-functional.diff`)
- Class `AuthGuard` -> `authGuard: CanActivateFn` using `inject()`.
- Class `ProductResolver` -> `productResolver: ResolveFn<Product>`.
- Class `AuthInterceptor` -> `authInterceptor: HttpInterceptorFn`, registered via `provideHttpClient(withInterceptors([authInterceptor]))` (replaces `HTTP_INTERCEPTORS` + `withInterceptorsFromDi()`).
- Deleted `AppRoutingModule`, `ProductsRoutingModule`, `ProductsModule`; created `app.routes.ts`, `products/products.routes.ts` (`PRODUCT_ROUTES`, used by `loadChildren`), `app.config.ts` (`provideRouter`, `provideHttpClient`, `provideZoneChangeDetection`). Rewrote `main.ts` to `bootstrapApplication(AppComponent, appConfig)`.
- `CartService` and `AuthService` still use `BehaviorSubject` on purpose (Milestone 3 covers signals).

## (c) Playbook (checklist)

1. Commit/stash first so each `ng update` diff is reviewable. (I had no git here, so I used `--allow-dirty` plus folder snapshots and `git diff --no-index`.)
2. Check which Node each major needs; the CLI error tells you. Here: 16-19 ran on Node 18.20.8, 20-21 on Node 24.x. In real life use a Node version manager.
3. Upgrade **one major at a time**: `npx @angular/cli@N update @angular/core@N @angular/cli@N`. Never skip a major.
4. After each major: `ng build`, read the migrations list in the output, then commit.
5. `ng update` bumped TypeScript and zone.js itself every time; `--force` was never needed. This app has only Angular packages + rxjs; a real app with Material/NgRx/etc. must bump those in the same step.
6. Expect these automatic changes: v17 `browserTarget` -> `buildTarget`; v18 `HttpClientModule` -> `provideHttpClient(...)`; v19 `standalone: false` added everywhere; v20 tsconfig `moduleResolution: bundler`; v21 control-flow + explicit zone bootstrap provider.
7. Run the optional `use-application-builder` once on a recent version (note the new `dist/<name>/browser` output path).
8. On the latest version, run code schematics in order: `standalone` (convert -> prune -> bootstrap), `control-flow` (if not already done), `inject`, `route-lazy-loading`, `self-closing-tag`, `cleanup-unused-imports`, then optional signals ones. Build after each.
9. Finish by hand what schematics skip: functional guards/resolvers/interceptors, leftover NgModules (routing modules), `track` expressions, tests.
10. Final greps for `NgModule`, `*ngIf`, `*ngFor`, `constructor(`; then build.

## (d) What the tools did vs. what I did by hand

| Task | Tool did it | By hand |
|---|---|---|
| Bump Angular/TS/zone packages | `ng update` | - |
| angular.json / tsconfig fixes per major | `ng update` migrations | - |
| `HttpClientModule` -> `provideHttpClient` | v18 migration | - |
| `standalone: false` bookkeeping (v19) | migration | - |
| NgModule components -> standalone | `standalone` schematic | - |
| Remove `AppModule`, bootstrap with `bootstrapApplication` | `standalone-bootstrap` | - |
| Remove routing modules / `ProductsModule` | not done by any tool | yes: `*.routes.ts` + `app.config.ts` |
| `*ngIf/*ngFor/ngSwitch` -> `@if/@for/@switch` | v21 `ng update` (and `control-flow`) | `track p.id` |
| constructor -> `inject()` | `inject` schematic | - |
| eager routes -> `loadComponent` | `route-lazy-loading` | - |
| Class guard/resolver/interceptor -> functional | not done by any tool | yes |
| `HTTP_INTERCEPTORS` -> `withInterceptors` | not done by any tool | yes |
| BehaviorSubject -> signals | not done | left for Milestone 3 |
| Webpack builder -> esbuild application builder | `use-application-builder` | - |
| Spec files | partly (`router-testing-module`) | `provideRouter([])` |

## (e) Final verification

- Versions (package.json): `@angular/*` ^21.2.26, CLI/build ^21.2.31, TypeScript ~5.9.3, zone.js ~0.15.1, rxjs ~7.8.0.
- `npx ng build` on the final state (Node 24.22.3): "Application bundle generation complete", output `dist/legacy-shop`, with lazy chunks `product-list-component`, `product-detail-component`, `login-component`, `admin-component`, `products-routes`. Every intermediate state (17, 18, 19, 20, 21, app-builder, after the standalone modes, after the final hand edits) also built; build logs for 17-21 and app-builder are in `docs/upgrade-log/step-*.build.log`.
- Spec type-check: `npx tsc -p tsconfig.spec.json --noEmit` printed no errors.
- Grep counts in `legacy-shop/src` (final): `NgModule` 0; `*ngIf` 0; `*ngFor` 0; `ngSwitch` 0; `ngClass` 0; `implements CanActivate|Resolve|HttpInterceptor` 0; `constructor(` 0; `BehaviorSubject` 4 occurrences (AuthService token + CartService, intentional).
- Leftover: `@angular/platform-browser-dynamic` is still in `package.json` though no longer used (safe to remove; I did not).

## (f) Honest limitations

- **Nothing was run in a browser.** No `ng serve`, no Karma tests, and the backend was not running. API calls, the guard redirect, the resolver, the interceptor header and the cart were never exercised. "Works" here means "compiles and type-checks".
- The app is tiny and has no Material, NgRx, SSR, i18n or third-party libs, so the usual peer-dependency pain never showed up. A real app will be slower and noisier.
- The v21 timing is unreliable (session stall); v17's raw CLI output was only partly saved.
- I needed Node 24.22.3 (not 24.11.1) for the `use-application-builder` run, because `ng update` fetched the latest CLI (v22) which demands a newer Node.
- zone.js is still in use (`provideZoneChangeDetection()`); going zoneless is not part of this milestone.
- `package-lock.json` changes are not diffed (excluded from snapshots for size); snapshots live in the session scratchpad, not in the repo.
