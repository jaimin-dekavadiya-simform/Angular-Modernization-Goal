import { makeProduct } from '../data/in-memory-product.repository';
import { addToLines, countOf, setLineQuantity, subtotalOf } from './cart.logic';

describe('cart logic (pure functions)', () => {
  const lamp = makeProduct({ id: 1, price: 0.1, stock: 3 });
  const desk = makeProduct({ id: 2, price: 0.2, stock: 10 });

  it('adds a new line, then increments the same line', () => {
    const once = addToLines([], lamp);
    expect(once).toHaveLength(1);
    expect(addToLines(once, lamp, 2)[0].quantity).toBe(3);
  });

  it('never exceeds stock', () => {
    expect(addToLines([], lamp, 99)[0].quantity).toBe(3);
    const full = addToLines([], lamp, 3);
    expect(addToLines(full, lamp, 1)[0].quantity).toBe(3);
  });

  it('ignores out-of-stock products', () => {
    expect(addToLines([], makeProduct({ stock: 0 }))).toEqual([]);
  });

  it('removes a line when quantity becomes 0', () => {
    const lines = addToLines(addToLines([], lamp), desk);
    expect(setLineQuantity(lines, 1, 0).map((l) => l.productId)).toEqual([2]);
  });

  it('does not mutate its input', () => {
    const lines = addToLines([], lamp);
    const snapshot = JSON.stringify(lines);
    addToLines(lines, lamp, 1);
    setLineQuantity(lines, 1, 0);
    expect(JSON.stringify(lines)).toBe(snapshot);
  });

  it('sums money without floating point drift (0.1 + 0.2)', () => {
    const lines = addToLines(addToLines([], lamp), desk);
    expect(subtotalOf(lines)).toBe(0.3); // 0.1 + 0.2 === 0.30000000000000004 in plain JS
    expect(countOf(lines)).toBe(2);
  });
});
