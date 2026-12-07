# Milestone 2 Guide: Modern Foundations & the Upgrade Path

> A self-contained guide for **Milestone 2** of the ShopLab roadmap. It assumes basic programming and JavaScript, plus your M0/M1 notes. Read it once top to bottom, then revise with sections 10 (cheat sheet) and 11 (self-check).

**Written for:** Angular **21.2** (the version in `shoplab-poc`, `legacy-shop` and `angular-practice`), with notes on Angular **22**, the current major as of December 2026.
**Companion files:** [ROADMAP.md → Milestone 2](../ROADMAP.md) · [m2-upgrade-path.md](../learnings/m2-upgrade-path.md) (workbook) · [m2-upgrade-log.md](../learnings/m2-upgrade-log.md) (the real 16 → 21 run) · code in [`shoplab-poc/`](../../shoplab-poc) and [`legacy-shop/`](../../legacy-shop).

> **Version honesty box.** Checked against angular.dev (docs built at v22.3.2):
> 1. **Support policy changed at v22.** Your workbook says "a major every 6 months, 18 months of support". That was true up to v21. Current docs: a major every **12 months**, supported **24 months** (12 active + 12 LTS). See §4.1.
> 2. **Your repo is on v21; the current major is v22.** v22 needs Node `^22.22.3 || ^24.15.0 || ^26.0.0` and TypeScript 6. Your upgrade log already hit a Node wall.
> 3. **Not verified:** the detailed list of v22 breaking changes (the official blog returned HTTP 403). Read the interactive [update guide](https://angular.dev/update-guide) before any real upgrade.

---

## 1. What you will be able to do after this

1. **Explain** Angular's release rhythm and support states; decide if a version is safe in production.
2. **Upgrade** an old app (v16) to the current version **one major at a time** with `ng update`, and say why skipping majors is bad.
3. **Switch** from the webpack builder to the esbuild/Vite *application builder*.
4. **Convert** NgModules to standalone (schematic and by hand) and know the two jobs an NgModule did.
5. **Replace** `*ngIf`/`*ngFor`/`ngSwitch` with `@if`/`@for`/`@switch`, choosing a correct `track`.
6. **Use** `inject()` instead of constructor injection, and know where it is allowed (the *injection context*).
7. **Write** functional guards, resolvers and HTTP interceptors, and explain their execution order.
8. **Review** a migration diff (schematic or AI) with a checklist.

---

## 2. Prerequisites refresher (short)

| Concept | What you need for M2 |
|---|---|
| **Decorator / metadata** | `@Component({...})`, `@Pipe({...})` tag a class with configuration. `implements SomeInterface` is only a compile-time check; interfaces vanish in the JS output. M2's big shift is "class implementing an interface" → "plain function". |
| **Service / provider / token** | A *service* holds shared logic. A *provider* tells the injector how to create something. A *token* is the key you ask with (usually a class; or an `InjectionToken` such as ShopLab's `API_BASE_URL`). `@Injectable({ providedIn: 'root' })` = one app-wide, lazily created singleton. |
| **Injector** | Creates and caches dependencies. Injectors form a tree; a child asks its parent when it cannot answer. No provider anywhere → `NG0201: No provider for X`. (M5 goes deep.) |
| **NgModule (old)** | A class (`@NgModule({ declarations, imports, exports, providers, bootstrap })`). Two jobs: **compilation scope** (what templates may use: `declarations/imports/exports`) and **DI configuration** (`providers`). §4.4 splits them. |
| **Build** | `ng build` = **compile** (TS + templates → JS), **bundle** (join files), **optimize** (tree-shaking = drop unused code, minify). Old bundler: **webpack**. New: **esbuild**. Dev server (`ng serve`): old webpack-dev-server, new **Vite**. A **chunk** is one output file; **lazy loading** downloads a chunk only when needed. |
| **HTTP** | Request (method, URL, headers, body) → response (status, headers, body). `401` = not logged in; `403` = known but not allowed. `Authorization: Bearer <token>` is a typical header. |
| **Observable (RxJS)** | A lazy stream of 0+ values; nothing happens until `.subscribe()`. `HttpClient.get()` emits once, then completes. `tap` peeks, `catchError` recovers, `finalize` runs on complete/error/unsubscribe. The Router accepts guards/resolvers returning `boolean \| UrlTree \| Observable \| Promise` and subscribes for you. |
| **Versions** | Semver `MAJOR.MINOR.PATCH`; a major may break things. `^21.2.0` = 21.2.0 up to (not including) 22.0.0. Each Angular major supports specific Node versions (§4.1); use a Node version manager (`nvm`, `fnm`, `volta`). |
| **git** | Migrations rewrite many files: commit before and after each step so `git diff` shows exactly what changed. |

```ts
// Two ways to ask the injector for HttpClient
class OldWay { constructor(private http: HttpClient) {} }     // constructor parameter
class NewWay { private readonly http = inject(HttpClient); }  // inject() function (§4.6)
```

> **Remember:** M2 is about *safe change*: small steps, a commit between each, a build after each, and a diff you actually read.

---

## 3. Big picture

**Problem.** Angular is built on for years, and it changes. If every change broke your app, nobody would upgrade and apps would rot on unsupported versions. Angular's **contract**: (1) releases on a predictable schedule; (2) old APIs are **deprecated** (still work, marked) before removal; (3) for many breaking changes the CLI ships a **migration** that rewrites *your* code.

**Without it:** upgrading ShopLab 16 → 21 by hand means editing 60 `*ngIf`s, rewriting 12 modules and fixing `angular.json` options renamed three times. Teams skip it for years and the gap becomes impossible to cross.

### The M2 pipeline

```text
  legacy app (v16, NgModules, *ngIf, constructors, class guards, webpack)
        │  commit ► ng update @angular/core@17 @angular/cli@17 ► build ► commit
        │  ... repeat for 18, 19, 20, 21 (one major per hop)
        ▼
  v21 app, still old *style*
        │  ng update @angular/cli --name use-application-builder   (webpack → esbuild)
        │  ng generate @angular/core:standalone (convert → prune → bootstrap)
        │  ng generate @angular/core:control-flow | inject | route-lazy-loading | ...
        ▼
  by hand: functional guard/resolver/interceptor, routes files, track keys
        ▼
  modern app ► grep for leftovers ► build ► click through ► write the log
```

| | **Upgrade** (`ng update`) | **Modernize** (`ng generate @angular/core:*`) |
|---|---|---|
| Goal | Be on a supported version | Use the current *style* |
| Required? | Yes, on a schedule | No, but old styles get deprecated |
| Moves | versions, config files, removed APIs | your components, templates, DI |
| Risk | breaking changes | behaviour drift from rewriting |

### Old style vs modern style

| Old (you will see it in legacy code) | Modern (you write it now) |
|---|---|
| `@NgModule` declares and imports | component `imports: [...]`, `bootstrapApplication` |
| `*ngIf`, `*ngFor`, `[ngSwitch]` | `@if`, `@for`, `@switch` |
| `constructor(private http: HttpClient) {}` | `private readonly http = inject(HttpClient)` |
| `class AuthGuard implements CanActivate` | `const authGuard: CanActivateFn = () => {...}` |
| `class ProductResolver implements Resolve<T>` | `const productResolver: ResolveFn<T> = ...` |
| `class AuthInterceptor implements HttpInterceptor` + `HTTP_INTERCEPTORS` | `const authInterceptor: HttpInterceptorFn` + `withInterceptors([...])` |
| `@angular-devkit/build-angular:browser` (webpack) | `@angular/build:application` (esbuild + Vite) |

---

## 4. The roadmap topics

Order: **when** to upgrade (4.1) → **how** (4.2) → **build tool** (4.3) → **three syntax/architecture shifts** (4.4 standalone, 4.5 control flow, 4.6 `inject()`) → **router/HTTP style that `inject()` enables** (4.7) → **how to check the work** (4.8).

---

### 4.1 Release cadence, LTS/EOL policy and update.angular.dev

#### What it is
A published calendar for releases and a published rule for how long each version gets fixes. **Analogy:** a bus timetable: you can plan around it, and you know when the old route is cancelled.

#### Why you need it
A security reviewer asks: "Which Angular are we on, and is it still patched?" If the answer is v16, it is "no" and an upgrade must be scheduled. The calendar also tells you *how much* to upgrade at once.

#### Basic example: read the policy off your own project

```powershell
npx ng version
node --version
```

```json
// shoplab-poc/package.json (excerpt)
"@angular/core": "^21.2.0", "typescript": "~5.9.2", "rxjs": "~7.8.0"
```

Major **21** is in **LTS** (only critical/security fixes): supported, but plan the move to v22.

Support table ([angular.dev/reference/releases](https://angular.dev/reference/releases), docs v22.3.2):

| Version | Released | Active support ends | LTS ends | State on 2026-12-06 |
|---|---|---|---|---|
| 22 | 2026-06-03 | 2027-06 | 2028-06 | **Active** |
| 21 | 2025-11-19 | 2026-06-03 | 2027-06 | **LTS** |
| 20 and older | | | | no longer supported |

Compatibility ([angular.dev/reference/versions](https://angular.dev/reference/versions)):

| Angular | Node.js | TypeScript | RxJS |
|---|---|---|---|
| 22.x | `^22.22.3 \|\| ^24.15.0 \|\| ^26.0.0` | `>=6.0.0 <6.1.0` | `^6.5.3 \|\| ^7.4.0` |
| 21.x | `^20.19.0 \|\| ^22.12.0 \|\| ^24.0.0` | `>=5.9.0 <6.0.0` | `^6.5.3 \|\| ^7.4.0` |
| 20.2–20.3 | `^20.19.0 \|\| ^22.12.0 \|\| ^24.0.0` | `>=5.8.0 <6.0.0` | `^6.5.3 \|\| ^7.4.0` |

#### How it works internally

| | Up to v21 | From v22 (current docs) |
|---|---|---|
| Major release | every 6 months | every **12 months** (v22: June 2026; v23 planned ~June 2027) |
| Minors per major | 1–3 | 4–6 |
| Support | commonly quoted 18 months (6 active + 12 LTS) | "typically **24 months**": 12 active + 12 LTS |

> **Pitfall:** your workbook, many blogs and interview answers still say "6 months / 18 months". The docs call dates "general guidance, subject to change". Quote the policy with the date you read it.

| Support state | What you get |
|---|---|
| **Active** | regular updates and patches |
| **LTS** | only critical fixes (new security vulnerability, or regression from a third-party change such as a new browser) |
| **EOL** | nothing |

**Deprecation policy.** An API is first *deprecated* (works, marked). Deprecated APIs stay "at least the next major release (a period of at least 12 months)". Removal happens only in a major. Fix deprecations as they appear.

**update.angular.dev** leads to the interactive **Angular Update Guide** (also angular.dev/update-guide). Choose "from" → "to" version and complexity (Basic/Medium/Advanced); it prints before/commands/after checklists. It is rendered by JavaScript, so open it in a browser.

**Routine:** monthly, run `npx ng version`, check your major on the releases page (LTS → schedule the upgrade in the next 2–3 sprints; EOL → treat as an incident), and paste the update-guide checklist into a ticket. ShopLab today: **v21 (LTS) → v22**, needing Node ≥ 22.22.3 (or 24.15 / 26) and TypeScript 6. Your log hit the same wall at 21: the CLI refused Node 24.11.1.

#### Common mistakes
- **Old Node numbers from blog posts** ("Angular needs Node 18"). Look up angular.dev/reference/versions for *your* target major.
- **"Supported" is not "latest".** v21 is supported (LTS) but gets no new features.
- **Trusting calendar dates to the day.** Use them for planning only.

#### Best practices
- Put Node and Angular versions in the README and `.nvmrc`; calendar your major's LTS end date.
- Fix deprecation warnings as they appear; never skip majors "to save time" (§4.2).

#### Mini exercise
Open update.angular.dev, choose **16.0 → 17.0**, Basic. Write the first three "before you update" items, then check `docs/learnings/m2-upgrade-log.md` step 2 for which actually mattered.

<details>
<summary>Solution</summary>

Items depend on what the guide prints that day. Typical for 16 → 17: required Node/TypeScript versions, "update `@angular/core` and `@angular/cli` together", and control flow being available (not mandatory). In the legacy-shop log only one change mattered: `angular.json` `browserTarget` → `buildTarget`. Lesson: the guide lists many items; for a small app most are "not applicable", and the CLI's migration log shows which fired.
</details>

---

### 4.2 `ng update`: how it works, and why one major at a time

#### What it is
`ng update` upgrades Angular packages **and** runs code migrations for the versions in between. **Analogy:** a removals company that also re-wires your plugs for the new country's sockets, not only moves furniture.

#### Why you need it
`legacy-shop` is on Angular 16; you want 21. `npm install @angular/core@21` alone leaves dead `angular.json` options and removed APIs in your code, so the build breaks in confusing ways.

#### Basic example

```powershell
git status                      # must be clean, or ng update refuses
git add -A; git commit -m "chore: baseline before upgrade to v17"
npx @angular/cli@17 update @angular/core@17 @angular/cli@17
npx ng build
git add -A; git commit -m "chore: upgrade to Angular 17"
```

- Clean tree first: `ng update` refuses otherwise (`--allow-dirty` overrides) and `git diff` then shows *only* the migration.
- `npx @angular/cli@17 update`: uses the **target** major's CLI, which carries that major's migrations.
- `core` and `cli` together: they are versioned in lockstep.
- A green `ng build` is necessary, not sufficient (§4.8).

#### How it works internally

1. **Plan.** Reads installed versions, queries the npm registry, checks **peer dependencies**; refuses on conflict unless `--force`.
2. **Install** new versions via your package manager.
3. **Find migrations.** Each Angular package's `package.json` has an `ng-update` section pointing to a `migrations.json` (entries like `{ version: "17.0.0", factory: ... }`).
4. **Run only relevant ones:** version greater than yours and at most the target, in order.
5. **Schematic engine.** A **schematic** receives a **virtual file tree** (in-memory copy of your project) and returns edits. Migrations parse TS into an **AST** (code as data, so edits are structural, not text search). The CLI then writes the tree to disk.
6. **Report.** Each migration is printed; "(No changes made)" just means your project never had that pattern.

**Why one major at a time**
- Each migration is written for code *as it looked in the previous major*. Jump 16 → 19 and migration 19 meets code shaped for 16.
- Official rule: update within **one major** of your target; "If you want to update across multiple major versions, perform each update one major version at a time."
- Libraries (Material, NgRx, ngx-translate) declare peer ranges that rarely span 3 majors.
- One hop = one commit = one place to look when something breaks.

#### Real-world example: what each hop did in `legacy-shop` ([upgrade log](../learnings/m2-upgrade-log.md))

| Hop | Automatic change that mattered |
|---|---|
| 16 → 17 | `angular.json`: `browserTarget` → `buildTarget` |
| 17 → 18 | `HttpClientModule` → `provideHttpClient(withInterceptorsFromDi())` (why the class interceptor kept working) |
| 18 → 19 | explicit `standalone: false` added to 6 classes, because standalone became the **default** in v19 |
| 19 → 20 | `moduleResolution: bundler` in tsconfig; **needed Node ≥ 20.19** |
| 20 → 21 | `main.ts` gets `provideZoneChangeDetection()` explicit (new apps are zoneless); control-flow migration ran |

Real apps with Material/NgRx, per major N+1: commit → read update guide → `ng update @angular/core@N+1 @angular/cli@N+1` → `ng update @angular/material@N+1` (same major as core) → NgRx/other Angular-aware libs → `ng build && ng test`, fix, commit.

| Flag | What it does | When |
|---|---|---|
| (no args) | lists updatable packages | "what's outdated?" |
| `--allow-dirty` | allow modified files | only if you can't commit |
| `--create-commits` (`-C`) | one git commit per update/migration | reviewable history (check `ng update --help`) |
| `--migrate-only` | run migrations without changing installed versions | re-running one hop |
| `--from=16 --to=17` | migration range (with `--migrate-only`, single package) | re-running one hop |
| `--force` | ignore peer conflicts | **last resort**; hides real incompatibility |
| `--name use-application-builder` | run one *named* optional migration | §4.3 |

#### Common mistakes

**Skipping majors.**

```powershell
# Wrong: from 16 directly
npx @angular/cli@21 update @angular/core@21 @angular/cli@21
# Why: CLI refuses ("only supports updating one major at a time"), or with --force migrations meet code they weren't written for
# Right: 17, then 18, ... one hop each
```

| Mistake | Fix |
|---|---|
| Wrong Node for the CLI (Node 18 can't run v20 CLI: needs ≥ 20.19) | switch Node (`nvm use 24`), re-run |
| Local CLI tried to fetch "latest" (v22) and refused Node 24.11.1 (your log) | pin: `npx @angular/cli@21 ...` |
| Updating only `@angular/core` | update CLI too, Material/CDK to the same major, or `ERESOLVE` |
| Not reading the output | it is your free changelog; save it (`... \| tee step-02.log`) |

#### Best practices
- Commit before and after each hop (or `--create-commits`); build and test after each hop.
- Keep a log: command, versions, migrations that changed files, problems, fixes. It becomes your **migration playbook** (capstone).
- Never `--force` without writing down why. Do not mix optional modernizations (standalone, control flow) into version hops: one dimension at a time.

#### Mini exercise
Take an app from Angular 17 to 21. Write the commands (core + CLI only) and say where you commit.

<details>
<summary>Solution</summary>

```powershell
git commit -am "baseline v17"      # must be clean
npx @angular/cli@18 update @angular/core@18 @angular/cli@18 ; npx ng build ; git commit -am "v18"
npx @angular/cli@19 update @angular/core@19 @angular/cli@19 ; npx ng build ; git commit -am "v19"
npx @angular/cli@20 update @angular/core@20 @angular/cli@20 ; npx ng build ; git commit -am "v20"   # Node >= 20.19
npx @angular/cli@21 update @angular/core@21 @angular/cli@21 ; npx ng build ; git commit -am "v21"
```
Four hops, four commits, a build between each. With Material, add `@angular/material@N` and `@angular/cdk@N` to each command.
</details>

---

### 4.3 The esbuild/Vite application builder vs. the webpack builder

#### What it is
A **builder** is the tool `ng build`/`ng serve` calls. Old: webpack (`@angular-devkit/build-angular:browser`). Modern: `@angular/build:application`, using **esbuild** (fast bundler written in Go) for builds and **Vite** (native-ES-module dev server) for `ng serve`. **Analogy:** hand tools vs power tools; same furniture, much faster.

#### Why you need it
Your log: `legacy-shop` builds took 16–27 s with webpack vs 3–6 s with the application builder (first cold build 37 s). Initial bundle 423 kB → 291 kB raw. It also enables SSR from one build target.

#### Basic example

```powershell
# An OPTIONAL migration: never runs unless you ask
npx @angular/cli@21 update @angular/cli --name use-application-builder
```

```jsonc
// angular.json BEFORE (legacy-shop at v16)
"builder": "@angular-devkit/build-angular:browser",
"options": { "outputPath": "dist/legacy-shop", "main": "src/main.ts", "polyfills": ["zone.js"] }
// AFTER
"builder": "@angular/build:application",
"options": { "outputPath": "dist/legacy-shop", "browser": "src/main.ts", "polyfills": ["zone.js"] }
```

The **builder** string is the switch; `main` is renamed `browser`; `polyfills` must be an **array** (a **polyfill** adds a missing browser feature; `zone.js` is Angular's change-detection patch, §5.1). `@angular-devkit/build-angular` is replaced by `@angular/build` in `package.json`.

#### How it works internally

```text
OLD: TS + templates → Angular compiler (webpack plugin) → webpack bundles (+ Babel) → dist/app/*.js
     ng serve: webpack-dev-server rebuilds the bundle graph
NEW: TS + templates → Angular compiler → esbuild bundles + tree-shakes + minifies
     one run can emit browser bundles, server bundle (SSR), prerendered HTML
     ng serve: Vite serves native ESM; only changed modules re-transformed; HMR for styles/templates
```

- esbuild does *not* type-check; Angular still runs the TS compiler for type errors.
- Vite is only the **dev server**; production output comes from esbuild.
- **HMR** (hot module replacement) updates templates/styles without a full reload; on by default (`ng serve --no-hmr` turns it off).
- **Output moved:** `dist/<project>` → `dist/<project>/browser` (and `/server` with SSR). Deploy scripts must change.

| | Old `:browser` | New `:application` |
|---|---|---|
| Entry option | `main` | `browser` (+ `server`, `ssr.entry`) |
| `polyfills` | file or array | **array** only |
| Removed options | `vendorChunk`, `commonChunk`, `buildOptimizer`, `resourcesOutputPath` | gone |
| Service worker | `ngswConfigPath` | `serviceWorker` |
| Dev server | webpack-dev-server | Vite |
| SSR | separate `server` builder | same target, `outputMode: "server"` |
| Output | `dist/app/*` | `dist/app/browser`, `dist/app/server` |
| Custom webpack config | possible via third-party builders | **not carried over** |

[`shoplab-poc/angular.json`](../../shoplab-poc/angular.json) uses `"builder": "@angular/build:application"`, `"outputMode": "server"`, and `security.allowedHosts` (accept only listed host names, protecting SSR against host-header attacks).

Workflow: commit → run the named migration → `git diff angular.json package.json tsconfig*.json` → `ng build`, `ng serve`, click every lazy route → update CI/deploy (output path now ends in `/browser`).

Known differences (official migration page): Web Worker code is not type-checked; `import * as moment` then calling it crashes (default import + `esModuleInterop`); **SSR server code must be ESM** (no `require`, `__dirname`); Karma needs `@angular/build:karma`/`unit-test` (the POC uses Vitest). Migration options: **automatic (recommended)** `use-application-builder` (also removes old SSR builders, merges `tsconfig.server.json`); drop-in `browser-esbuild` is only a stepping stone. It is never forced; your log ran it *after* reaching v21, on purpose.

#### Common mistakes
- **Deploy still points at the old folder:** site 404s because files are in `dist/<name>/browser`. Fix the deploy path. (`outputPath` also has an object form in recent versions; check your version's reference.)
- **Expecting custom webpack config to survive.** It will not; use built-in options or drop the feature.
- **Judging speed from the cold first build** (37 s vs 3–6 s cached).

#### Best practices
- Application builder for all new/migrated apps (the webpack `browser` builder is documented as deprecated).
- Migrate the builder in its **own commit**; keep HMR on; avoid webpack-specific loaders.

#### Mini exercise
In `shoplab-poc/angular.json` find (a) the builder, (b) the polyfills value, (c) why there is no `"main"` key.

<details>
<summary>Solution</summary>

(a) `@angular/build:application`. (b) No `zone.js` in `polyfills` (the POC is zoneless, §5.1), so empty or absent. (c) The application builder names the entry `browser` (plus `server` for SSR); `main` belongs to the old builder.
</details>

---

### 4.4 Standalone components vs. NgModules

#### What it is
A **standalone** component (or directive/pipe) lists what its own template needs in its own `imports` array and needs no NgModule. **Analogy:** instead of one shared toolbox the whole team must agree on, each cook carries the exact tools for their dish.

#### Why you need it
In `legacy-shop` (v16) you could not tell what `ProductListComponent`'s template may use without opening `ProductsModule`, then `SharedModule`, then `RouterModule`. Forgetting one gave `'app-x' is not a known element` far from the cause. Standalone puts the answer in one file and enables precise tree-shaking and lazy loading.

#### Basic example

```ts
// BEFORE (v16): component is "declared" in a module, which decides what its template sees
@NgModule({
  declarations: [ProductListComponent, ProductDetailComponent],
  imports: [CommonModule, RouterModule.forChild(routes), SharedModule],
})
export class ProductsModule {}
```

```ts
// AFTER (legacy-shop/src/app/products/product-list.component.ts)
@Component({
  selector: 'app-product-list',
  templateUrl: './product-list.component.html',
  imports: [RouterLink, PriceFormatPipe, AsyncPipe],   // exactly what the template uses
})
export class ProductListComponent { /* ... */ }
```

`RouterLink` serves `[routerLink]`, `PriceFormatPipe` serves `| priceFormat`, `AsyncPipe` serves `| async`. Forget one and the compiler tells you (§7). No `standalone: true`: since **v19 standalone is the default**; legacy classes got `standalone: false` from the v19 `ng update`.

#### How it works internally

**Compilation scope.** Templates are compiled **AOT** (at build time). To compile `<app-card>` the compiler must know which class that selector means. NgModule components get a scope from the module's `declarations` + imported/exported modules. Standalone components get it from their own `imports` (components, directives, pipes, or NgModules whose exports are pulled in). No hidden chains.

**The DI half.** Standalone has no module `providers`, so DI configuration moves to **provider functions**:

| NgModule era | Standalone era |
|---|---|
| `imports: [BrowserModule]` | `bootstrapApplication(App, config)` (implied) |
| `imports: [HttpClientModule]` | `provideHttpClient(...)` |
| `RouterModule.forRoot(routes)` | `provideRouter(routes)` |
| `providers: [{provide: HTTP_INTERCEPTORS, ...}]` | `provideHttpClient(withInterceptors([...]))` |
| `RouterModule.forChild(routes)` | a `Routes` array via `loadChildren` or `children` |
| a module's `providers` | `providers` on a **route** (route-level injector) or in `ApplicationConfig` |

```ts
// BEFORE (main.ts, v16)
platformBrowserDynamic().bootstrapModule(AppModule);

// AFTER (legacy-shop/src/main.ts)
bootstrapApplication(AppComponent, appConfig).catch((err) => console.error(err));

// legacy-shop/src/app/app.config.ts
export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
  ],
};
```

`ApplicationConfig` is just `{ providers: [...] }`; the root **environment injector** is built from it. Compare ShopLab's [`app.config.ts`](../../shoplab-poc/src/app/app.config.ts): same shape, more providers.

**Lazy loading** changes shape too (`import()` is a dynamic import: the bundler makes it its own chunk, downloaded when the route first matches):

```ts
// legacy-shop/src/app/app.routes.ts: no module; a function returns the Routes array
{ path: 'products', loadChildren: () => import('./products/products.routes').then((m) => m.PRODUCT_ROUTES) },
{ path: 'admin', loadComponent: () => import('./admin/admin.component').then((m) => m.AdminComponent) },
```

#### Real-world example: the three-step schematic
Run in order; build and commit between each:

```powershell
npx ng generate @angular/core:standalone --mode=convert-to-standalone --path=src   # components/directives/pipes become standalone
npx ng generate @angular/core:standalone --mode=prune-ng-modules --path=src        # delete now-empty NgModules
npx ng generate @angular/core:standalone --mode=standalone-bootstrap --path=src    # bootstrapApplication, remove AppModule
```

> The three literal `--mode=` values are what your own upgrade log ran successfully; angular.dev documents the `mode` and `path` options. Without `--mode` the CLI asks interactively. Prerequisites: Angular 15.2+, a project that builds, a clean git branch.

What happened in `legacy-shop` (log): step 1 touched 9 files; step 2 deleted only `SharedModule` (routing modules still carried `forRoot`/`forChild`); step 3 deleted `app.module.ts`, rewrote `main.ts` using an `importProvidersFrom(BrowserModule, AppRoutingModule)` bridge. **By hand** you then created `app.routes.ts`, `products.routes.ts`, `app.config.ts` and deleted the last three NgModules. No tool does that part.

| Situation | Option |
|---|---|
| Third-party library still ships an NgModule | `imports: [LibModule]` in the component, or `importProvidersFrom(LibModule)` at app level |
| Component needs many shared pieces | a barrel array: `export const SHARED = [A, B, C] as const;` then `imports: [...SHARED]` |
| Big app | `--path=src/app/feature` one folder at a time; standalone and NgModule code coexist |
| Module with only `providers` | `provideFoo(): EnvironmentProviders { return makeEnvironmentProviders([...]); }` |

#### Common mistakes

```ts
// 1. Forgetting an import the template uses
@Component({ selector: 'app-x', template: `{{ p.price | priceFormat }}` })   // NG8004: No pipe found with name 'priceFormat'
// Fix: imports: [PriceFormatPipe]
```

| Mistake | Fix |
|---|---|
| `imports: [HttpClientModule]` (deprecated) | `provideHttpClient()` in `app.config.ts` (v18 migration did it) |
| **Service provided twice:** old lazy module had `providers: [AuthService]`, which made a **second instance** in a child injector | after migration check each `providers`: shared (`providedIn: 'root'`) or per-area? |
| Tests still use `declarations: [AppComponent]` | use `imports: [AppComponent]` |
| Believing the schematic is finished | it leaves routing modules and `importProvidersFrom` bridges as TODOs |

#### Best practices
- Standalone for everything new; keep `imports` minimal (`RouterLink`, not all of `RouterModule`).
- One `app.config.ts` as the composition root; avoid `importProvidersFrom` except for libraries that need it.
- Finish with `ng generate @angular/core:cleanup-unused-imports`.

#### Mini exercise
A component uses `<a routerLink="/cart">` and `{{ total | currency }}`. Write the `imports` array.

<details>
<summary>Solution</summary>

`imports: [RouterLink, CurrencyPipe]` (from `@angular/router` and `@angular/common`). You could import `CommonModule`, but that pulls in everything; targeted imports are preferred (a `common-to-standalone` schematic exists).
</details>

---

### 4.5 Built-in control flow: `@if` / `@for` / `@switch` vs. `*ngIf` / `*ngFor`

#### What it is
Template syntax for conditions, loops and switches built into the compiler. **Analogy:** `*ngIf` was a plug-in appliance you imported; `@if` is built into the kitchen.

#### Why you need it
Every ShopLab template shows or hides things ("loading…", "no products", "low stock"). `@if/@for` reads like code, needs no imports, shrinks bundles, and `@for` forces you to say how items are identified (`track`), preventing a classic performance bug.

#### Basic example

```html
<!-- BEFORE: legacy-shop product-list.component.html (v16) -->
<ul *ngIf="state === 'ready'; else loadingTpl">
  <li *ngFor="let p of products; trackBy: trackById" [ngClass]="{ 'low-stock': p.stock < 5 }">
    {{ p.name }} <span *ngIf="p.stock < 5">(low stock)</span>
  </li>
</ul>
<ng-template #loadingTpl><p>Loading...</p></ng-template>
```

```html
<!-- AFTER: the actual upgraded file -->
@switch (state) {
  @case ('loading') { <p>Loading...</p> }
  @case ('error')   { <p>Could not load products.</p> }
  @default {
    <ul>
      @for (p of products; track p.id) {
        <li [class.low-stock]="p.stock < 5">
          {{ p.name }}
          @if (p.stock < 5) { <span>(low stock)</span> }
        </li>
      }
    </ul>
  }
}
```

`@switch` compares with `===`, has **no fall-through** (no `break`); `@default` is the fallback. `track p.id` says "the id identifies this row". `[class.low-stock]` replaced `[ngClass]` (optional).

#### How it works internally

`*ngIf` is sugar: `<li *ngIf="x">` becomes `<ng-template [ngIf]="x"><li>…</li></ng-template>`, and an `NgIf` **directive instance** creates or destroys a **view**. `@if` has no directive: the compiler emits template instructions that manage views directly: less code to download and run.

**`track` and DOM reuse.** For each item in the new array Angular asks "same row as before (reuse DOM) or new (create)?"

```text
 old: [A(id1) B(id2) C(id3)]      new: [B(id2) C(id3) D(id4)]
 track id → reuse B, C; destroy A; create D       (3 cheap operations)
 track item (identity) with NEW objects from the API → all rows look different → destroy 3, create 3
 track $index → row 0 was A, now B → rewrites DOM text in place; row 2 gets D...
```

- `track` is **required** in `@for` (compile error otherwise). `*ngFor`'s `trackBy` was optional and defaulted to object identity, silently rebuilding the DOM when the API returned fresh objects.
- Best key: stable unique id. `$index` only for static lists that never reorder. `track item` is a last resort.

> **Caveat (documented):** with `@for`, if a property used in the track expression changes on the same object, Angular updates bindings instead of destroying/recreating the element. `*ngFor` + `trackBy` could remount. Matters only if you relied on a remount to reset state.

Contextual variables: `$index`, `$count`, `$first`, `$last`, `$even`, `$odd` (alias: `let i = $index`). `@empty` renders for an empty collection. No `break`/`continue`.

#### Real-world example: ShopLab's product grid
Copied from [`product-list.page.ts`](../../shoplab-poc/src/app/features/catalog/product-list.page.ts) (classes trimmed):

```html
@for (c of categories.value() ?? []; track c.id) {
  <option [value]="c.slug">{{ c.name }}</option>
}

@if (products.error(); as err) {
  <div role="alert">Could not load products. <button (click)="products.reload()">Retry</button></div>
} @else if (products.value(); as result) {
  @if (result.data.length === 0) {
    <p>No products match “{{ search() }}”.</p>
  } @else {
    <div [class.opacity-60]="products.isLoading()">
      @for (p of result.data; track p.id; let first = $first) {
        <app-product-card [product]="p" [priority]="first" (addToCart)="cart.add($event)" />
      }
    </div>
  }
} @else {
  <p aria-busy="true">Loading products…</p>
}
```

| Feature | Syntax |
|---|---|
| Local variable | `@let total = price() * qty();` (stable since v19) |
| Exhaustive check | `@default never;` (compile error if a union member is missing; variables only) |

Old `NgIf`/`NgFor`/`NgSwitch` still work but are deprecated. **Pick:** new syntax in new code; convert legacy with the schematic.

**Pick:** new syntax in new code; convert legacy with the schematic unless a third-party template depends on the directive.

#### Common mistakes

```html
<!-- 1. Missing track: compile error 'must have a "track" expression' -->
@for (p of products) { <li>{{ p.name }}</li> }      <!-- RIGHT: @for (p of products; track p.id) -->
<!-- 3. Duplicate keys: track p.category.slug (shared by many products) → ambiguous reuse, dev-mode warning. Use track p.id -->
```

| Mistake | Fix |
|---|---|
| Schematic's default `track` is identity (`track p`; your log changed it to `p.id`) | review every `track`: after a refetch objects are new, so identity rebuilds everything |
| Leftover `NgIf`/`NgFor` in `imports` | run the cleanup schematic |
| Thinking `@if` needs `CommonModule` | it needs no import |
| `*ngIf` and `@if` mixed in one template | migrate whole templates |

#### Best practices
- Always `track` a stable id; use `@empty` for generic empty messages; use `@let`/`as` instead of repeating `signal()` calls.
- Convert with `ng generate @angular/core:control-flow`, then review each `track`. Keep logic out of templates (`computed()`).

#### Mini exercise
Convert this template, choosing the track key:

```html
<ul>
  <li *ngFor="let o of orders; let i = index" [class.odd]="i % 2">
    {{ o.number }} <b *ngIf="o.paid">paid</b>
  </li>
</ul>
<p *ngIf="orders.length === 0">No orders.</p>
```

<details>
<summary>Solution</summary>

```html
<ul>
  @for (o of orders; track o.number; let i = $index) {
    <li [class.odd]="i % 2">
      {{ o.number }} @if (o.paid) { <b>paid</b> }
    </li>
  } @empty {
    <p>No orders.</p>
  }
</ul>
```
Track `o.number` (assuming unique; use `o.id` if there is one). A `<p>` inside `<ul>` is invalid HTML structure; if that bothers you, wrap: `@if (orders.length) { <ul>…</ul> } @else { <p>…</p> }`.
</details>

---

### 4.6 `inject()` vs. constructor injection

#### What it is
Two ways of asking the injector for a dependency. **Analogy:** ordering at the counter (constructor: list everything on entry) vs. a menu app (`inject()`: tap for an item anywhere, as long as you are inside the restaurant).

#### Why you need it
ShopLab has base-class inheritance, guards that are *functions* (no constructor at all) and services with 5 dependencies. `inject()` makes these simple and enables functional guards, resolvers and interceptors (§4.7).

#### Basic example

```ts
// BEFORE: legacy-shop/src/app/admin/login.component.ts (v16)
export class LoginComponent {
  constructor(private auth: AuthService, private router: Router) {}
}
// AFTER (output of the `inject` schematic)
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);
}
```

`inject(AuthService)` asks the **current injector**; the result lives in a **field initializer**. Add `readonly` by hand (ShopLab: `private readonly http = inject(HttpClient);`). ShopLab's [`AuthService`](../../shoplab-poc/src/app/core/auth/auth.service.ts) gets `http`, `baseUrl`, `PLATFORM_ID` all via `inject()`: zero constructor parameters.

#### How it works internally

**The injection context.** Angular keeps a hidden *current injector*, set while it creates a class instance, runs a factory, or runs a guard. `inject()` reads it. Outside such a moment it throws:

```text
NG0203: inject() must be called from an injection context such as a constructor,
a factory function, a field initializer, or a function used with `runInInjectionContext`.
```

| Allowed | Not allowed |
|---|---|
| constructor and field initializers of DI-created classes (services, components, directives, pipes) | ordinary methods called later (`onClick()`) |
| factory functions (`useFactory`, `InjectionToken` factory, `provideAppInitializer(fn)`) | `setTimeout`, Promise `.then`, RxJS callbacks |
| functional guards, resolvers, interceptors (synchronously) | after an `await` |
| anything wrapped in `runInInjectionContext(injector, fn)` | |

**Why it is more than style:** (1) with constructors a subclass must re-declare and pass all parent parameters (`super(a, b, c)`); with `inject()` the parent fetches its own; (2) works in plain functions, so guards need no class; (3) options such as `{ optional: true }` give `T | null`; (4) you can write reusable `injectFoo()` helpers. It is the same injector, not a different DI system.

**Field order matters:** fields initialise top to bottom.
```ts
private readonly http = inject(HttpClient);
private readonly users$ = this.http.get('/users');   // OK: http already set
```

#### Real-world example: running code in a context on purpose

```ts
@Injectable({ providedIn: 'root' })
export class Toolbox {
  private readonly injector = inject(EnvironmentInjector);   // grab it while in context
  later() { setTimeout(() => runInInjectionContext(this.injector, () => inject(Router).navigate(['/']))); }
}
```

Options: `inject(Token, { optional: true })` → `T | null`; `{ self }` / `{ skipSelf }` / `{ host }` restrict the lookup; `inject(ElementRef)`, `inject(DestroyRef)` are common built-ins. You can write reusable `injectFoo()` helpers that call `inject()` inside (call them only in a context). Schematic options (`ng generate @angular/core:inject --help`): `backwardsCompatibleConstructors` (for subclasses calling `super(...)`), `nonNullableOptional` (adds `!` after `{ optional: true }`).

**Pick:** `inject()` for all new code. Keep a constructor when a *non-DI* argument is passed manually or the class is not created by Angular (ShopLab's `InMemoryProductRepository` has a plain default parameter; fine).

#### Common mistakes

```ts
// 1. inject() in a method → NG0203
export class Cart { add() { const http = inject(HttpClient); } }
// RIGHT: private readonly http = inject(HttpClient);  add() { this.http.get('/x'); }

// 2. inject() after an await in a guard
export const g: CanActivateFn = async () => { await something(); return inject(AuthService).ok(); };   // WRONG
export const g: CanActivateFn = async () => { const auth = inject(AuthService); await something(); return auth.ok(); };  // RIGHT
```

| Mistake | Fix |
|---|---|
| Schematic leaves no `readonly` and double blank lines | tidy by hand / run formatter |
| Parent converted, subclass still calls `super(a, b)` | use `backwardsCompatibleConstructors`, or migrate both |
| Mixing constructor shorthand and `inject()` in one class | pick one style per class |

#### Best practices
- `private readonly x = inject(X);` (`protected readonly` if the template reads it); group at the top of the class.
- In helpers call `assertInInjectionContext`. ESLint `@angular-eslint/prefer-inject` (enabled in the POC) enforces the style.

#### Mini exercise
Convert, and say what breaks if you move the `inject` call into `load()`:

```ts
@Component({ selector: 'app-x', template: '' })
export class X { constructor(private http: HttpClient, @Optional() private logger: Logger) {} load() { this.http.get('/p'); } }
```

<details>
<summary>Solution</summary>

```ts
export class X {
  private readonly http = inject(HttpClient);
  private readonly logger = inject(Logger, { optional: true });   // Logger | null
  load() { this.http.get('/p'); }
}
```
`inject(HttpClient)` inside `load()` (called from a click handler) throws `NG0203`. `logger` is now `Logger | null`; `nonNullableOptional` would add `!`, but `| null` is more honest.
</details>

---

### 4.7 Functional guards, resolvers and interceptors

Three parts, one shared idea: **a plain function that runs in an injection context** (§4.6), so it can call `inject()`.

#### 4.7.0 The router pipeline (mental model)

Simplified order (guard types are in the official docs; the exact step order is from my knowledge of the router source, so verify with the Network-tab experiments):

```text
 URL change / router.navigate()
   ▼ 1. RECOGNIZE: match URL against your Routes tree
   │     canMatch runs HERE, per route. false → "doesn't match", try next route.
   │     loadChildren routes file is downloaded here (only if canMatch allowed).
   ▼ 2. canDeactivate   (components being left)
   ▼ 3. canActivateChild / canActivate   (parent → child)
   ▼ 4. resolve  (ResolveFn per route: data fetched; navigation waits)
   ▼ 5. load components (loadComponent chunks), then ACTIVATE; URL and title updated
```

Any step can **cancel** (`false`), **redirect** (`UrlTree`/`RedirectCommand`) or **fail** (throw → `NavigationError`). For Observables the router takes the **first** value and unsubscribes.

---

#### Part A. Functional guards

##### What it is
A guard decides whether navigation may proceed. **Analogy:** a bouncer's rulebook as a function.

##### Why you need it
`/checkout` needs a customer, `/admin` an admin. Without guards you scatter `if (!loggedIn) router.navigate(...)` in components: it flickers, duplicates logic and is easy to forget.

##### Basic example

```ts
// BEFORE (v16: class implementing an interface)
@Injectable({ providedIn: 'root' })
export class AuthGuard implements CanActivate {
  constructor(private auth: AuthService, private router: Router) {}
  canActivate(): boolean | UrlTree {
    return this.auth.isLoggedIn() ? true : this.router.parseUrl('/login');
  }
}
// route: { path: 'admin', component: AdminComponent, canActivate: [AuthGuard] }

// AFTER (legacy-shop/src/app/core/auth.guard.ts)
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isLoggedIn() ? true : router.parseUrl('/login');
};
// route: { path: 'admin', loadComponent: ..., canActivate: [authGuard] }
```

`CanActivateFn` is a function **type** `(route, state) => boolean | UrlTree | ...`. `inject()` works because the router calls the guard in an injection context. Returning a `UrlTree` means "cancel this navigation and go there instead".

##### How it works internally
- `canActivate: [authGuard]` holds *function references*. For a class guard the router gets the instance from the injector, then calls the method; for a function it just calls it via `runInInjectionContext` on the route's injector.
- **Redirect via `UrlTree`** aborts the current navigation and starts a new one, race-free. `router.navigate(['/login'])` + `return false` starts a *second* navigation while the first is in flight.
- Guards in one array **start in order but run concurrently**; the first non-`true` result in array order wins.
- An Observable guard that completes **without emitting** fails with `EmptyError`: use `defaultIfEmpty(false)`.
- `CanMatch` returning `false` does not block: the router **tries the next matching route** (ultimately `**`).

##### Real-world example: ShopLab's guards

```ts
// shoplab-poc/src/app/core/auth/auth.guard.ts
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isLoggedIn()
    ? true
    : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

export const adminMatchGuard: CanMatchFn = (_route, segments: UrlSegment[]) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLoggedIn()) {
    const returnUrl = '/' + segments.map((s) => s.path).join('/');
    return router.createUrlTree(['/login'], { queryParams: { returnUrl } });
  }
  return auth.isAdmin() ? true : router.createUrlTree(['/']);
};
```

```ts
// shoplab-poc/src/app/app.routes.ts (excerpt)
{ path: 'checkout', canActivate: [authGuard], loadComponent: () => import('./features/checkout/checkout.page').then(m => m.CheckoutPage) },
{ path: 'admin',    canMatch:    [adminMatchGuard], loadChildren: () => import('./features/admin/admin.routes').then(m => m.ADMIN_ROUTES) },
```

Why two types? `/checkout` is a normal page: `canActivate`, with a `returnUrl` so login returns the user there. `/admin` is a **lazy area** a customer should never even **download**: `canMatch` runs during matching, **before** the `loadChildren` chunk is requested. Verify: log in as a customer, open the Network tab, visit `/admin`: no admin chunk request.

> **Precision note.** For `loadChildren` the routes file is fetched during recognition. For a bare `loadComponent` route I believe the chunk is fetched *after* guards/resolvers pass; not re-verified for v21, so run the Network-tab experiment on both before quoting it.

| Guard type | Signature | Typical use |
|---|---|---|
| `CanActivateFn` | `(route, state)` | login required |
| `CanActivateChildFn` | `(childRoute, state)` | protect a subtree |
| `CanMatchFn` | `(route, segments, currentSnapshot)` | role-based lazy areas, feature flags |
| `CanDeactivateFn<T>` | `(component, currentRoute, currentState, nextState)` | "unsaved changes" |

Return values: `true` allow · `false` cancel · `UrlTree` redirect · `RedirectCommand` redirect with options (e.g. `skipLocationChange`) · `Observable`/`Promise` of those. Class guards still compile in v21 but are **deprecated**. To reuse one: `canActivate: [() => inject(AuthGuard).canActivate()]`.

##### Common mistakes

| Mistake | Fix |
|---|---|
| `inject(Router).navigate(['/login']); return false;` (overlapping navigations) | `return isLoggedIn \|\| inject(Router).parseUrl('/login')` |
| Relying on a guard for security | a guard only hides UI; the server must enforce permissions (ShopLab's API checks the token) |
| `canActivate` where `canMatch` is needed (restricted bundle still downloaded) | `canMatch` on the lazy route |
| `inject()` after an `await` | inject first (§4.6) |
| Guard reads session state during SSR (`localStorage` is unavailable on the server) | ShopLab's `AuthService` restores the session only in the browser (`isPlatformBrowser`) |

##### Best practices
- Redirect by returning `UrlTree`/`RedirectCommand` with a `returnUrl`; keep guards tiny and synchronous (read a signal); avoid heavy HTTP in guards; `canMatch` for lazy, role-restricted areas.

##### Mini exercise
Write a `CanDeactivateFn` that asks `confirm()` if a component's `dirty()` returns true.

<details>
<summary>Solution</summary>

```ts
export interface HasUnsavedChanges { dirty(): boolean; }

export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) =>
  !component.dirty() || confirm('Discard your changes?');
// route: { path: 'checkout', component: CheckoutPage, canDeactivate: [unsavedChangesGuard] }
```
`confirm()` is blocking and browser-only; in production use a dialog service returning `Observable<boolean>` and avoid it during SSR.
</details>

---

#### Part B. Functional resolvers

##### What it is
A resolver fetches data **before** the route activates, so the component appears with its data. **Analogy:** a waiter who brings the starter *before* seating you.

##### Why you need it
`/products/:id` needs the product. Without a resolver the component renders blank, fires a request, shows a spinner and handles "404" itself. With one, an unknown id can redirect to `/not-found` before any component exists.

##### Basic example

```ts
// legacy-shop/src/app/products/product.resolver.ts (after hand-conversion)
export const productResolver: ResolveFn<Product> = (route) =>
  inject(ProductService).get(route.paramMap.get('id') as string);

// products.routes.ts
{ path: ':id', loadComponent: ..., resolve: { product: productResolver } }
// product-detail.component.ts (legacy: read from the snapshot)
ngOnInit() { this.product = this.route.snapshot.data['product']; }
```

The key `product` in `resolve` is the name in `route.data`.

##### How it works internally
After guards pass, the router runs every resolver for the matched chain (**parent to child, sequentially**: can form a *waterfall*), waits for each to emit (first value), merges results into `ActivatedRoute.data`, then activates. An unhandled failure becomes a `NavigationError`.

Delivering data: (1) `route.snapshot.data['product']`; (2) `provideRouter(routes, withComponentInputBinding())` and an **input** with the same name as the resolver key (params, query params and resolver data all become inputs).

##### Real-world example: ShopLab

```ts
// shoplab-poc/src/app/features/catalog/product.resolver.ts
export const productResolver: ResolveFn<Product | RedirectCommand> = (route) => {
  const repository = inject(ProductRepository);
  const router = inject(Router);
  const notFound = () => new RedirectCommand(router.parseUrl('/not-found'), { skipLocationChange: true });

  const id = Number(route.paramMap.get('id'));
  if (!Number.isInteger(id) || id < 1) return notFound();       // "/products/abc" never hits the API

  return repository.get(id).pipe(catchError(() => of(notFound())));   // 404 → redirect, not an error
};

// catalog.routes.ts
{ path: 'products/:id', resolve: { product: productResolver }, loadComponent: () => import('./product-detail.page').then(m => m.ProductDetailPage) }
// product-detail.page.ts: data arrives as an input; no HTTP here
product = input.required<Product>();
```

`/products/abc`: `Number('abc')` is `NaN` → `RedirectCommand` to `/not-found`; `skipLocationChange: true` keeps the address bar. `/products/999`: HTTP 404 → `catchError` emits a `RedirectCommand`; same outcome. `RedirectCommand` (Angular 18+) beats throwing, which creates `NavigationError`s needing a global handler (`withNavigationErrorHandler`).

**Resolver vs fetch-in-component:** a resolver keeps the old page visible while loading and redirects on error before rendering, but a slow endpoint feels frozen. In-component loading (e.g. `httpResource`) shows a skeleton and an error state, and feels responsive. Resolver for small, fast, *required* data; in-component for slow or optional data.

##### Common mistakes

| Mistake | Fix |
|---|---|
| Observable never completes (websocket, `BehaviorSubject`): navigation hangs | `take(1)`; HTTP calls complete on their own |
| Swallowing errors by returning `undefined` | return a redirect or throw |
| Wrong key (`resolve: { product }`, input named `item`): `NG0950` for `input.required` | names must match |
| Forgot `withComponentInputBinding()` | add it, or read `route.data` |
| Waterfall: parent 500 ms + child 500 ms = 1 s | fewer resolvers |

##### Best practices
- Validate route params before calling the API; always handle failure; keep resolvers thin.

##### Mini exercise
Write a `ResolveFn<Order[]>` that loads `OrderService.list()` and returns `[]` on error.

<details>
<summary>Solution</summary>

```ts
export const ordersResolver: ResolveFn<Order[]> = () =>
  inject(OrderService).list().pipe(catchError(() => of([] as Order[])));
```
This hides the error from the user; it is the minimal answer. Then decide what the page should say when the call fails.
</details>

---

#### Part C. Functional HTTP interceptors

##### What it is
A function that sees every `HttpClient` request on the way out and every response on the way back, and can change, observe, retry or short-circuit them. **Analogy:** the post-office sorting room.

##### Why you need it
ShopLab must send `Authorization: Bearer <token>` on every API call, time calls, and sign out on 401. Writing that in every service would be 30 copies.

##### Basic example

```ts
// BEFORE (v16: class + HTTP_INTERCEPTORS multi-provider)
@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  constructor(private auth: AuthService) {}
  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    const token = this.auth.token;
    return next.handle(token ? req.clone({ setHeaders: { Authorization: 'Bearer ' + token } }) : req);
  }
}
// AppModule: providers: [{ provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true }]

// AFTER (legacy-shop/src/app/core/auth.interceptor.ts)
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(AuthService).token;
  return token ? next(req.clone({ setHeaders: { Authorization: 'Bearer ' + token } })) : next(req);
};
// app.config.ts: provideHttpClient(withInterceptors([authInterceptor]))
```

`next(req)` forwards down the chain (`next.handle(req)` in the class form). Requests are **immutable**, so `req.clone(...)` makes a modified copy. `inject()` runs **per request**.

##### How it works internally

`withInterceptors([a, b])` builds a nested chain: `a(req, reqA => b(reqA, reqB => backend(reqB)))`.

```text
 request →  timing  →  auth  →  (HttpBackend: fetch/XHR)  →  network
 response ←  timing  ←  auth  ←  (HttpBackend)             ←  network
```

First in the array is **outermost** (sees the request first and the response last). ShopLab lists `timingInterceptor` first so it measures auth's work too.

- `next(req)` returns a cold Observable; add behaviour with `tap`, `catchError`, `finalize`, `retry`. Returning without calling `next` can produce a synthetic `HttpResponse` (cache hit).
- `inject()` works only synchronously: call it at the top.
- **Legacy DI interceptors** (`HTTP_INTERCEPTORS`) still work via `provideHttpClient(withInterceptorsFromDi())`, which the v18 migration added to `legacy-shop`. I did not verify how they interleave with functional ones: **do not mix**, convert fully.

##### Real-world example: ShopLab's two interceptors

```ts
// shoplab-poc/src/app/core/http/http-interceptors.ts (condensed)
export const timingInterceptor: HttpInterceptorFn = (req, next) => {
  const baseUrl = inject(API_BASE_URL);
  if (!req.url.startsWith(baseUrl)) return next(req);           // only our API
  const id = `req-${++requestCounter}`;
  const started = performance.now();
  const tagged = req.clone({ setHeaders: { 'X-Request-Id': id } });
  return next(tagged).pipe(
    finalize(() => { if (isDevMode()) console.debug(`[http] ${id} ${req.method} ${req.url} ${Math.round(performance.now() - started)}ms`); }),
  );
};

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService); const router = inject(Router); const baseUrl = inject(API_BASE_URL);
  const token = auth.token();
  const outgoing = token && req.url.startsWith(baseUrl) ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(outgoing).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && auth.isLoggedIn()) {
        auth.logout();
        void router.navigate(['/login'], { queryParams: { returnUrl: router.url, reason: 'expired' } });
      }
      return throwError(() => error);
    }),
  );
};

// app.config.ts
provideHttpClient(withFetch(), withInterceptors([timingInterceptor, authInterceptor]))
```

Design decisions worth copying:
- **`req.url.startsWith(baseUrl)`** before adding the token: otherwise third-party hosts receive your user's token (a real, common security bug).
- **`finalize`** fires on success, error *and* cancel (e.g. `switchMap` dropping a stale search).
- **401 handling only if `auth.isLoggedIn()`**: a 401 from `/auth/login` just means "wrong password".
- **Rethrow** with `throwError` so callers still see the error.

Other tools: skip one interceptor per call with `HttpContext` + `HttpContextToken` (`HttpContext` is **mutable** and persists across retries); retry with `retry({ count: 2, delay: 500 })` for idempotent requests only. Interceptors very likely apply to `httpResource` too (it uses `HttpClient`), though the docs page I read does not say so.

##### Common mistakes

| Mistake | Fix |
|---|---|
| `req.headers.set('Authorization', 'x')` (headers immutable; result discarded) | `next(req.clone({ setHeaders: { Authorization: 'x' } }))` |
| Forgetting to call `next` | request never sent, Observable never emits |
| `next(req).subscribe(...); return next(req);` (sends twice) | `return next(req).pipe(tap(...))` |
| Token leaks to other hosts | always check the URL |
| Wrong order assumption: a *later* interceptor is closer to the network | draw the chain; a logger *after* auth sees the Authorization header; first = times everything |
| Infinite loop: refresh-on-401 endpoint also passes through the interceptor | exclude the refresh URL |

##### Best practices
- One responsibility per interceptor; always scope by URL; use `pipe`, not manual subscriptions.
- Avoid injecting things that themselves use `HttpClient` (circular: `NG0200`); no `HTTP_INTERCEPTORS` in new code.

##### Mini exercise
Write `apiVersionInterceptor` adding `X-Api-Version: 1` to API calls only, registered to run **before** auth.

<details>
<summary>Solution</summary>

```ts
export const apiVersionInterceptor: HttpInterceptorFn = (req, next) =>
  req.url.startsWith(inject(API_BASE_URL))
    ? next(req.clone({ setHeaders: { 'X-Api-Version': '1' } }))
    : next(req);

provideHttpClient(withFetch(), withInterceptors([timingInterceptor, apiVersionInterceptor, authInterceptor]))
```
"Before auth" = earlier in the array: inside `timingInterceptor` (so timing includes it), ahead of `authInterceptor`.
</details>

---

### 4.8 How to review an AI-generated (or schematic) migration diff

#### What it is
A repeatable procedure for deciding whether a large automated change is safe to merge. **Analogy:** an editor proofreading a translated book: checks *meaning*, not spelling.

#### Why you need it
A schematic touched 9 files in 20 seconds; an AI converted your guard in 5. Both diffs *look* fine and compile. The risk is **behaviour drift** (a provider silently dropped, a `track` key that rebuilds the UI, an invented API).

#### The review checklist (use every time)

1. **Isolate.** Run the tool from a clean commit so `git diff` shows only its work.
2. **Size check.** `git diff --stat`: does the file count match expectation? A "convert one pipe" command touching 400 files is suspicious.
3. **Read for behaviour, not formatting:** removed/moved **providers**, changed `track`, `inject()` **field order**, deleted NgModules that carried `providers`, changed `angular.json` options.
4. **Leftovers:** `TODO`, `@deprecated`, unused imports, empty NgModules, `importProvidersFrom` bridges.
5. **Verify every unfamiliar symbol** on angular.dev. AI can invent APIs, options and schematic flags ("Unknown argument" from the CLI = the flag didn't exist).
6. **Run it:** `ng build`, tests, click through. A green build is not proof: a removed `HTTP_INTERCEPTORS` provider still compiles, but the token header silently stops being sent.
7. **Record** what the tool got right and what you fixed by hand.

#### How it works: where each tool errs

| Tool | How it works | Typical weakness |
|---|---|---|
| **Schematic** | deterministic AST/template rewrite, tested by the Angular team | can't know *intent* (`track p` vs `track p.id`); can't restructure (routing modules, class → function) |
| **AI assistant** | predicts plausible code from training patterns | wrong-version API, invented option, drops a line "to simplify", compiles but changes behaviour |
| **You** | understand the product | slow; miss repetitive mistakes |

Rule: **schematics first**, **AI for the gaps** (class guard → function, explaining a diff), **human for judgment**.

#### Real-world example: your own `legacy-shop` log
In [step-08-inject.diff](../upgrade-log/step-08-inject.diff) the `inject` schematic converted 9 files correctly; a reviewer still notices double blank lines, missing `readonly`, and **field order** in `AuthService` (`http = inject(...)` before `token$ = new BehaviorSubject(...)`: harmless here, but matters if one initializer used another). In the control-flow step `track p` was generated and you fixed it to `track p.id`: "tool can't know intent".

A prompt pattern that reduces AI errors:

```text
Convert src/app/core/auth.guard.ts to a functional CanActivateFn for Angular 21.
Constraints: use inject(); return a UrlTree for redirects, never call router.navigate();
do not change any other file. Then list every Angular symbol you used so I can verify each on angular.dev.
```

The last sentence matters most: it turns hallucination checking into a short list. Also commit per step (`ng update --create-commits`) and run `grep -rn "NgModule\|\*ngIf\|\*ngFor\|constructor(" src`.

#### Common mistakes and best practices
- Reviewing a diff mixed with your own edits (commit first); "it compiled, so it's right"; skipping the click-through (your log's honest limitation: nothing ran in a browser).
- Keep each tool run small and single-purpose; save CLI output next to the diff (`docs/upgrade-log/*.log`); never paste secrets into untrusted tools.

#### Mini exercise
An AI converted your resolver. Which three things do you check first?

```ts
export const productResolver: ResolveFn<Product> = (route) =>
  inject(ProductService).get(route.params['id']);
```

<details>
<summary>Solution</summary>

1. **Behaviour:** the old class passed the id as a *string* from `paramMap.get('id')`; `route.params['id']` is also a string, so likely equal; confirm the service expects a string.
2. **Error handling:** the old version had none either; decide on `RedirectCommand`/`catchError` rather than silently copying.
3. **Registration:** is `productResolver` in `resolve: { product: productResolver }`, and the old class removed from `providers`? Then build and open `/products/1` and `/products/abc`.
</details>

---

## 5. Surrounding topics

**zone.js and zoneless.** **Change detection** decides when Angular re-renders. **zone.js** patched async APIs (`setTimeout`, promises, events) to say "something finished, re-check" (hence `provideZoneChangeDetection()` and `polyfills: ["zone.js"]` in old apps). **Zoneless** re-renders only when Angular *knows*: a signal read in a template changes, a template event fires, the `async` pipe gets a value, or `markForCheck()`. New apps are zoneless by default from **v21** (your v21 `ng update` made zone *explicit* in `legacy-shop/main.ts`; ShopLab has neither). Trade-off: smaller and faster, but plain fields mutated in `setTimeout` stop updating the screen (M4). *v22 caution:* blogs claim `OnPush` becomes the default; I could not verify that officially (ShopLab writes `OnPush` explicitly, so it is safe either way).

**Schematics you ran** (`ng generate @angular/core:<name>`):

| Name | Does | Needed? |
|---|---|---|
| `standalone` (3 modes) | NgModules → standalone | yes, once |
| `control-flow` | `*ngIf/*ngFor/ngSwitch` → blocks | yes (v21 `ng update` may have run it) |
| `inject` | constructors → `inject()` | yes |
| `route-lazy-loading` | `component:` → `loadComponent: () => import(...)` | optional |
| `self-closing-tag` | `<x></x>` → `<x />` | cosmetic |
| `cleanup-unused-imports` | drops unused `imports` | always last |
| `signal-inputs` / `outputs` / `signal-queries` | `@Input` etc. → `input()` etc. | M3 |

The migration docs also mention `injectable-to-service` (`@Injectable` → `@Service`); I could not confirm it, so **keep `@Injectable`** unless your v22 docs say otherwise. Also useful: `npx ng cache clean` (stale-build errors), Angular DevTools (*Injector Tree*, *Profiler*) and the Network tab (proves lazy loading and `canMatch`).

**Alternatives and trade-offs**

| Decision | Choose |
|---|---|
| Upgrade every major vs stay on LTS a while | team size, test coverage, release freezes |
| Schematic vs AI assistant | schematic first; AI for gaps; review both (§4.8) |
| All at once vs folder-by-folder (`--path`) | large apps: incremental (standalone and NgModule code coexist) |
| Class vs function guard; `canActivate` vs `canMatch` | function; `canMatch` for lazy restricted areas |
| `ResolveFn` vs `httpResource` in component | required small data → resolver; slow/optional → component |

**How M2 connects:** M1 (DI, routing, `HttpClient` are what M2 modernizes) · M3 (ShopLab's `AuthService` already uses signals; legacy `BehaviorSubject` services are M3 targets) · M4 (zoneless, `@defer`, SSR with the application builder) · M5 (`app.config.ts` as composition root, hierarchical injectors, migration playbook).

**Reading legacy (v8–v15) code**

| You see | Modern equivalent |
|---|---|
| `bootstrapModule(AppModule)`; `declarations: [...]` | `bootstrapApplication(App, appConfig)`; per-component `imports` |
| `forRoot()` / `forChild()`; `HttpClientModule` | `provideRouter`/route arrays; `provideHttpClient()` |
| `implements CanActivate / Resolve`; `HTTP_INTERCEPTORS` | `CanActivateFn` / `ResolveFn`; `withInterceptors([fn])` |
| `*ngIf`, `*ngFor`, `trackBy`; `constructor(private x: X)` | `@if`, `@for ... track`; `inject(X)` |
| `providers: [Svc]` in a lazy module (second instance for that area) | `providedIn: 'root'` or route `providers` |
| `APP_INITIALIZER`; `RouterTestingModule` | `provideAppInitializer(fn)` (v19; verify); `provideRouter([])` |
| `browserTarget`; `@angular-devkit/build-angular:browser` | `buildTarget`; `@angular/build:application` |

**Node versions.** Use `nvm-windows`/`fnm`/`volta` and an `.nvmrc` matching your Angular major (§4.1). In your log v16–v19 ran on Node 18.20.8, v20/21 needed Node 24.x, and the v21 surprise was a CLI wanting an even newer Node.

---

## 6. Putting it together: the milestone deliverables

**Feature A** (upgrade `legacy-shop`) and **Feature B** (guard, interceptor, resolver in ShopLab) already exist in this repo; this shows how to build and verify them.

### 6.1 Feature A: Legacy Shop upgrade

Final layout: `legacy-shop/src/main.ts` (`bootstrapApplication`), `app/app.config.ts`, `app/app.routes.ts` (lazy routes, `authGuard` on `/admin`), `app/products/products.routes.ts` (with resolver), `app/core/{auth.guard,auth.interceptor,auth.service,cart.service}.ts`; evidence in `docs/upgrade-log/` and `docs/learnings/m2-upgrade-log.md`.

```powershell
# Step 0: legacy baseline (Node 18.19+ for CLI 16), then commit
npx @angular/cli@16 new legacy-shop --standalone=false --routing --style=css --skip-git
# add by hand: AppModule, AppRoutingModule, lazy ProductsModule, SharedModule, *ngIf/*ngFor/ngSwitch, constructor DI,
# class AuthGuard/ProductResolver/AuthInterceptor (HTTP_INTERCEPTORS), BehaviorSubject CartService
npx ng build ; git add -A ; git commit -m "legacy: Angular 16 baseline"

# Steps 1-5: hop 16 -> 21 (Node >= 20.19 from v20; your run used 24.x)
foreach ($v in 17,18,19,20,21) {
  npx --yes "@angular/cli@$v" update "@angular/core@$v" "@angular/cli@$v"
  npx ng build ; git add -A ; git commit -m "chore: Angular $v"
}

# Step 6: builder (output now in dist/legacy-shop/browser)
npx --yes @angular/cli@21 update @angular/cli --name use-application-builder

# Step 7: standalone x3, then control-flow, inject, route-lazy-loading, self-closing-tag, cleanup-unused-imports (build between each)
```

**Step 8, by hand** (no tool does this): `AuthGuard` → `authGuard`; `ProductResolver` → `productResolver`; `AuthInterceptor` → `authInterceptor` (replace `HTTP_INTERCEPTORS` + `withInterceptorsFromDi()` with `withInterceptors([...])`); replace routing/products modules with `app.routes.ts`, `products.routes.ts`, `app.config.ts`, shrink `main.ts`; `track p` → `track p.id`.

**Verify (definition of done):**
```powershell
npx ng version                                          # Angular 21.x
Get-ChildItem src -Recurse -File | Select-String -Pattern 'NgModule|\*ngIf|\*ngFor|ngSwitch|ngClass|constructor\('   # expect none
Get-ChildItem src -Recurse -File | Select-String -Pattern 'implements (CanActivate|Resolve|HttpInterceptor)'          # expect none
npx ng build ; npx tsc -p tsconfig.spec.json --noEmit ; npx ng serve     # click: / → products, a product, login, admin
```
Intentional leftovers: `BehaviorSubject` in `AuthService`/`CartService` (M3); unused `@angular/platform-browser-dynamic` in `package.json` (safe to remove).

> **Honest limitation of the original log:** it only proved "compiles and type-checks"; the backend was not running and nothing was clicked. Bonus: start `shoplab-api`, `ng serve`, click through (the app calls `http://localhost:3000/api/auth/login` and expects `accessToken`).

### 6.2 Feature B: guard, interceptor and resolver in ShopLab

Files under `shoplab-poc/src/app/`: `app.config.ts` (interceptors + `withComponentInputBinding()`), `app.routes.ts` (`canActivate` on `/checkout`, `canMatch` on `/admin`), `core/auth/auth.guard.ts` (+spec), `core/auth/auth.service.ts`, `core/http/http-interceptors.ts` (+spec), `core/config/api-base-url.token.ts`, `features/catalog/product.resolver.ts` (+spec), `catalog.routes.ts`.

Build order: `API_BASE_URL` token → `AuthService` (`inject()` + signals) → `authGuard` + `/checkout` → `adminMatchGuard` + `canMatch` on `/admin` → `timingInterceptor`, then `authInterceptor` → `productResolver` + `input.required<Product>()` → grep for constructor injection.

```powershell
cd ..\shoplab-api ; npm run seed ; npm run start:dev      # terminal 1
cd shoplab-poc ; npm start ; npm test ; npm run lint ; npm run build   # terminal 2
```

| Action | Expected | Handled by |
|---|---|---|
| Logged out → `/checkout` | `/login?returnUrl=%2Fcheckout`; back after login | `authGuard` |
| `/products/abc` or `/products/999` | `/not-found` (address stays for `abc`) | `productResolver` (`RedirectCommand`, `catchError`) |
| Customer → `/admin` | redirected to `/`, **no admin chunk in Network tab** | `adminMatchGuard` |
| Any API call | `X-Request-Id`, `Authorization`; console `[http] req-N GET … Nms` | the two interceptors |
| Swap interceptor order | logged time no longer includes auth's work | order |

---

## 7. Debugging and troubleshooting

| Message (abridged) | Meaning / fix |
|---|---|
| `Repository is not clean...` | commit/stash (`--allow-dirty` knowingly) |
| `Node.js version vXX detected. The Angular CLI requires a minimum...` | switch Node (§4.1 table) |
| `ERESOLVE ... peer dependency` | a library lacks support for the target: update it first/together; `--force` last resort |
| `NG0201: No provider for X` | add `providedIn: 'root'` / provider function; in tests you lost a provider the NgModule supplied |
| `NG0203: inject() must be called from an injection context` | move to field initializer/guard top, or `runInInjectionContext` |
| `NG0200: Circular dependency` | often interceptor ↔ service using `HttpClient`; break the cycle |
| `NG8001` unknown element / `NG8002` can't bind / `NG8004` no pipe / `NG8103` `*ngFor` without `NgFor` | missing entry in `imports` (or convert to `@for`) |
| `@for loop must have a "track" expression` | add `track item.id` |
| `NG04002: Cannot match any routes` | no route matches (maybe `canMatch` false with no `**`) |
| `NG0950: Input is required but no value is available yet` | wrong resolver key or missing `withComponentInputBinding()` |
| `EmptyError: no elements in sequence` | guard/resolver Observable completed without emitting: `defaultIfEmpty(...)` |
| Test: `No provider for HttpClient` | `provideHttpClient()` + `provideHttpClientTesting()` |
| `/admin` 404s after builder switch | output now in `dist/<name>/browser` |
| Stale/odd build errors | `npx ng cache clean`, delete `.angular` |

Wording changes between versions; angular.dev/errors has a page per code.

| Symptom | Tool |
|---|---|
| "Which migration changed my file?" | `git diff`, `git show`, saved CLI log |
| Redirect misbehaving | `console.log`; `provideRouter(routes, withDebugTracing())` (dev only) |
| Interceptor not firing | log at the top; is it in the effective `withInterceptors([...])`? Is the call via `HttpClient` (not raw `fetch`)? |
| Which injector provided X? | Angular DevTools → Injector Tree |

**Upgrade-debugging routine:** read the **first** error (later ones cascade) → `git diff --stat`, `git stash` to retry cleanly → re-run one migration: `ng update @angular/core --migrate-only --from=N --to=N+1` → search the code on angular.dev/errors → library blocks? check its issues; `--force` only with a written reason.

---

## 8. Testing this topic

Guards, resolvers and interceptors are functions, so call them directly inside an injection context. ShopLab uses **Vitest** via `@angular/build:unit-test` (`npm test`). `legacy-shop` has generated Jasmine/Karma-style specs: type-check passes, nothing was run.

**Guard** ([`auth.guard.spec.ts`](../../shoplab-poc/src/app/core/auth/auth.guard.spec.ts)):
```ts
TestBed.configureTestingModule({ providers: [
  provideRouter([]),
  { provide: AuthService, useValue: { isLoggedIn: () => user !== null, isAdmin: () => user?.role === 'admin' } },
] });
const runAuth = (url: string) =>
  TestBed.runInInjectionContext(() => authGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot));

it('redirects anonymous users to /login with the return url', () => {
  expect(router.serializeUrl(runAuth('/checkout') as UrlTree)).toBe('/login?returnUrl=%2Fcheckout');
});
```
Ideas: **fake the dependency** (`useValue`), **call inside `TestBed.runInInjectionContext`**, assert on the serialized `UrlTree`.

**Interceptor:** `HttpTestingController` (from `provideHttpClientTesting()`) captures requests:
```ts
http.get('http://api.test/api/products').subscribe();
const req = controller.expectOne('http://api.test/api/products');
expect(req.request.headers.get('Authorization')).toBe('Bearer abc');
req.flush({});            // or .flush({}, { status: 401, statusText: 'Unauthorized' });  afterEach: controller.verify()
```
ShopLab's spec checks headers are added, **the token is never sent to other hosts**, and a 401 with a live session logs out and redirects.

**Resolver:** `TestBed.runInInjectionContext(() => productResolver(route, state))` with a fake repository; assert bad ids and errors return a `RedirectCommand`. **Migrated components:** `imports: [AppComponent]` (not `declarations`); `RouterTestingModule` → `provideRouter([])`. A green suite after a schematic proves little without tests for the touched behaviour: write a characterization test (records current behaviour) *before* migrating risky code.

**Exercise:** add "authGuard returns `true` for a logged-in user" and "interceptor adds `X-Request-Id`"; run `npm test`.

---

## 9. Interview-style Q&A

1. **Release cadence and support?** Current docs: a major every 12 months (6 until v22), typically 24 months support: 12 active + 12 LTS (critical/security fixes only). Older sources say 6/18; quote the date you checked.
2. **`ng update`, and why one major at a time?** It updates packages and runs migrations between your version and the target. Migrations assume the previous major's code shape, peer deps rarely span several majors, and one hop per commit is easy to debug; the docs say so explicitly.
3. **Two jobs of an NgModule?** Compilation scope and DI configuration. Standalone moves job 1 to component `imports`, job 2 to provider functions in `ApplicationConfig` or route `providers`.
4. **`@for` vs `*ngFor`; what does `track` do?** `@for` is compiler built-in (no directive, no import), requires `track`, has `@empty`. `track` gives items identity so DOM is reused; best key is a unique stable id.
5. **`inject()` vs constructor injection; injection context?** Same injector. `inject()` works in field initializers and plain functions and simplifies inheritance. The context is the synchronous moment Angular creates a DI object or runs a factory/guard/interceptor; elsewhere `NG0203`.
6. **`canActivate` vs `canMatch`?** `canMatch` runs during matching, before lazy code loads; `false` makes the router try the next route. `canActivate` runs after a match; `false` cancels. Use `canMatch` to avoid downloading restricted lazy areas.
7. **How should a guard redirect?** Return a `UrlTree`/`RedirectCommand`; `navigate()` + `false` creates overlapping navigations.
8. **Interceptor order; why `clone`; why check the URL?** Array order for the request (first = outermost), reverse for the response; `[timing, auth]`: timing wraps auth. Requests are immutable, so `clone`. Without the URL check third-party hosts receive your token.
9. **Resolver benefits and cost?** Data ready before activation and redirect on failure, but navigation is blocked and parent-to-child resolution can waterfall. Prefer in-component loading for slow/optional data.
10. **What changed with the application builder?** esbuild bundling, Vite dev server, one target for browser + SSR; `main` → `browser`, `polyfills` as array, output in `dist/<name>/browser`; custom webpack config doesn't carry over.
11. **How do you review an AI-generated migration diff?** Isolate on a clean commit, check `--stat`, read for behaviour (providers, `track`, field order), look for leftovers and invented APIs, verify symbols on angular.dev, build, test, click through, record right/wrong.
12. **Class and functional interceptors during migration? Testing a guard?** `provideHttpClient(withInterceptorsFromDi(), withInterceptors([...]))`, but convert fully rather than rely on mixed ordering. Guard: fake dependencies, run inside `TestBed.runInInjectionContext`, assert the returned value.

---

## 10. Cheat sheet

**Versions:** major every 12 months (since v22; was 6); support ≈ 24 mo = 12 active + 12 LTS. v21: Node `^20.19 || ^22.12 || ^24`, TS `>=5.9 <6`. v22: Node `^22.22.3 || ^24.15 || ^26`, TS `>=6.0 <6.1`. Deprecated APIs stay ≥ next major (≥ 12 months).

```powershell
git commit -am "baseline"
npx @angular/cli@N update @angular/core@N @angular/cli@N     # one major per hop; then ng build, commit
npx @angular/cli@N update @angular/cli --name use-application-builder
npx ng generate @angular/core:standalone --mode=convert-to-standalone|prune-ng-modules|standalone-bootstrap --path=src
npx ng generate @angular/core:control-flow | inject | route-lazy-loading | self-closing-tag | cleanup-unused-imports
# flags: --allow-dirty  --create-commits (-C)  --migrate-only [--from --to]  --force (last resort)
```

```ts
@Component({ selector: 'app-x', imports: [RouterLink, DatePipe], templateUrl: './x.html' })
bootstrapApplication(App, { providers: [provideRouter(routes), provideHttpClient(withInterceptors([a, b]))] });
{ path: 'p', loadComponent: () => import('./p').then(m => m.P) }   { path: 'a', loadChildren: () => import('./a.routes').then(m => m.A_ROUTES) }

private readonly http = inject(HttpClient);   inject(TOKEN, { optional: true })   runInInjectionContext(injector, () => inject(X));
export const g: CanActivateFn = (route, state) => inject(Auth).ok() || inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
export const m: CanMatchFn = (route, segments) => ...;       export const d: CanDeactivateFn<C> = (comp, cur, curState, nextState) => ...;
export const r: ResolveFn<T | RedirectCommand> = (route) => repo.get(id).pipe(catchError(() => of(new RedirectCommand(router.parseUrl('/not-found')))));
export const i: HttpInterceptorFn = (req, next) => next(req.clone({ setHeaders: { X: '1' } }));
provideRouter(routes, withComponentInputBinding());  provideHttpClient(withFetch(), withInterceptors([outer, inner]));
```

```html
@if (a) { } @else if (b) { } @else { }     @if (user(); as u) { {{ u.name }} }     @let total = price() * qty();
@for (x of xs; track x.id; let i = $index) { } @empty { }     @switch (v) { @case ('a') { } @default { } }
```

- `track` required; unique stable id; `$index` only for static lists. `$index $count $first $last $even $odd`.
- `inject()` allowed: constructor, field initializers, factories, guards/resolvers/interceptors (sync). Not: methods, timers, promises → `NG0203`.
- Guard/resolver return: `true | false | UrlTree | RedirectCommand | Observable | Promise`. Redirect = return, never `navigate` + `false`.
- **Router order:** recognize (`canMatch`, lazy children) → `canDeactivate` → `canActivateChild`/`canActivate` → `resolve` → load components → activate.
- **Interceptor order:** `[a, b]`: request a→b→network; response network→b→a.
- **Errors:** NG0201 no provider · NG0203 injection context · NG0200 circular DI · NG8001/8002/8004 missing import · NG04002 no route · `EmptyError` didn't emit.
- **Review:** clean commit → `--stat` → behaviour not formatting → leftovers → verify APIs → build + test + click → log.

---

## 11. Self-check

### 11.0 Roadmap coverage and definition of done

| Roadmap item | Covered in / evidence |
|---|---|
| Release cadence, LTS/EOL, update.angular.dev | §4.1 |
| `ng update`; one major at a time | §4.2, §6.1 steps 1-5 |
| Application builder vs webpack | §4.3, §6.1 step 6 |
| Standalone; control flow; `inject()` | §4.4, §4.5, §4.6, §6.1 step 7 |
| Functional guards, resolvers, interceptors | §4.7, §6.2 (`auth.guard.ts`, `product.resolver.ts`, `http-interceptors.ts`) |
| Review an AI-generated diff; AI right/wrong note | §4.8, `m2-upgrade-path.md`, section (d) of the log |
| `legacy-shop` on latest Angular, no `NgModule`/`*ngIf`/`*ngFor`; step-by-step log | [m2-upgrade-log.md](../learnings/m2-upgrade-log.md), `docs/upgrade-log/`; on **v21.2** (latest is now **v22**) |
| No constructor injection in ShopLab | only no-arg constructors and a plain-default-parameter one in `in-memory-product.repository.ts` |

Tick when you can do it **without notes**:

- [ ] Explain why `ng update` goes one major at a time; state the support policy and where to check it.
- [ ] Run the three-step standalone migration and say what each step removes.
- [ ] Convert a class guard to `CanActivateFn`; explain `canMatch` vs `canActivate` and prove it in the Network tab.
- [ ] Draw the interceptor chain for `[timing, auth]`; explain why `track p.id` beats `track p`.
- [ ] Say what an injection context is and trigger `NG0203` on purpose.
- [ ] (Bonus) Plan 21 → 22: Node ≥ 22.22.3, TypeScript 6, update guide, one commit.

### 11.1 Quiz

1. Your app is on Angular 18. What is the safe path to 21?
2. A file says `standalone: false`. Which `ng update` put it there, and why?
3. What does `canMatch` returning `false` do?
4. You call `router.navigate(['/login'])` and return `false` from a guard. What is wrong?
5. `[timing, auth]`: which interceptor sees the response last?
6. Why does `inject(Router)` inside a click handler fail?
7. What happens with `@for (p of products) {…}`?
8. Why is `req.headers.set('A','b')` alone useless?
9. A resolver's Observable never completes. What does the user see?
10. After the builder migration the deployed site 404s. Likely cause?

<details>
<summary>Answers</summary>

1. 18 → 19 → 20 → 21, each `ng update @angular/core@N @angular/cli@N`, build and commit between; Node check for v20+.
2. The 18 → 19 update: standalone became default in v19, so NgModule-declared classes got the explicit opt-out.
3. The route counts as not matching; the router tries the next route (possibly `**`); its lazy code is not downloaded.
4. Two competing navigations; return a `UrlTree` instead.
5. `timing`: outermost, so it sees the request first and the response last.
6. A click handler runs outside an injection context → `NG0203`; inject into a field.
7. Compile error: `track` is required.
8. Headers are immutable; `set` returns a new object you discarded. Use `req.clone({ setHeaders })`.
9. Navigation hangs: URL unchanged, old page stays. Use `take(1)` or ensure completion.
10. Output moved to `dist/<name>/browser`.
</details>

---

## 12. Glossary

| Term | Meaning |
|---|---|
| **AOT / AST** | Templates compiled at build time / code as structured data (used by schematics) |
| **Application builder** | `@angular/build:application`, esbuild-based |
| **`ApplicationConfig`** | Object with `providers` for `bootstrapApplication` |
| **Bundle / chunk** | Output JS file(s) / one piece, often lazy |
| **Change detection** | How Angular decides to re-render |
| **Control flow** | Built-in `@if`, `@for`, `@switch` |
| **Deprecation** | Marked for future removal; still works |
| **DI / Injector** | Receiving dependencies / the object that creates and caches them |
| **esbuild / Vite / webpack** | Fast Go bundler / native-ESM dev server / the previous bundler |
| **EOL / LTS** | No more fixes / critical and security fixes only |
| **Guard** | Function deciding if navigation may continue (`canActivate` after match, `canMatch` while matching) |
| **HMR** | Update without full reload |
| **`inject()` / injection context** | Request a dependency / the synchronous situation where that is allowed |
| **InjectionToken** | Non-class key for a dependency |
| **Interceptor** | Function seeing every HTTP request/response |
| **Lazy loading** | Download code when first needed |
| **Migration / schematic** | Program that rewrites your code |
| **Multi-provider** | Token whose value is an array of contributions (`multi: true`) |
| **NgModule** | Legacy container for declarations and providers |
| **Observable** | Lazy stream of values (RxJS) |
| **Peer dependency** | Version range a package requires of its host |
| **Polyfill** | Code adding a missing browser feature |
| **Provider** | Recipe telling an injector how to create a dependency |
| **`RedirectCommand` / `UrlTree`** | Router redirect with options / URL to navigate to |
| **Resolver** | Function fetching route data before activation |
| **`runInInjectionContext`** | Run a function inside a given injector's context |
| **Standalone** | Component/directive/pipe without an NgModule |
| **Tree-shaking** | Removing unused code from bundles |
| **`track`** | Identity expression in `@for` |
| **Zone.js / zoneless** | Library patching async APIs for change detection / running without it |

**Further reading (angular.dev):** *Versioning and releases* · *Version compatibility* · *Angular Update Guide* (update.angular.dev) · *Migrating to the new build system* · *Migrate to standalone*, *Control flow migration*, *Migrate to the inject() function* · *Route guards*, *Data resolvers*, *HTTP interceptors*, *Dependency injection context* · *Errors* reference
