import { Injectable } from '@angular/core';
import { BehaviorSubject, map } from 'rxjs';
import { Product } from './models';

@Injectable({ providedIn: 'root' })
export class CartService {
  private items$ = new BehaviorSubject<Product[]>([]);
  readonly items = this.items$.asObservable();
  readonly count = this.items$.pipe(map((items) => items.length));

  add(p: Product): void {
    this.items$.next([...this.items$.value, p]);
  }

  clear(): void {
    this.items$.next([]);
  }
}
