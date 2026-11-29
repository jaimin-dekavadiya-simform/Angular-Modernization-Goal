# ADR 0001: Do not use micro-frontends for ShopLab

- **Status:** accepted (for this project; revisit if the triggers below happen)
- **Context:** Milestone 5 asks whether Module/Native Federation would help ShopLab.

## Context

ShopLab has four areas (catalog, cart/checkout, auth, admin) built by one person, deployed as one artifact, sharing one design language, one auth session and one cart store. Micro-frontends split a UI into independently built and deployed apps (a host plus remotes) composed in the browser at runtime.

## Decision

Keep a **single Angular application** organised by feature folders, with architecture rules enforced by lint ([`eslint.config.mjs`](../../shoplab-poc/eslint.config.mjs)). Admin stays a lazy-loaded route, which already gives it a separate chunk and separate load time.

## Reasons

1. **The problem micro-frontends solve is organisational** (many teams deploying independently). We have one team and one pipeline.
2. **Lazy routes already deliver the performance benefit:** the 277 kB Material-heavy admin area never reaches non-admin visitors ([metrics](../metrics/baseline.md)).
3. **Costs would be real:** shared singletons (`@angular/core`, router) need version alignment at runtime; the cart, session and price formatting would need cross-app contracts; failures move from build time to runtime; local development and testing get harder; each remote adds network round trips.
4. **Boundaries are achievable cheaper:** `shared ← core ← features` with lint failing a bad import gives most of the isolation benefit with no runtime machinery.

## Consequences

- Faster to build and debug; one deployment; one bundle budget.
- If the codebase outgrows a single project, the next step is an **Nx workspace with libraries** (`ui`, `data-access`, feature libs) and tag-based boundary rules, still one deployable.

## Revisit when

- Separate teams must release admin and storefront on **different cadences**, or
- A piece of a legacy app must be replaced incrementally while staying live, or
- Build/test times for the whole app become a bottleneck even with Nx caching and `affected`.
