import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'priceFormat' })
export class PriceFormatPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return value == null ? 'n/a' : '$' + value.toFixed(2);
  }
}
