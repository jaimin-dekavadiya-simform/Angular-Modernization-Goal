import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { API_BASE_URL } from '../../core/config/api-base-url.token';
import { Paginated, Product } from '../../shared/models/shop.models';
import { PriceFormatPipe } from '../../shared/pipes/price-format.pipe';

/** Cheap, fast block: rendered on the server, hydrated lazily (see product-detail.page.ts). */
@Component({
  selector: 'app-related-products',
  imports: [RouterLink, PriceFormatPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 class="mb-2 text-lg font-semibold">More in this category</h2>
    <ul class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      @for (p of related(); track p.id) {
        <li class="rounded border border-slate-200 p-3">
          <a [routerLink]="['/products', p.id]" class="font-medium hover:underline">{{ p.name }}</a>
          <p class="text-sm">{{ p.price | priceFormat }}</p>
        </li>
      }
    </ul>
  `,
})
export class RelatedProducts {
  readonly categorySlug = input.required<string>();
  readonly excludeId = input.required<number>();
  private readonly baseUrl = inject(API_BASE_URL);

  private readonly result = httpResource<Paginated<Product>>(() => ({
    url: `${this.baseUrl}/products`,
    params: { category: this.categorySlug(), limit: 5 },
  }));

  protected readonly related = computed(() =>
    (this.result.value()?.data ?? []).filter((p) => p.id !== this.excludeId()).slice(0, 4),
  );
}
