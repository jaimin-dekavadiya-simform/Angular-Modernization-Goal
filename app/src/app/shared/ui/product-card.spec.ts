import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { makeProduct } from '../../core/data/in-memory-product.repository';
import { ProductCard } from './product-card';

// Testing Library style: find things the way a USER would (role, text), not by CSS class.
describe('ProductCard', () => {
  const setup = async (overrides = {}, liveStock?: number) => {
    const addToCart = vi.fn();
    const result = await render(ProductCard, {
      inputs: { product: makeProduct({ name: 'Desk Lamp', price: 25, ...overrides }), liveStock },
      on: { addToCart },
      providers: [provideRouter([])],
    });
    return { ...result, addToCart };
  };

  it('shows name and formatted price, and emits the product when "Add to cart" is clicked', async () => {
    const { addToCart } = await setup();
    expect(screen.getByText('Desk Lamp')).toBeVisible();
    expect(screen.getByText('$25.00')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: /add to cart/i }));
    expect(addToCart).toHaveBeenCalledWith(expect.objectContaining({ name: 'Desk Lamp' }));
  });

  it('disables the button and says so when out of stock', async () => {
    await setup({ stock: 0 });
    expect(screen.getByText('Out of stock')).toBeVisible();
    expect(screen.getByRole('button', { name: /add to cart/i })).toBeDisabled();
  });

  it('prefers live stock from the websocket over the product value', async () => {
    await setup({ stock: 50 }, 2);
    expect(screen.getByText('Only 2 left')).toBeVisible();
  });
});
