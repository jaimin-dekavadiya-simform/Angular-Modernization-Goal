import { httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { API_BASE_URL } from '../../core/config/api-base-url.token';
import { CartStore } from '../../core/cart/cart.store';
import { StockLiveService } from '../../core/live/stock-live.service';
import { Category, Paginated, Product } from '../../shared/models/shop.models';
import { ProductCard } from '../../shared/ui/product-card';

const PAGE_SIZE = 12;

/**
 * "Smart" (container) component: knows about HTTP, the cart and live stock, and hands plain
 * data to the presentational ProductCard.
 *
 * Data flow, read top to bottom (this is the M3 mental model):
 *
 *   typing -> searchInput (signal)
 *          -> toObservable -> debounceTime(300) -> toSignal  = `search`   (RxJS only where it earns its keep)
 *   search/category/sort change -> `page` snaps back to 1    (linkedSignal)
 *   search+category+sort+page   -> httpResource request       (re-fetches automatically, cancels the stale one)
 */
@Component({
  selector: 'app-product-list-page',
  imports: [ProductCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="mb-4 text-2xl font-semibold">Catalog</h1>

    <div class="mb-4 flex flex-wrap gap-3">
      <input
        #searchBox
        type="search"
        placeholder="Search products…  (press / to focus)"
        aria-label="Search products"
        class="min-w-64 flex-1 rounded border border-slate-300 px-3 py-2"
        [value]="searchInput()"
        (input)="onSearch($event)"
      />
      <select aria-label="Category" class="rounded border border-slate-300 px-2" (change)="onCategory($event)">
        <option value="">All categories</option>
        @for (c of categories.value() ?? []; track c.id) {
          <option [value]="c.slug">{{ c.name }}</option>
        }
      </select>
      <select aria-label="Sort" class="rounded border border-slate-300 px-2" (change)="onSort($event)">
        <option value="newest">Newest</option>
        <option value="price">Price ↑</option>
        <option value="-price">Price ↓</option>
        <option value="-rating">Top rated</option>
      </select>
    </div>

    @if (products.error(); as err) {
      <div role="alert" class="rounded border border-red-300 bg-red-50 p-4">
        Could not load products.
        <button type="button" class="ml-2 underline" (click)="products.reload()">Retry</button>
      </div>
    } @else if (products.value(); as result) {
      @if (result.data.length === 0) {
        <p class="py-12 text-center text-slate-500">No products match “{{ search() }}”.</p>
      } @else {
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-4" [class.opacity-60]="products.isLoading()">
          @for (p of result.data; track p.id; let first = $first) {
            <app-product-card
              [product]="p"
              [liveStock]="liveStock()[p.id]"
              [priority]="first"
              (addToCart)="cart.add($event)"
            />
          }
        </div>
        <nav class="mt-6 flex items-center justify-center gap-4" aria-label="Pagination">
          <button type="button" class="rounded border px-3 py-1 disabled:opacity-40"
            [disabled]="page() <= 1" (click)="page.set(page() - 1)">Previous</button>
          <span>Page {{ result.meta.page }} of {{ result.meta.totalPages }}</span>
          <button type="button" class="rounded border px-3 py-1 disabled:opacity-40"
            [disabled]="page() >= result.meta.totalPages" (click)="page.set(page() + 1)">Next</button>
        </nav>
      }
    } @else {
      <p class="py-12 text-center text-slate-500" aria-busy="true">Loading products…</p>
    }
  `,
})
export class ProductListPage {
  private readonly baseUrl = inject(API_BASE_URL);
  protected readonly cart = inject(CartStore);
  protected readonly liveStock = inject(StockLiveService).stock;

  // --- inputs from the user ---
  protected readonly searchInput = signal('');
  private readonly category = signal('');
  private readonly sort = signal('newest');

  /** Debounced copy of the search box. RxJS is the right tool for time-based logic. */
  protected readonly search = toSignal(
    toObservable(this.searchInput).pipe(debounceTime(300), distinctUntilChanged()),
    { initialValue: '' },
  );

  /** Resets to page 1 whenever a filter changes, but stays writable for Next/Previous. */
  protected readonly page = linkedSignal({
    source: () => ({ search: this.search(), category: this.category(), sort: this.sort() }),
    computation: () => 1,
  });

  // --- async data ---
  protected readonly products = httpResource<Paginated<Product>>(() => ({
    url: `${this.baseUrl}/products`,
    params: {
      page: this.page(),
      limit: PAGE_SIZE,
      sort: this.sort(),
      ...(this.search() ? { search: this.search() } : {}),
      ...(this.category() ? { category: this.category() } : {}),
    },
  }));
  protected readonly categories = httpResource<Category[]>(() => `${this.baseUrl}/categories`);

  // --- signal query: grab a template element ---
  private readonly searchBox = viewChild.required<ElementRef<HTMLInputElement>>('searchBox');

  protected readonly resultCount = computed(() => this.products.value()?.meta.total ?? 0);

  constructor() {
    // Runs once in the browser after the first render; never during SSR.
    afterNextRender(() => {
      document.addEventListener('keydown', (e) => {
        if (e.key === '/' && document.activeElement !== this.searchBox().nativeElement) {
          e.preventDefault();
          this.searchBox().nativeElement.focus();
        }
      });
    });
  }

  protected onSearch(event: Event): void {
    this.searchInput.set((event.target as HTMLInputElement).value);
  }
  protected onCategory(event: Event): void {
    this.category.set((event.target as HTMLSelectElement).value);
  }
  protected onSort(event: Event): void {
    this.sort.set((event.target as HTMLSelectElement).value);
  }
}
