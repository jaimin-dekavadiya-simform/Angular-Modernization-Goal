import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatTableHarness } from '@angular/material/table/testing';
import { makeProduct } from '../../core/data/in-memory-product.repository';
import { provideInMemoryProducts } from '../../core/data/product-providers';
import { AdminProductsPage } from './admin-products.page';

/**
 * The payoff of the ProductRepository abstraction: a smart component, with dialogs, tested
 * against memory. No HttpTestingController flushing, no mocks of HttpClient.
 */
describe('AdminProductsPage with the in-memory repository', () => {
  it('lists products and deletes one after confirmation', async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }, // jsdom has no animationend
        provideHttpClient(), // only the categories lookup uses HttpClient
        provideHttpClientTesting(),
        provideInMemoryProducts([makeProduct({ id: 1, name: 'Lamp' }), makeProduct({ id: 2, name: 'Desk' })]),
      ],
    });
    const fixture = TestBed.createComponent(AdminProductsPage);
    const loader = TestbedHarnessEnvironment.documentRootLoader(fixture);
    fixture.detectChanges();
    // A pending HTTP request keeps the app "unstable", so whenStable() would never resolve.
    TestBed.inject(HttpTestingController).expectOne('http://localhost:3000/api/categories').flush([]);
    await fixture.whenStable();

    expect((await (await loader.getHarness(MatTableHarness)).getRows()).length).toBe(2);

    const [firstDelete] = await loader.getAllHarnesses(MatButtonHarness.with({ text: 'Delete' }));
    await firstDelete.click();
    // the confirm dialog's own "Delete" button lives inside <mat-dialog-actions>
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Delete', ancestor: 'mat-dialog-actions' }))).click();
    await fixture.whenStable();

    expect((await (await loader.getHarness(MatTableHarness)).getRows()).length).toBe(1);
  });
});
