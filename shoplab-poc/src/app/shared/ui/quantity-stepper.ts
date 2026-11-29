import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

/**
 * M3: `model()` is a writable signal input that also emits `valueChange`.
 * Parent can use `[(value)]="qty"` (two-way) or `[value]` + `(valueChange)` (one-way down,
 * event up), which is what the cart page does because its source of truth is the store.
 */
@Component({
  selector: 'app-quantity-stepper',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="inline-flex items-center rounded border border-slate-300">
      <button type="button" class="px-2 py-1 disabled:opacity-40" aria-label="Decrease quantity"
        [disabled]="value() <= min()" (click)="value.set(value() - 1)">−</button>
      <span class="min-w-8 text-center" data-testid="qty">{{ value() }}</span>
      <button type="button" class="px-2 py-1 disabled:opacity-40" aria-label="Increase quantity"
        [disabled]="value() >= max()" (click)="value.set(value() + 1)">+</button>
    </div>
  `,
})
export class QuantityStepper {
  readonly value = model.required<number>();
  readonly min = input(1);
  readonly max = input(99);
}
