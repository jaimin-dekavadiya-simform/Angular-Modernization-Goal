import { Observable } from 'rxjs';
import { Paginated, Product, ProductDraft, ProductQuery } from '../../shared/models/shop.models';

/**
 * M5: the contract the app depends on. An abstract class doubles as a DI token (interfaces
 * vanish at runtime, classes don't). Consumers write `inject(ProductRepository)` and never
 * know whether data comes from HTTP, memory, or a test double.
 *
 * Which implementation is used is decided in ONE place: `provideProductRepository()` below,
 * called from app.config.ts. Tests call `provideInMemoryProducts()` instead.
 */
export abstract class ProductRepository {
  abstract list(query?: ProductQuery): Observable<Paginated<Product>>;
  abstract get(id: number): Observable<Product>;
  abstract create(draft: ProductDraft): Observable<Product>;
  abstract update(id: number, draft: Partial<ProductDraft>): Observable<Product>;
  abstract remove(id: number): Observable<void>;
}
