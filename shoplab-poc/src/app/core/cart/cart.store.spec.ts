import { TestBed } from '@angular/core/testing';
import { makeProduct } from '../data/in-memory-product.repository';
import { CartStore } from './cart.store';

describe('CartStore', () => {
  beforeEach(() => localStorage.clear());

  it('derives count and subtotal from lines', () => {
    const store = TestBed.inject(CartStore);
    store.add(makeProduct({ id: 1, price: 10, stock: 5 }), 2);
    store.add(makeProduct({ id: 2, price: 5, stock: 5 }));
    expect(store.count()).toBe(3);
    expect(store.subtotal()).toBe(25);
    expect(store.isEmpty()).toBe(false);
  });

  it('persists to localStorage through its effect and restores on next start', () => {
    const first = TestBed.inject(CartStore);
    first.add(makeProduct({ id: 7, stock: 5 }), 2);
    TestBed.tick(); // flush effects (zoneless: effects run when change detection ticks)
    expect(JSON.parse(localStorage.getItem('shoplab.cart')!)[0].quantity).toBe(2);

    TestBed.resetTestingModule(); // simulates a page reload: new injector, same localStorage
    const second = TestBed.inject(CartStore);
    expect(second.count()).toBe(2);
  });

  it('clear() empties the cart', () => {
    const store = TestBed.inject(CartStore);
    store.add(makeProduct());
    store.clear();
    expect(store.isEmpty()).toBe(true);
  });
});
