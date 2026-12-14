import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="py-16 text-center">
      <h1 class="text-3xl font-semibold">Page not found</h1>
      <p class="mt-2 text-slate-500">That page or product does not exist.</p>
      <a routerLink="/" class="mt-4 inline-block underline">Back to the catalog</a>
    </div>
  `,
})
export class NotFoundPage {}
