import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RedirectCommand, Router, convertToParamMap, provideRouter } from '@angular/router';
import { firstValueFrom, isObservable, of } from 'rxjs';
import { provideInMemoryProducts } from '../../core/data/product-providers';
import { makeProduct } from '../../core/data/in-memory-product.repository';
import { productResolver } from './product.resolver';

describe('productResolver (runs against the in-memory repository: no HTTP, no mocks)', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideInMemoryProducts([makeProduct({ id: 5, name: 'Chair' })])],
    }),
  );

  const run = async (id: string) => {
    const route = { paramMap: convertToParamMap({ id }) } as ActivatedRouteSnapshot;
    const out = TestBed.runInInjectionContext(() => productResolver(route, {} as never));
    return firstValueFrom(isObservable(out) ? out : of(out));
  };

  it('resolves an existing product', async () => {
    expect(await run('5')).toMatchObject({ id: 5, name: 'Chair' });
  });

  it('redirects to /not-found for an unknown id', async () => {
    const result = await run('999');
    expect(result).toBeInstanceOf(RedirectCommand);
    const target = (result as RedirectCommand).redirectTo;
    expect(TestBed.inject(Router).serializeUrl(target as never)).toBe('/not-found');
  });

  it('redirects for a junk id like "abc"', async () => {
    expect(await run('abc')).toBeInstanceOf(RedirectCommand);
  });
});
