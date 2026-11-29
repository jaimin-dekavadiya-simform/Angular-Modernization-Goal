import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable, scan } from 'rxjs';
import { io } from 'socket.io-client';
import { API_BASE_URL } from '../config/api-base-url.token';

interface StockEvent {
  productId: number;
  stock: number;
}

/**
 * M3: "when RxJS is still the right tool". A websocket is a stream that never completes and
 * needs teardown (disconnect on unsubscribe). Observable models that perfectly.
 * `toSignal` is the bridge: the rest of the app just reads `stock()` like any other signal.
 *
 * Enable the demo server side with STOCK_TICKER=true in shoplab-api/.env.
 */
@Injectable({ providedIn: 'root' })
export class StockLiveService {
  private readonly origin = new URL(inject(API_BASE_URL)).origin;
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly events$ = new Observable<StockEvent>((subscriber) => {
    if (!this.isBrowser) return; // nothing to connect on the server
    const socket = io(`${this.origin}/live`);
    socket.on('stock.updated', (e: StockEvent) => subscriber.next(e));
    return () => socket.disconnect(); // teardown runs when the signal's owner is destroyed
  }).pipe(scan((acc, e) => ({ ...acc, [e.productId]: e.stock }), {} as Record<number, number>));

  /** Latest known live stock per product id; empty until the first event arrives. */
  readonly stock = toSignal(this.events$, { initialValue: {} as Record<number, number> });
}
