import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Product } from '../core/models';

import { PriceFormatPipe } from '../shared/price-format.pipe';

@Component({
    selector: 'app-product-detail',
    templateUrl: './product-detail.component.html',
    imports: [RouterLink, PriceFormatPipe]
})
export class ProductDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);

  product?: Product;

  ngOnInit(): void {
    this.product = this.route.snapshot.data['product'];
  }
}
