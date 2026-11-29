import { signal } from '@angular/core';
import { FormControl } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { of } from 'rxjs';
import { CartStore } from '../../core/cart/cart.store';
import { CheckoutPage, notExpired } from './checkout.page';
import { OrderService } from './order.service';

describe('notExpired validator', () => {
  const check = (v: string) => notExpired(new FormControl(v, { nonNullable: true }));
  it('rejects past dates, accepts future dates, ignores bad format', () => {
    expect(check('01/20')).toEqual({ expired: true });
    expect(check('12/99')).toBeNull();
    expect(check('nope')).toBeNull();
  });
});

describe('CheckoutPage', () => {
  const placeOrder = vi.fn().mockReturnValue(of({ id: 42, status: 'paid', total: 50 }));
  const clear = vi.fn();
  const fakeCart = {
    isEmpty: () => false,
    subtotal: () => 50,
    lines: signal([{ productId: 1, name: 'Lamp', slug: 'lamp', price: 25, stock: 5, quantity: 2 }]),
    clear,
  };

  const setup = () =>
    render(CheckoutPage, {
      providers: [
        provideRouter([]),
        { provide: CartStore, useValue: fakeCart },
        { provide: OrderService, useValue: { placeOrder } },
      ],
    });

  it('shows an error for every invalid field after an empty submit, and does not call the API', async () => {
    await setup();
    await userEvent.click(screen.getByRole('button', { name: /place order/i }));
    expect(screen.getAllByRole('alert').length).toBeGreaterThanOrEqual(8);
    expect(placeOrder).not.toHaveBeenCalled();
  });

  it('submits a valid form and shows the confirmation', async () => {
    await setup();
    const type = (label: string, text: string) => userEvent.type(screen.getByLabelText(label), text);
    await type('Full name', 'Demo User');
    await type('Address line 1', '1 Main St');
    await type('City', 'Pune');
    await type('Postal code', '411001');
    await type('Country', 'India');
    await type('Card number', '4242424242424242');
    await type('Expiry', '12/99');
    await type('CVC', '123');
    await userEvent.click(screen.getByRole('button', { name: /place order/i }));

    expect(placeOrder).toHaveBeenCalledTimes(1);
    expect(placeOrder.mock.calls[0][1].payment.cardNumber).toBe('4242424242424242');
    expect(await screen.findByText(/order #42/i)).toBeVisible();
    expect(clear).toHaveBeenCalled();
  });
});
