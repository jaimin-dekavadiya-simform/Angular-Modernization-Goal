import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Paginated, Product, ProductDraft, ProductQuery } from '../../shared/models/shop.models';
import { API_BASE_URL } from '../config/api-base-url.token';
import { ProductRepository } from './product.repository';

@Injectable()
export class HttpProductRepository extends ProductRepository {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/products`;

  override list(query: ProductQuery = {}): Observable<Paginated<Product>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') params = params.set(key, String(value));
    }
    return this.http.get<Paginated<Product>>(this.url, { params });
  }

  override get(id: number): Observable<Product> {
    return this.http.get<Product>(`${this.url}/${id}`);
  }

  override create(draft: ProductDraft): Observable<Product> {
    return this.http.post<Product>(this.url, draft);
  }

  override update(id: number, draft: Partial<ProductDraft>): Observable<Product> {
    return this.http.patch<Product>(`${this.url}/${id}`, draft);
  }

  override remove(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
