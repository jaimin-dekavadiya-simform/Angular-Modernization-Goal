import { Page, expect, test } from '@playwright/test';

// Demo accounts created by `npm run seed` in shoplab-api (documented in its README).
const CUSTOMER = { email: 'user@shoplab.dev', password: 'User123!' };
const ADMIN = { email: 'admin@shoplab.dev', password: 'Admin123!' };

async function signIn(page: Page, account: { email: string; password: string }) {
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

// No manual cleanup needed: Playwright gives every test a fresh browser context, so
// localStorage (session, cart) always starts empty. (An addInitScript that clears it would
// run on EVERY navigation and wipe the session mid-test.)

test.describe('catalog', () => {
  test('browse, search, and add to cart updates the header badge', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('app-product-card')).toHaveCount(12);

    await page.getByRole('searchbox', { name: 'Search products' }).fill('watch');
    await expect(page.getByText('Analog Watch')).toBeVisible(); // waits out the 300ms debounce + request
    await expect(page.locator('app-product-card')).not.toHaveCount(12); // list narrowed (seed has >1 "watch")

    await page.getByRole('button', { name: 'Add to cart' }).first().click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');

    await page.reload(); // cart is persisted by the store's effect
    await expect(page.getByTestId('cart-count')).toHaveText('1');
  });

  test('product detail loads through the resolver, unknown ids go to not-found', async ({ page }) => {
    await page.goto('/products/3');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/products/99999');
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  });

  test('reviews are deferred: they appear after scrolling, with a loading state', async ({ page }) => {
    await page.goto('/products/3');
    await expect(page.getByText('Reviews load when you scroll here.').or(page.getByText('Loading reviews…'))).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Reviews' })).toBeVisible({ timeout: 10_000 });
  });
});

test.describe('guards', () => {
  test('anonymous checkout redirects to login and returns after signing in', async ({ page }) => {
    await page.goto('/checkout');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fcheckout/);
    await signIn(page, CUSTOMER);
    await expect(page).toHaveURL(/\/checkout$/);
  });

  test('a customer cannot open /admin', async ({ page }) => {
    await page.goto('/login');
    await signIn(page, CUSTOMER);
    await expect(page.getByText('Demo User')).toBeVisible(); // login finished (a goto now would abort it)
    await page.goto('/admin');
    await expect(page).toHaveURL('/');
  });
});

test('customer completes a purchase', async ({ page }) => {
  await page.goto('/login');
  await signIn(page, CUSTOMER);
  await expect(page.getByText('Demo User')).toBeVisible();

  await page.goto('/');
  await page.getByRole('button', { name: 'Add to cart' }).first().click();
  await page.getByRole('link', { name: /^Cart/ }).click();
  await page.getByRole('link', { name: 'Checkout' }).click();

  await page.getByLabel('Full name').fill('Demo User');
  await page.getByLabel('Address line 1').fill('1 Main St');
  await page.getByLabel('City').fill('Pune');
  await page.getByLabel('Postal code').fill('411001');
  await page.getByLabel('Country').fill('India');
  await page.getByLabel('Card number').fill('4242424242424242');
  await page.getByLabel('Expiry').fill('12/99');
  await page.getByLabel('CVC').fill('123');
  await page.getByRole('button', { name: 'Place order' }).click();

  await expect(page.getByRole('heading', { name: 'Thank you!' })).toBeVisible();
  await expect(page.getByTestId('cart-count')).toHaveText('0');
});

test('admin creates and deletes a product', async ({ page }) => {
  await page.goto('/login');
  await signIn(page, ADMIN);
  await page.getByRole('link', { name: 'Admin' }).click();
  await expect(page.getByRole('heading', { name: 'Products (admin)' })).toBeVisible();

  const name = `E2E Gadget ${Date.now()}`;
  await page.getByRole('button', { name: 'New product' }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Description').fill('Created by Playwright');
  await page.getByLabel('Price').fill('9.99');
  await page.getByLabel('Stock').fill('3');
  await page.getByRole('button', { name: 'Save' }).click();

  const row = page.getByRole('row', { name: new RegExp(name) });
  await expect(row).toBeVisible();

  await row.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(row).toHaveCount(0);
});
