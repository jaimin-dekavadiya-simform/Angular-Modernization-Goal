import { TestBed } from '@angular/core/testing';
import { PRICE_FORMAT, PriceFormatPipe } from './price-format.pipe';

describe('PriceFormatPipe', () => {
  it('formats with the root default (USD symbol)', () => {
    const pipe = TestBed.runInInjectionContext(() => new PriceFormatPipe());
    expect(pipe.transform(1234.5)).toBe('$1,234.50');
    expect(pipe.transform(null)).toBe('');
  });

  it('respects an overridden PRICE_FORMAT token (what the admin route does)', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: PRICE_FORMAT, useValue: { currency: 'USD', display: 'code' } }],
    });
    const pipe = TestBed.runInInjectionContext(() => new PriceFormatPipe());
    expect(pipe.transform(12)).toMatch(/^USD\s12\.00$/);
  });
});
