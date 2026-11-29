import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { API_BASE_URL } from '../../core/config/api-base-url.token';
import { Review } from '../../shared/models/shop.models';

/**
 * The slow part of the page (the API waits 1.5 s on purpose). It lives in its own component
 * so `@defer` can keep it, and the HTTP call it makes, out of the initial load entirely.
 */
@Component({
  selector: 'app-reviews',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 class="mb-2 text-lg font-semibold">Reviews</h2>
    @if (reviews.hasValue()) {
      @for (r of reviews.value(); track r.id) {
        <div class="mb-2 rounded border border-slate-200 p-3">
          <p class="text-sm text-slate-500">★ {{ r.rating }} · {{ r.createdAt | date: 'mediumDate' }}</p>
          <p>{{ r.comment }}</p>
        </div>
      } @empty {
        <p class="text-slate-500">No reviews yet.</p>
      }
    } @else if (reviews.error()) {
      <p role="alert">Could not load reviews.</p>
    } @else {
      <p aria-busy="true" class="text-slate-500">Loading reviews…</p>
    }
  `,
})
export class Reviews {
  readonly productId = input.required<number>();
  private readonly baseUrl = inject(API_BASE_URL);

  protected readonly reviews = httpResource<Review[]>(
    () => `${this.baseUrl}/products/${this.productId()}/reviews`,
  );
}
