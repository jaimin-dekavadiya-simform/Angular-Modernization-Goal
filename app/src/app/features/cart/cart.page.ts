import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartStore } from '../../core/cart/cart.store';
import { PriceFormatPipe } from '../../shared/pipes/price-format.pipe';
import { QuantityStepper } from '../../shared/ui/quantity-stepper';

@Component({
  selector: 'app-cart-page',
  imports: [RouterLink, PriceFormatPipe, QuantityStepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="mb-4 text-2xl font-semibold">Your cart</h1>
    @if (cart.isEmpty()) {
      <p class="py-12 text-center text-slate-500">
        Your cart is empty. <a routerLink="/" class="underline">Browse the catalog</a>.
      </p>
    } @else {
      <ul class="divide-y divide-slate-200 rounded border border-slate-200 bg-white">
        @for (line of cart.lines(); track line.productId) {
          <li class="flex flex-wrap items-center gap-4 p-3">
            <a [routerLink]="['/products', line.productId]" class="flex-1 font-medium hover:underline">{{ line.name }}</a>
            <span>{{ line.price | priceFormat }}</span>
            <app-quantity-stepper
              [value]="line.quantity"
              [max]="line.stock"
              (valueChange)="cart.setQuantity(line.productId, $event)"
            />
            <span class="w-24 text-right font-medium">{{ line.price * line.quantity | priceFormat }}</span>
            <button type="button" class="text-sm text-red-600 underline" (click)="cart.remove(line.productId)">Remove</button>
          </li>
        }
      </ul>
      <div class="mt-4 flex items-center justify-between">
        <p class="text-xl font-semibold">Subtotal: {{ cart.subtotal() | priceFormat }}</p>
        <a routerLink="/checkout" class="rounded bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700">Checkout</a>
      </div>
    }
  `,
})
export class CartPage {
  protected readonly cart = inject(CartStore);
}
