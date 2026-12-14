import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CartStore } from '../../core/cart/cart.store';
import { Order } from '../../shared/models/shop.models';
import { PriceFormatPipe } from '../../shared/pipes/price-format.pipe';
import { CheckoutPayload, OrderService } from './order.service';

/** Custom validator: "MM/YY" must not be in the past. Returns null when valid. */
export function notExpired(control: AbstractControl<string>): ValidationErrors | null {
  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(control.value);
  if (!match) return null; // the pattern validator reports format problems
  const expiresAtEndOfMonth = new Date(2000 + Number(match[2]), Number(match[1]), 1);
  return expiresAtEndOfMonth > new Date() ? null : { expired: true };
}

/**
 * M3: typed reactive forms. `NonNullableFormBuilder` makes every control `string` (not
 * `string | null`), so `form.getRawValue()` is fully typed and matches CheckoutPayload.
 * The API validates the same rules (see shoplab-api README), so we mirror them for fast feedback.
 */
@Component({
  selector: 'app-checkout-page',
  imports: [ReactiveFormsModule, RouterLink, PriceFormatPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (confirmation(); as order) {
      <section class="rounded border border-emerald-300 bg-emerald-50 p-6" role="status">
        <h1 class="text-2xl font-semibold">Thank you!</h1>
        <p>Order #{{ order.id }} for {{ order.total | priceFormat }} is {{ order.status }}.</p>
        <a routerLink="/" class="mt-3 inline-block underline">Continue shopping</a>
      </section>
    } @else if (cart.isEmpty()) {
      <p class="py-12 text-center text-slate-500">Nothing to check out. <a routerLink="/" class="underline">Browse the catalog</a>.</p>
    } @else {
      <h1 class="mb-4 text-2xl font-semibold">Checkout · {{ cart.subtotal() | priceFormat }}</h1>
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate class="grid max-w-xl gap-3">
        <fieldset formGroupName="shippingAddress" class="grid gap-3">
          <legend class="font-medium">Shipping address</legend>
          @for (f of addressFields; track f.name) {
            <label class="grid gap-1 text-sm">
              {{ f.label }}
              <input [formControlName]="f.name" [attr.aria-label]="f.label" class="rounded border border-slate-300 px-3 py-2" />
              @if (showError('shippingAddress.' + f.name)) {
                <span class="text-red-600" role="alert">{{ f.label }} is invalid.</span>
              }
            </label>
          }
        </fieldset>
        <fieldset formGroupName="payment" class="grid gap-3">
          <legend class="font-medium">Payment (fake; 4242 4242 4242 4242 works, …0002 is declined)</legend>
          @for (f of paymentFields; track f.name) {
            <label class="grid gap-1 text-sm">
              {{ f.label }}
              <input [formControlName]="f.name" [attr.aria-label]="f.label" [placeholder]="f.hint" class="rounded border border-slate-300 px-3 py-2" />
              @if (showError('payment.' + f.name)) {
                <span class="text-red-600" role="alert">
                  {{ f.label }}
                  {{ form.get('payment.' + f.name)?.hasError('expired') ? 'has expired.' : 'is invalid.' }}
                </span>
              }
            </label>
          }
        </fieldset>

        @if (serverError(); as message) {
          <p class="rounded border border-red-300 bg-red-50 p-3" role="alert">{{ message }}</p>
        }
        <button type="submit" [disabled]="submitting()"
          class="rounded bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:bg-slate-300">
          {{ submitting() ? 'Placing order…' : 'Place order' }}
        </button>
      </form>
    }
  `,
})
export class CheckoutPage {
  protected readonly cart = inject(CartStore);
  private readonly orders = inject(OrderService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly addressFields = [
    { name: 'fullName', label: 'Full name' },
    { name: 'line1', label: 'Address line 1' },
    { name: 'line2', label: 'Address line 2 (optional)' },
    { name: 'city', label: 'City' },
    { name: 'postalCode', label: 'Postal code' },
    { name: 'country', label: 'Country' },
  ] as const;
  protected readonly paymentFields = [
    { name: 'cardNumber', label: 'Card number', hint: '16 digits' },
    { name: 'expiry', label: 'Expiry', hint: 'MM/YY' },
    { name: 'cvc', label: 'CVC', hint: '3 or 4 digits' },
  ] as const;

  readonly form = this.fb.group({
    shippingAddress: this.fb.group({
      fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
      line1: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(120)]],
      line2: [''],
      city: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(60)]],
      postalCode: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9 -]{3,10}$/)]],
      country: ['', [Validators.required]],
    }),
    payment: this.fb.group({
      cardNumber: ['', [Validators.required, Validators.pattern(/^\d{16}$/)]],
      expiry: ['', [Validators.required, Validators.pattern(/^(0[1-9]|1[0-2])\/\d{2}$/), notExpired]],
      cvc: ['', [Validators.required, Validators.pattern(/^\d{3,4}$/)]],
    }),
  });

  protected readonly submitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmation = signal<Order | null>(null);

  protected showError(path: string): boolean {
    const control = this.form.get(path);
    return !!control && control.invalid && (control.touched || control.dirty);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched(); // reveals every error at once
      return;
    }
    this.submitting.set(true);
    this.serverError.set(null);

    const payload: CheckoutPayload = this.form.getRawValue();
    if (!payload.shippingAddress.line2) delete payload.shippingAddress.line2;

    this.orders.placeOrder(this.cart.lines(), payload).subscribe({
      next: (order) => {
        this.cart.clear();
        this.confirmation.set(order);
        this.submitting.set(false);
      },
      error: (err: unknown) => {
        this.serverError.set(describe(err));
        this.submitting.set(false);
      },
    });
  }
}

function describe(err: unknown): string {
  if (!(err instanceof HttpErrorResponse)) return 'Something went wrong. Please try again.';
  switch (err.status) {
    case 400: {
      const m = err.error?.message;
      return Array.isArray(m) ? m.join(' · ') : (m ?? 'Please check the form.');
    }
    case 402:
      return 'Payment declined. Try another card.';
    case 409:
      return err.error?.message ?? 'Not enough stock for one of the items.';
    default:
      return 'Something went wrong. Please try again.';
  }
}
