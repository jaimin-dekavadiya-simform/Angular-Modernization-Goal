import { Provider } from '@angular/core';
import { HttpProductRepository } from './http-product.repository';
import { InMemoryProductRepository } from './in-memory-product.repository';
import { ProductRepository } from './product.repository';
import { Product } from '../../shared/models/shop.models';

/** Production wiring: the repository talks to shoplab-api. */
export function provideProductRepository(): Provider {
  return { provide: ProductRepository, useClass: HttpProductRepository };
}

/** Test/offline wiring: swap the implementation without touching a single consumer. */
export function provideInMemoryProducts(seed?: Product[]): Provider {
  return { provide: ProductRepository, useFactory: () => new InMemoryProductRepository(seed) };
}
