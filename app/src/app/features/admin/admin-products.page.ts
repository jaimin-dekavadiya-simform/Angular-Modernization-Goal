import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { filter, switchMap } from 'rxjs';
import { API_BASE_URL } from '../../core/config/api-base-url.token';
import { ProductRepository } from '../../core/data/product.repository';
import { Category, Product, ProductDraft } from '../../shared/models/shop.models';
import { ConfirmDialog } from '../../shared/ui/confirm-dialog';
import { ProductFormDialog } from './product-form.dialog';
import { ProductTable } from './product-table';

/**
 * Smart container for the admin area. It owns the data and the side effects (repository calls,
 * dialogs, snackbars); ProductTable and the dialogs only render and report intent.
 *
 * Data comes through `ProductRepository`, never HttpClient directly: swap the provider and
 * this page runs against memory with zero code changes (see admin-products.page.spec.ts).
 */
@Component({
  selector: 'app-admin-products-page',
  imports: [ProductTable, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-4 flex items-center justify-between">
      <h1 class="text-2xl font-semibold">Products (admin)</h1>
      <button mat-flat-button (click)="openForm(null)">New product</button>
    </div>
    @if (products.hasValue()) {
      <app-product-table [products]="products.value().data" (edit)="openForm($event)" (remove)="confirmRemove($event)" />
    } @else if (products.error()) {
      <p role="alert">Could not load products. <button mat-button (click)="products.reload()">Retry</button></p>
    } @else {
      <p aria-busy="true">Loading…</p>
    }
  `,
})
export class AdminProductsPage {
  private readonly repository = inject(ProductRepository);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly baseUrl = inject(API_BASE_URL);

  /** Bump to reload the table after a write. */
  private readonly version = signal(0);

  protected readonly products = rxResource({
    params: () => this.version(),
    stream: () => this.repository.list({ limit: 50, sort: 'newest' }),
  });
  private readonly categories = httpResource<Category[]>(() => `${this.baseUrl}/categories`);

  protected openForm(product: Product | null): void {
    this.dialog
      .open<ProductFormDialog, unknown, ProductDraft>(ProductFormDialog, {
        width: '480px',
        data: { product, categories: this.categories.value() ?? [] },
      })
      .afterClosed()
      .pipe(
        filter((draft): draft is ProductDraft => !!draft),
        switchMap((draft) => (product ? this.repository.update(product.id, draft) : this.repository.create(draft))),
      )
      .subscribe({
        next: () => this.saved(product ? 'Product updated' : 'Product created'),
        error: () => this.snackBar.open('Save failed', 'Dismiss', { duration: 4000 }),
      });
  }

  protected confirmRemove(product: Product): void {
    this.dialog
      .open(ConfirmDialog, {
        data: { title: 'Delete product', message: `Delete "${product.name}"? This cannot be undone.`, confirmLabel: 'Delete' },
      })
      .afterClosed()
      .pipe(
        filter(Boolean),
        switchMap(() => this.repository.remove(product.id)),
      )
      .subscribe({
        next: () => this.saved('Product deleted'),
        error: () => this.snackBar.open('Delete failed', 'Dismiss', { duration: 4000 }),
      });
  }

  private saved(message: string): void {
    this.snackBar.open(message, undefined, { duration: 2500 });
    this.version.update((v) => v + 1);
  }
}

