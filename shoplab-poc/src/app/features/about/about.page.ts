import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Fully static page: the build prerenders it to plain HTML (RenderMode.Prerender). */
@Component({
  selector: 'app-about-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="mb-4 text-2xl font-semibold">About this proof of concept</h1>
    <p class="mb-3 max-w-2xl">
      ShopLab is a deliberately boring shop used to practise modern Angular. Each technique below is
      implemented in this repository and explained in <code>docs/learnings</code>.
    </p>
    <ul class="list-disc space-y-1 pl-6">
      <li>Milestone 2: functional guard, interceptors, resolver, <code>inject()</code>, standalone, control flow</li>
      <li>Milestone 3: signals, SignalStore cart, <code>httpResource</code>, RxJS interop, typed and signal forms</li>
      <li>Milestone 4: OnPush, zoneless, <code>&#64;defer</code>, lazy routes, SSR + hydration, NgOptimizedImage, budgets</li>
      <li>Milestone 5: feature structure, injection tokens, Material admin, tests, lint-enforced boundaries</li>
    </ul>
  `,
})
export class AboutPage {}
