import { InjectionToken, Pipe, PipeTransform, inject } from '@angular/core';

export interface PriceFormat {
  currency: string;
  display: 'symbol' | 'code';
}

/**
 * M5 (advanced DI): a token with a tree-shakable default (`providedIn: 'root'`).
 * Any injector below the root can override it. The admin routes do exactly that
 * (see features/admin/admin.routes.ts), so the same pipe prints "$12.00" in the
 * catalog and "USD 12.00" in the admin table.
 */
export const PRICE_FORMAT = new InjectionToken<PriceFormat>('PRICE_FORMAT', {
  providedIn: 'root',
  factory: () => ({ currency: 'USD', display: 'symbol' }),
});

/** Pure pipe: re-runs only when the input value changes, so it is cheap in lists. */
@Pipe({ name: 'priceFormat' })
export class PriceFormatPipe implements PipeTransform {
  private readonly format = inject(PRICE_FORMAT);

  transform(value: number | null | undefined): string {
    if (value == null) return '';
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: this.format.currency,
      currencyDisplay: this.format.display,
    }).format(value);
  }
}
