import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Product, ProductListResponse } from '../core/models';

@Injectable({ providedIn: 'root' })
export class ProductService {
  private http = inject(HttpClient);

  private base = 'http://localhost:3000/api';

  list(limit = 12): Observable<ProductListResponse> {
    return this.http.get<ProductListResponse>(this.base + '/products?limit=' + limit);
  }

  get(id: string): Observable<Product> {
    return this.http.get<Product>(this.base + '/products/' + id);
  }
}
