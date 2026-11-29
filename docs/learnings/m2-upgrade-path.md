# Milestone 2: Modern Foundations & Upgrade Path

> **How to use this page:** a workbook, same as M0 and M1. Each topic has the idea, **how it works inside**, a hands-on step pointing at the finished code in the POC, and a **My notes** block. Read the "Inside" part, do the "Try it" part, then write your own words. Budget: **~70 minutes** of the 5-hour plan (see [STUDY-PLAN.md](../STUDY-PLAN.md)).

|                  |                                                                                                    |
| ---------------- | -------------------------------------------------------------------------------------------------- |
| **Status**       |                                                                                                    |
| **Depends on**   | [M1](./m1-routing-data-forms.md) (DI basics, routing, `HttpClient`)                                |
| **Roadmap**      | [ROADMAP.md → Milestone 2](../ROADMAP.md), [GOAL.md → Week 1](../GOAL.md)                          |
| **POC code**     | [`shoplab-poc/`](../../shoplab-poc/README.md): `core/auth`, `core/http`, `features/catalog`        |
| **Upgrade log**  | [m2-upgrade-log.md](./m2-upgrade-log.md): the real Angular 16 → 21 run on [`legacy-shop/`](../../legacy-shop) |

**Goal:** understand how Angular evolves, how to move old code to modern Angular safely, and write the "new way" of guards, interceptors and resolvers.

**One-line summary of the whole milestone:** _Angular moves on a fixed schedule; `ng update` plus schematics do the mechanical 90 %; you review the diff and hand-write the rest (functional guards/interceptors, `track`, `inject()`)._

---

## 1. Release cadence, LTS and the update guide

**Idea:** Angular ships a **major every ~6 months** (May and November) with minors/patches between them. A major is _actively supported_ for 6 months, then gets **LTS (security fixes only) for 12 more months**: 18 months total. Only the latest three majors are supported at any time.

**Inside**

- Breaking changes are announced as **deprecations first**, stay for at least two majors, and only then are removed. So code rarely breaks suddenly; it gets warnings in advance.
- Every major comes with **migrations**: code that rewrites _your_ source for the breaking/deprecated bits. That is what `ng update` runs.
- [update.angular.dev](https://update.angular.dev) takes "from X to Y" and prints the checklist (Node/TypeScript/RxJS versions, manual steps, commands). **Always read it before upgrading**; it is the source of truth, not a blog post.

**Learn**

- [ ] The three support states: active, LTS, end of life. Find your version on [angular.dev/reference/releases](https://angular.dev/reference/releases)
- [ ] Node + TypeScript compatibility table (each major drops old Node/TS)
- [ ] How to read update.angular.dev output (basic vs. medium vs. advanced app)

**Try it (10 min):** open update.angular.dev, choose `16.0 → 21.0`, and write down the three biggest items. Compare with what actually happened in [m2-upgrade-log.md](./m2-upgrade-log.md).

**My notes**

-

---

## 2. `ng update`: how it works and why one major at a time

**Idea:** `ng update` upgrades packages _and_ runs code migrations for the versions in between.

**Inside**

1. Reads installed versions, asks the npm registry for the target.
2. Each Angular package ships `ng-update` metadata in its `package.json` pointing to a `migrations.json`: a list of `{version, description, factory}` schematics.
3. It installs the new packages, then runs **only migrations whose version is greater than yours and ≤ target**, in order.
4. A migration is a **schematic**: a function that gets a virtual copy of your file tree (`Tree`), edits it (AST for TypeScript, parser for templates), and the CLI writes the result.

```text
ng update @angular/core@17 @angular/cli@17      # core and cli together, always
ng update                                        # lists what is updatable
ng update @angular/core --migrate-only --from=16 --to=17   # re-run migrations without reinstalling
```

**Why one major at a time:** each migration assumes the _previous_ major's code shape. Skipping versions means a migration meets code it was never written for, and peer dependencies (TypeScript, RxJS, Material, NgRx) rarely allow a jump. One step = one commit = one place to look when something breaks.

**The safe routine (this is your playbook, step 1)**

1. Clean git tree, **commit** (`ng update` refuses to run on a dirty tree; `--allow-dirty` overrides, but then you lose the clean diff).
2. `ng update @angular/core@N @angular/cli@N`
3. Update Material/CDK and other `@angular/*` packages, then NgRx, then everything else.
4. `ng build` + tests. Fix. **Commit.** Repeat for N+1.

**Learn**

- [ ] What `--force`, `--allow-dirty`, `--create-commit`, `--migrate-only` do, and why `--force` is a last resort (it ignores peer dependency conflicts and hides real incompatibilities)
- [ ] Where to find the list of migrations an update ran (the CLI prints it; `git diff` shows the effect)

**Try it:** follow [m2-upgrade-log.md](./m2-upgrade-log.md) step by step on `legacy-shop/`, or re-run one step yourself from the snapshot in `docs/upgrade-log/*.diff`.

**My notes**

-

---

## 3. The esbuild/Vite application builder

**Idea:** the old `@angular-devkit/build-angular:browser` builder used webpack. The modern `@angular/build:application` uses **esbuild** for bundling and **Vite** for the dev server. Much faster, and it builds browser + server (SSR) + prerender in one target.

**Inside**

| | Old (`:browser`, webpack) | New (`:application`, esbuild + Vite) |
| --- | --- | --- |
| Entry option | `main` | `browser` (and `server`, `ssr.entry`) |
| Polyfills | a file | an array: `"polyfills": ["zone.js"]` or none (zoneless) |
| Dev server | webpack-dev-server | Vite: native ESM, per-file invalidation, HMR for styles/templates |
| SSR | separate `server` builder + `ng run :server` | one target, `outputMode: "server"` |
| Output | `dist/app/*` | `dist/app/browser`, `dist/app/server` |

Open [`shoplab-poc/angular.json`](../../shoplab-poc/angular.json): `"builder": "@angular/build:application"`, `"outputMode": "server"`, `"security.allowedHosts"` (SSRF protection; the POC allows `localhost`).

**Migration:** `ng update @angular/cli --name use-application-builder` rewrites `angular.json` for you. Check the diff: custom webpack config does **not** carry over (use the plugin API or drop it).

**Learn**

- [ ] The option renames above, and what each build target emits
- [ ] Why `@angular/build` is a separate package from `@angular-devkit/build-angular`

**My notes**

-

---

## 4. Standalone components, directives and pipes

**Idea:** before v14 every component had to be _declared_ in exactly one `NgModule`, which also decided what its template could use. Now a component declares its own dependencies in `imports`.

**Inside: what an NgModule actually did (two jobs)**

1. **Compilation scope:** which components/directives/pipes a template may use (`declarations` + `imports`/`exports`).
2. **DI configuration:** `providers` registered in an injector.

Standalone splits those cleanly: job 1 moves into the component's `imports: [...]`; job 2 becomes **provider functions** (`provideRouter`, `provideHttpClient`) in `ApplicationConfig`, or `providers` on a route. Result: no hidden "does this module re-export that?" chains, and the compiler can tree-shake precisely.

```ts
// Before: AppModule { declarations: [App], imports: [BrowserModule, HttpClientModule, AppRoutingModule], bootstrap: [App] }
// After:
bootstrapApplication(App, appConfig);          // src/main.ts
// appConfig.providers = [provideRouter(routes), provideHttpClient(withFetch()), ...]   // src/app/app.config.ts
```

**Migration (three schematics, run in this order, commit between):**

```text
ng generate @angular/core:standalone      # choose: 1) convert declarations  2) prune empty NgModules  3) bootstrap with bootstrapApplication
```

Since v19 `standalone: true` is the default, so new components don't even write it.

**Learn**

- [ ] The two jobs of an NgModule, and where each one went
- [ ] `imports` of a standalone component vs. `imports` of an NgModule
- [ ] Lazy loading: `loadComponent` / `loadChildren` (see M4)
- [ ] `importProvidersFrom(SomeModule)` as the escape hatch for old libraries

**Try it:** in [`app.config.ts`](../../shoplab-poc/src/app/app.config.ts) read every provider and say which old NgModule it replaces.

**My notes**

-

---

## 5. Built-in control flow: `@if`, `@for`, `@switch`

**Idea:** template syntax compiled _by Angular itself_, replacing the `NgIf`/`NgFor`/`NgSwitch` directives.

**Inside**

- Directives are classes instantiated at runtime (`*ngIf` desugars to `<ng-template [ngIf]>`). Control flow compiles **directly into instructions**: less runtime code, smaller bundles, faster diffing.
- **`track` is mandatory in `@for`** (compile error without it). It is the identity key for DOM reuse: `track item.id` for data with ids, `track $index` only for static lists. Old `*ngFor` made `trackBy` optional, which silently re-created DOM on every change.
- Extras: `@empty`, `@else if`, aliasing `@if (user(); as u)`, contextual vars `$index $first $last $even $odd $count`, `@switch/@case/@default`.

```html
@for (p of products(); track p.id; let first = $first) { <app-product-card [product]="p" [priority]="first" /> }
@empty { <p>No products.</p> }
```

**Migration:** `ng generate @angular/core:control-flow`. It converts `*ngIf/else`, `*ngFor`, `ngSwitch`. **Review:** `trackBy` functions become `track`, and `*ngIf="x; else tpl"` becomes `@else`, which may leave an unused `ng-template`. Run the unused-imports cleanup afterwards (`ng generate @angular/core:cleanup-unused-imports`).

**Learn**

- [ ] Why `track` exists; the right key for lists vs. static content
- [ ] `@for` over an `Iterable` (not only arrays) and `@defer` as the other new block (M4)

**Try it:** open [`product-list.page.ts`](../../shoplab-poc/src/app/features/catalog/product-list.page.ts): find `@if … @else if … @else`, `@for … track`, `@empty`, `let first = $first`.

**My notes**

-

---

## 6. `inject()` vs. constructor injection

**Idea:** two spellings of the same thing: ask the injector for a dependency.

```ts
// old                                   // new
constructor(private http: HttpClient) {} private readonly http = inject(HttpClient);
```

**Inside**

- `inject()` works only in an **injection context**: constructors, field initializers of an injected class, provider factories, and anything run through `runInInjectionContext(injector, fn)`. Outside it throws `NG0203`.
- Why prefer it: (1) **inheritance** without re-declaring every parent constructor parameter, (2) works in plain functions, which is what makes **functional guards/interceptors/resolvers** possible, (3) proper typing for tokens and `InjectionToken`, (4) fields can be `readonly` and grouped with their usage.
- Not _more_ DI; the same injector. Behaviourally identical to constructor injection.

**Migration:** `ng generate @angular/core:inject` (options for preserving constructor signatures if subclasses pass arguments manually).

**Learn**

- [ ] Where an injection context exists, and the `NG0203` error message
- [ ] `inject(TOKEN, { optional: true })`, `{ self: true }`, `{ host: true }`

**Try it:** [`auth.service.ts`](../../shoplab-poc/src/app/core/auth/auth.service.ts): zero constructor parameters. Then break it on purpose: call `inject(Router)` inside a normal method and read the error.

**My notes**

-

---

## 7. Functional guards, resolvers and interceptors

**Idea:** a guard/resolver/interceptor is now **a function**, not a class implementing an interface. The class-based interfaces (`CanActivate`, `Resolve`, `HttpInterceptor`) are deprecated.

### Guards ([`auth.guard.ts`](../../shoplab-poc/src/app/core/auth/auth.guard.ts))

| Type | Runs | Return |
| --- | --- | --- |
| `CanActivateFn` | before activating a route (chunk already loaded) | `true` / `false` / `UrlTree` (redirect) / Observable/Promise of these |
| `CanMatchFn` | while the router _matches_ the route, **before** the lazy chunk downloads | same; `false` makes the router try the next route |
| `CanDeactivateFn` | before leaving | confirm unsaved changes |

Returning a `UrlTree` (`router.createUrlTree([...])`) is the idiomatic redirect: it **cancels** the current navigation and starts a new one, with no race and no imperative `navigate()` side effect. The POC uses `canMatch` for `/admin` so non-admins never download admin code, and `canActivate` for `/checkout` with a `returnUrl`.

### Resolver ([`product.resolver.ts`](../../shoplab-poc/src/app/features/catalog/product.resolver.ts))

The router waits for the `ResolveFn` before activating the route; its result lands in `route.data['product']` and, with `withComponentInputBinding()`, in the component's `product` input. Return `new RedirectCommand(urlTree)` to redirect on failure without throwing. Trade-off: navigation feels "stuck" while resolving (good for SSR and no-flicker, bad for slow endpoints; for those, prefer a loading state in the component).

### Interceptors ([`http-interceptors.ts`](../../shoplab-poc/src/app/core/http/http-interceptors.ts))

```ts
provideHttpClient(withFetch(), withInterceptors([timingInterceptor, authInterceptor]))
```

- Chain order: first in the array is **outermost**. Request goes `timing → auth → network`, response comes back `network → auth → timing`. That is why timing wraps the whole chain.
- `HttpRequest` is **immutable**: always `req.clone({ setHeaders })`.
- Security: attach the token only when `req.url.startsWith(API_BASE_URL)`, otherwise you leak it to third parties.
- Handle errors by piping `next(req)` (`catchError`), not by subscribing.
- Interceptors see **every** `HttpClient` call, including `httpResource` (it uses `HttpClient`).

**Learn**

- [ ] `canMatch` vs. `canActivate`: when the chunk loads (open the Network tab as a customer visiting `/admin`: no admin chunk is requested)
- [ ] Testing a guard: `TestBed.runInInjectionContext(() => guard(route, state))` ([`auth.guard.spec.ts`](../../shoplab-poc/src/app/core/auth/auth.guard.spec.ts))
- [ ] Interceptor order experiment: swap the two in `app.config.ts`, watch the logged times change

**Try it (15 min):** (1) visit `/checkout` logged out → redirected to `/login?returnUrl=%2Fcheckout`, log in → returned. (2) Visit `/products/abc`. (3) Log in as customer and open `/admin`. Say which function handled each.

**My notes**

-

---

## 8. Using AI alongside schematics, and reviewing a migration diff

**Rule of thumb:** schematics are _deterministic and tested_; use them first. AI is for the gaps they leave (functional guard conversion, `trackBy` → `track` choices, custom webpack config, third-party library changes) and for explaining diffs.

**Review checklist for any migration diff (AI-generated or schematic)**

- [ ] Run it on a **clean commit**, so `git diff` shows only the migration.
- [ ] `git diff --stat`: is the number of files plausible? A one-line schematic that touched 400 files deserves a look.
- [ ] Skim for **behaviour changes**, not formatting: removed providers, changed `track` keys, `inject()` field-initializer ordering, deleted `NgModule` that carried `providers`.
- [ ] Look for code the tool **left behind** (`TODO`, `// @deprecated`, unused imports) and for **hallucinated APIs** (AI): check every unfamiliar symbol on angular.dev.
- [ ] `ng build`, tests, and click through the app. A green build is not proof.
- [ ] Record in the log: what the tool got right, what you fixed by hand.

**My notes (fill from the upgrade log)**

| Tool did right | Tool got wrong / left for me |
| --- | --- |
|  |  |

---

## Adjacent topics (a glance, not the goal)

- **zone.js & zoneless:** the POC runs without zone.js; full treatment in [M4](./m4-performance.md).
- **Angular DevTools:** browser extension to inspect the component tree and injector hierarchy.
- **ESLint with `angular-eslint`:** `prefer-inject`, `prefer-on-push-component-change-detection`, and template a11y rules are on in the POC ([`eslint.config.mjs`](../../shoplab-poc/eslint.config.mjs)).
- **`provideBrowserGlobalErrorListeners`:** routes uncaught errors into Angular's `ErrorHandler`.

---

## Feature checklist

- [ ] `legacy-shop` runs on the latest Angular, **no** `NgModule`, **no** `*ngIf`/`*ngFor` (evidence: grep counts in the log)
- [ ] Step-by-step upgrade log exists ([m2-upgrade-log.md](./m2-upgrade-log.md)) and I added my own observations
- [ ] ShopLab POC has one functional guard, one interceptor (two here), one resolver; zero constructor injection (`grep -r "constructor(" shoplab-poc/src/app` shows no DI parameters)

## Definition of done

- [ ] I can explain why `ng update` goes one major at a time without notes
- [ ] I can explain `canMatch` vs. `canActivate`, and the interceptor chain order
- [ ] I can convert a class guard to a functional one on a whiteboard
- [ ] The tables above are filled in

## Concepts in my own words

| Concept | In my own words |
| --- | --- |
| Release cadence / LTS |  |
| What `ng update` does |  |
| esbuild application builder |  |
| NgModule → standalone |  |
| `@for` and `track` |  |
| `inject()` and injection context |  |
| `canMatch` vs. `canActivate` |  |
| Interceptor order and immutability |  |

## Resources

- [update.angular.dev](https://update.angular.dev) · [Angular releases](https://angular.dev/reference/releases) · [Update guide](https://angular.dev/update-guide)
- [Standalone migration](https://angular.dev/reference/migrations/standalone) · [Control flow migration](https://angular.dev/reference/migrations/control-flow) · [inject() migration](https://angular.dev/reference/migrations/inject-function)
- [Route guards](https://angular.dev/guide/routing/route-guards) · [HTTP interceptors](https://angular.dev/guide/http/interceptors)
