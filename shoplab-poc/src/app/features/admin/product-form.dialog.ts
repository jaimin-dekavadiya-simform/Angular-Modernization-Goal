import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Category, Product, ProductDraft } from '../../shared/models/shop.models';

export interface ProductFormData {
  product: Product | null;
  categories: Category[];
}

/** Create/edit dialog. Closes with a ProductDraft, or with nothing when cancelled. */
@Component({
  selector: 'app-product-form-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data.product ? 'Edit product' : 'New product' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()">
      <mat-dialog-content class="grid gap-2">
        <mat-form-field>
          <mat-label>Name</mat-label>
          <input matInput formControlName="name" />
          @if (form.controls.name.hasError('required') || form.controls.name.hasError('minlength')) {
            <mat-error>Name needs at least 2 characters</mat-error>
          }
        </mat-form-field>
        <mat-form-field>
          <mat-label>Description</mat-label>
          <textarea matInput rows="3" formControlName="description"></textarea>
          @if (form.controls.description.invalid) {
            <mat-error>Description needs at least 2 characters</mat-error>
          }
        </mat-form-field>
        <mat-form-field>
          <mat-label>Price</mat-label>
          <input matInput type="number" step="0.01" formControlName="price" />
          @if (form.controls.price.invalid) {
            <mat-error>Price must be 0 or more</mat-error>
          }
        </mat-form-field>
        <mat-form-field>
          <mat-label>Stock</mat-label>
          <input matInput type="number" formControlName="stock" />
          @if (form.controls.stock.invalid) {
            <mat-error>Stock must be a whole number, 0 or more</mat-error>
          }
        </mat-form-field>
        <mat-form-field>
          <mat-label>Category</mat-label>
          <select matNativeControl formControlName="categoryId">
            @for (c of data.categories; track c.id) {
              <option [value]="c.id">{{ c.name }}</option>
            }
          </select>
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="form.invalid">Save</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class ProductFormDialog {
  protected readonly data = inject<ProductFormData>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<ProductFormDialog, ProductDraft>>(MatDialogRef);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly form = this.fb.group({
    name: [this.data.product?.name ?? '', [Validators.required, Validators.minLength(2)]],
    description: [this.data.product?.description ?? '', [Validators.required, Validators.minLength(2)]],
    price: [this.data.product?.price ?? 0, [Validators.required, Validators.min(0)]],
    stock: [this.data.product?.stock ?? 0, [Validators.required, Validators.min(0), Validators.pattern(/^\d+$/)]],
    categoryId: [this.data.product?.categoryId ?? this.data.categories[0]?.id ?? 0],
  });

  protected save(): void {
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.ref.close({ ...v, price: Number(v.price), stock: Number(v.stock), categoryId: Number(v.categoryId) });
  }
}
