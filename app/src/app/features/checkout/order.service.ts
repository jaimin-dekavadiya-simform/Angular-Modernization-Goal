import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { concat, switchMap, toArray } from 'rxjs';
import { CartLine } from '../../core/cart/cart.logic';
import { API_BASE_URL } from '../../core/config/api-base-url.token';
import { Order } from '../../shared/models/shop.models';

export interface CheckoutPayload {
  shippingAddress: {
    fullName: string;
    line1: string;
    line2?: string;
    city: string;
    postalCode: string;
    country: string;
  };
  payment: { cardNumber: string; expiry: string; cvc: string };
}

/**
 * The API keeps its own server-side cart and creates orders from it, while our cart lives in
 * the browser. So placing an order is a small sequence:
 *   clear server cart -> add each line (in order) -> POST /orders
 * `switchMap` waits for the previous step; `concat` keeps the adds sequential. The bearer
 * token is added by the auth interceptor, not here.
 */
@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  placeOrder(lines: CartLine[], payload: CheckoutPayload) {
    return this.http.delete<void>(`${this.baseUrl}/cart`).pipe(
      switchMap(() =>
        concat(
          ...lines.map((l) =>
            this.http.post(`${this.baseUrl}/cart/items`, { productId: l.productId, quantity: l.quantity }),
          ),
        ).pipe(toArray()),
      ),
      switchMap(() => this.http.post<Order>(`${this.baseUrl}/orders`, payload)),
    );
  }
}
