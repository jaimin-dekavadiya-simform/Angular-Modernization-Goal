import { Observable, of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { Paginated, Product, ProductDraft, ProductQuery } from '../../shared/models/shop.models';
import { ProductRepository } from './product.repository';

export function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 1,
    name: 'Test Lamp',
    slug: 'test-lamp',
    description: 'A lamp for tests',
    price: 25,
    stock: 5,
    imageUrl: null,
    images: [],
    rating: 4,
    reviewCount: 2,
    categoryId: 1,
    category: { id: 1, name: 'Home', slug: 'home' },
    ...overrides,
  };
}

/**
 * Test double and offline fallback. Same contract as the HTTP version, no network.
 * Not @Injectable on purpose: it is built by a factory (see product-providers.ts), and a
 * constructor parameter of type Product[] is not something Angular could inject.
 */
export class InMemoryProductRepository extends ProductRepository {
  private nextId = 100;

  constructor(private products: Product[] = [makeProduct(), makeProduct({ id: 2, name: 'Desk', slug: 'desk' })]) {
    super();
  }

  override list(query: ProductQuery = {}): Observable<Paginated<Product>> {
    const term = query.search?.toLowerCase() ?? '';
    const data = this.products.filter((p) => p.name.toLowerCase().includes(term));
    return of({ data, meta: { total: data.length, page: 1, limit: data.length, totalPages: 1 } });
  }

  override get(id: number): Observable<Product> {
    const found = this.products.find((p) => p.id === id);
    return found
      ? of(found)
      : throwError(() => new HttpErrorResponse({ status: 404, statusText: 'Not Found' }));
  }

  override create(draft: ProductDraft): Observable<Product> {
    const created = makeProduct({ ...draft, id: this.nextId++, slug: draft.name.toLowerCase().replace(/\s+/g, '-') });
    this.products = [...this.products, created];
    return of(created);
  }

  override update(id: number, draft: Partial<ProductDraft>): Observable<Product> {
    this.products = this.products.map((p) => (p.id === id ? { ...p, ...draft } : p));
    return this.get(id);
  }

  override remove(id: number): Observable<void> {
    this.products = this.products.filter((p) => p.id !== id);
    return of(undefined);
  }
}
