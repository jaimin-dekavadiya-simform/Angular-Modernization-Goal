import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { Product } from '../core/models';
import { ProductService } from './product.service';

export const productResolver: ResolveFn<Product> = (route) =>
  inject(ProductService).get(route.paramMap.get('id') as string);
