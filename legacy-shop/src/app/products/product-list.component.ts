import { Component, OnInit, inject } from '@angular/core';
import { Product } from '../core/models';
import { CartService } from '../core/cart.service';
import { ProductService } from './product.service';
import { AsyncPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PriceFormatPipe } from '../shared/price-format.pipe';

@Component({
    selector: 'app-product-list',
    templateUrl: './product-list.component.html',
    imports: [RouterLink, PriceFormatPipe, AsyncPipe]
})
export class ProductListComponent implements OnInit {
  private productService = inject(ProductService);
  cart = inject(CartService);

  products: Product[] = [];
  state: 'loading' | 'ready' | 'error' = 'loading';

  ngOnInit(): void {
    this.productService.list(12).subscribe({
      next: (res) => {
        this.products = res.data;
        this.state = 'ready';
      },
      error: () => (this.state = 'error'),
    });
  }

  add(p: Product): void {
    this.cart.add(p);
  }
}
