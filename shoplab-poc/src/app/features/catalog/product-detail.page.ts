import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { CartStore } from '../../core/cart/cart.store';
import { Product } from '../../shared/models/shop.models';
import { PriceFormatPipe } from '../../shared/pipes/price-format.pipe';
import { QuantityStepper } from '../../shared/ui/quantity-stepper';
import { RelatedProducts } from './related-products';
import { Reviews } from './reviews';

/**
 * `product` is not fetched here. The route's resolver (product.resolver.ts) already did it,
 * and `withComponentInputBinding()` hands the result to this input. So the component is a pure
 * function of its input: easy to render on the server and easy to test.
 */
@Component({
  selector: 'app-product-detail-page',
  imports: [NgOptimizedImage, PriceFormatPipe, QuantityStepper, Reviews, RelatedProducts],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-8 md:grid-cols-2">
      @if (product().imageUrl) {
        <img
          [ngSrc]="product().slug"
          ngSrcset="400w, 800w"
          sizes="(min-width: 768px) 50vw, 100vw"
          width="400"
          height="300"
          priority
          [alt]="product().name"
          class="h-auto w-full rounded-lg bg-slate-100"
        />
      }
      <section>
        <h1 class="text-3xl font-semibold">{{ product().name }}</h1>
        <p class="mt-1 text-slate-500">{{ product().category?.name }} · ★ {{ product().rating }} ({{ product().reviewCount }})</p>
        <p class="mt-4">{{ product().description }}</p>
        <p class="mt-4 text-2xl font-semibold">{{ product().price | priceFormat }}</p>

        @if (product().stock > 0) {
          <div class="mt-4 flex items-center gap-4">
            <app-quantity-stepper [(value)]="quantity" [max]="product().stock" />
            <button type="button" class="rounded bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
              (click)="add()">Add to cart</button>
          </div>
          @if (justAdded()) {
            <p class="mt-2 text-emerald-600" role="status">Added to cart.</p>
          }
        } @else {
          <p class="mt-4 font-medium text-red-600">Out of stock</p>
        }
      </section>
    </div>

    <!--
      Incremental hydration: the server renders this block, but the browser keeps it as inert
      HTML until it scrolls into view, then downloads its JS and "wakes it up".
    -->
    @defer (hydrate on viewport) {
      @if (product().category; as category) {
        <section class="mt-10">
          <app-related-products [categorySlug]="category.slug" [excludeId]="product().id" />
        </section>
      }
    } @placeholder {
      <div class="mt-10 h-24"></div>
    }

    <!--
      Reviews are slow (1.5 s) and below the fold. Without a hydrate trigger the SERVER renders
      only the placeholder, so the page is not held up. The browser fetches the chunk (prefetched
      when idle) and the data only when the placeholder becomes visible.
    -->
    @defer (on viewport; prefetch on idle) {
      <section class="mt-10"><app-reviews [productId]="product().id" /></section>
    } @placeholder (minimum 200ms) {
      <div class="mt-10 h-32 rounded border border-dashed border-slate-300 p-4 text-slate-400">
        Reviews load when you scroll here.
      </div>
    } @loading (after 100ms; minimum 500ms) {
      <div class="mt-10 h-32 animate-pulse rounded bg-slate-100" aria-busy="true"></div>
    } @error {
      <p class="mt-10" role="alert">Reviews failed to load.</p>
    }
  `,
})
export class ProductDetailPage {
  readonly product = input.required<Product>();

  private readonly cart = inject(CartStore);
  protected readonly quantity = signal(1);
  protected readonly justAdded = signal(false);

  constructor() {
    const title = inject(Title);
    const meta = inject(Meta);
    // Re-runs whenever `product` changes (e.g. navigating /products/1 -> /products/2 reuses this
    // component). Runs on the server too, so crawlers see the title and description.
    effect(() => {
      title.setTitle(`${this.product().name} · ShopLab`);
      meta.updateTag({ name: 'description', content: this.product().description });
    });
  }

  protected add(): void {
    this.cart.add(this.product(), this.quantity());
    this.justAdded.set(true);
  }
}
