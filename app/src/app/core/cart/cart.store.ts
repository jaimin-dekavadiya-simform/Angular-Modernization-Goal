import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, computed, effect, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { Product } from '../../shared/models/shop.models';
import { CartLine, addToLines, countOf, setLineQuantity, subtotalOf } from './cart.logic';

const STORAGE_KEY = 'shoplab.cart';

interface CartState {
  lines: CartLine[];
}

/**
 * M3, step 3: the cart as an NgRx SignalStore.
 *
 *   withState     -> the single source of truth (becomes one signal per property)
 *   withComputed  -> derived values, memoised (count, subtotal)
 *   withMethods   -> the ONLY way to change state, via patchState (immutable updates)
 *   withHooks     -> lifecycle: restore from localStorage, then persist on every change
 *
 * Compare with the earlier steps in docs/learnings/m3-signals-state.md (BehaviorSubject, then a
 * plain signal service). Same behaviour, three different amounts of ceremony.
 */
export const CartStore = signalStore(
  { providedIn: 'root' },
  withState<CartState>({ lines: [] }),
  withComputed(({ lines }) => ({
    count: computed(() => countOf(lines())),
    subtotal: computed(() => subtotalOf(lines())),
    isEmpty: computed(() => lines().length === 0),
  })),
  withMethods((store) => ({
    add(product: Product, quantity = 1): void {
      patchState(store, (s) => ({ lines: addToLines(s.lines, product, quantity) }));
    },
    setQuantity(productId: number, quantity: number): void {
      patchState(store, (s) => ({ lines: setLineQuantity(s.lines, productId, quantity) }));
    },
    remove(productId: number): void {
      patchState(store, (s) => ({ lines: setLineQuantity(s.lines, productId, 0) }));
    },
    clear(): void {
      patchState(store, { lines: [] });
    },
  })),
  withHooks({
    onInit(store) {
      if (!isPlatformBrowser(inject(PLATFORM_ID))) return; // no localStorage during SSR

      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) patchState(store, { lines: JSON.parse(raw) as CartLine[] });
      } catch {
        /* corrupt or blocked storage: start with an empty cart */
      }

      // effect() is allowed here because hooks run in an injection context.
      effect(() => {
        const lines = store.lines();
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
        } catch {
          /* ignore quota/private-mode errors */
        }
      });
    },
  }),
);
