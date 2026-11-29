import { Product } from '../../shared/models/shop.models';

export interface CartLine {
  productId: number;
  name: string;
  slug: string;
  price: number;
  stock: number;
  quantity: number;
}

/**
 * Pure functions: no Angular, no state, trivially unit-tested.
 * The SignalStore (cart.store.ts) is just a thin shell that calls these.
 */
export function addToLines(lines: CartLine[], product: Product, quantity = 1): CartLine[] {
  const existing = lines.find((l) => l.productId === product.id);
  if (!existing) {
    // clamp() returns `min` when max < min, so an out-of-stock product must be rejected first.
    if (product.stock < 1) return lines;
    const qty = clamp(quantity, 1, product.stock);
    return qty < 1
      ? lines
      : [
          ...lines,
          {
            productId: product.id,
            name: product.name,
            slug: product.slug,
            price: product.price,
            stock: product.stock,
            quantity: qty,
          },
        ];
  }
  return setLineQuantity(lines, product.id, existing.quantity + quantity);
}

export function setLineQuantity(lines: CartLine[], productId: number, quantity: number): CartLine[] {
  return lines.flatMap((l) => {
    if (l.productId !== productId) return [l];
    const qty = clamp(quantity, 0, l.stock);
    return qty === 0 ? [] : [{ ...l, quantity: qty }];
  });
}

export function countOf(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.quantity, 0);
}

/** Money in cents to dodge 0.1 + 0.2 floating point drift, converted back at the end. */
export function subtotalOf(lines: CartLine[]): number {
  const cents = lines.reduce((sum, l) => sum + Math.round(l.price * 100) * l.quantity, 0);
  return cents / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.floor(n)));
}
