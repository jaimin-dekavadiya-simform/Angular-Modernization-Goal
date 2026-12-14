import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { ConfirmDialog } from './confirm-dialog';

@Component({ template: '' })
class Host {
  dialog = inject(MatDialog);
  result: boolean | undefined;
  open() {
    this.dialog
      .open(ConfirmDialog, { data: { title: 'Delete', message: 'Sure?', confirmLabel: 'Yes, delete' } })
      .afterClosed()
      .subscribe((r) => (this.result = r));
  }
}

/**
 * Component HARNESSES: Material ships test helpers that hide DOM details. We ask for
 * "the dialog" and "the button with this text", not for `.mdc-button__label` selectors, so the
 * test survives Material's internal markup changing between versions.
 */
describe('ConfirmDialog (via component harnesses)', () => {
  let loader: HarnessLoader;
  let host: Host;

  beforeEach(() => {
    // jsdom has no CSS animations, so a closing dialog would wait forever for `animationend`.
    TestBed.configureTestingModule({
      providers: [{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }],
    });
    const fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    loader = TestbedHarnessEnvironment.documentRootLoader(fixture);
  });

  it('closes with true when confirmed', async () => {
    host.open();
    const dialog = await loader.getHarness(MatDialogHarness);
    expect(await dialog.getText()).toContain('Sure?');
    const confirm = await loader.getHarness(MatButtonHarness.with({ text: 'Yes, delete' }));
    await confirm.click();
    expect(host.result).toBe(true);
  });

  it('closes without confirming when cancelled', async () => {
    host.open();
    const cancel = await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }));
    await cancel.click();
    expect(host.result).toBeFalsy(); // plain [mat-dialog-close] resolves to ''
  });
});
