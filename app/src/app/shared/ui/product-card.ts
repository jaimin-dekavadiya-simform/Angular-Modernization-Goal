import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Product } from '../models/shop.models';
import { PriceFormatPipe } from '../pipes/price-format.pipe';

/**
 * Presentational ("dumb") component: everything comes in through input(), everything goes out
 * through output(). It knows nothing about the cart, the router state or HTTP.
 *
 * OnPush: Angular re-checks this component only when an input signal changes or an event
 * fires inside it. With signal inputs that is exactly the set of cases that matter.
 */
@Component({
  selector: 'app-product-card',
  imports: [NgOptimizedImage, RouterLink, PriceFormatPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="flex h-full flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
      <a [routerLink]="['/products', product().id]" class="block bg-slate-100">
        @if (product().imageUrl) {
          <img
            [ngSrc]="product().slug"
            ngSrcset="400w, 800w"
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 100vw"
            width="400"
            height="300"
            [priority]="priority()"
            [alt]="product().name"
            class="h-auto w-full"
          />
        } @else {
          <div class="flex aspect-[4/3] items-center justify-center text-slate-400">No image</div>
        }
      </a>
      <div class="flex flex-1 flex-col gap-1 p-3">
        <a [routerLink]="['/products', product().id]" class="font-medium hover:underline">
          {{ product().name }}
        </a>
        <p class="text-sm text-slate-500">{{ product().category?.name }} · ★ {{ product().rating }}</p>
        <p class="mt-auto text-lg font-semibold">{{ product().price | priceFormat }}</p>
        @switch (stockState()) {
          @case ('out') {
            <p class="text-sm font-medium text-red-600">Out of stock</p>
          }
          @case ('low') {
            <p class="text-sm font-medium text-amber-600">Only {{ stock() }} left</p>
          }
          @default {
            <p class="text-sm text-emerald-600">In stock</p>
          }
        }
        <button
          type="button"
          class="mt-2 rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          [disabled]="stock() === 0"
          (click)="addToCart.emit(product())"
        >
          Add to cart
        </button>
      </div>
    </article>
  `,
})
export class ProductCard {
  readonly product = input.required<Product>();
  /** Live stock from the websocket; falls back to the value that came with the product. */
  readonly liveStock = input<number | undefined>();
  /** Set on the first row only: it is the likely Largest Contentful Paint image. */
  readonly priority = input(false);

  readonly addToCart = output<Product>();

  protected readonly stock = computed(() => this.liveStock() ?? this.product().stock);
  protected readonly stockState = computed(() => {
    const s = this.stock();
    return s === 0 ? 'out' : s <= 5 ? 'low' : 'ok';
  });
}
