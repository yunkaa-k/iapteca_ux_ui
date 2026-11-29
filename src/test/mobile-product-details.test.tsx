import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductDetails } from '@/components/ProductDetails';
import type { Medication } from '@/lib/types';
import { useCartStore } from '@/lib/store/cartStore';
import { useFavoritesStore } from '@/lib/store/favoritesStore';

vi.mock('@/lib/useHydrated', () => ({ useHydrated: () => true }));
const med: Medication = { _id: 'reference', name: 'Перший препарат', description: '200 мг', activeIngredient: 'Тестова речовина', dosage: '200 мг', dosageForm: 'tablets', packSize: 20, price: 100, stock: 5, manufacturer: 'Виробник', country: 'Україна', atcCode: 'TEST', ageGroup: 'Від 12 років', category: 'Test', image: '/images/home/product-nurofen-200.png' };
const alternatives = [{ ...med, _id: 'alternative-one', name: 'Другий препарат', price: 80 }, { ...med, _id: 'alternative-two', name: 'Третій препарат', dosage: '400 мг', price: 140 }];
beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal('scrollTo', vi.fn());
  useCartStore.setState({ items: [] }); useFavoritesStore.setState({ items: [] });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('mobile product details', () => {
  it('compares only the chosen alternative with the reference first, then returns focus to that alternative', async () => {
    render(<ProductDetails medication={med} alternatives={alternatives} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Порівняти' })[1]);
    expect(screen.getByRole('heading', { name: 'Порівняння препаратів' })).toHaveFocus();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const cards = screen.getAllByRole('article');
    expect(within(cards[0]).getByRole('link')).toHaveTextContent(med.name);
    expect(within(cards[1]).getByRole('link')).toHaveTextContent('Третій препарат');
    expect(screen.queryByText('Другий препарат')).not.toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: /препарат/ })).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Назад до препарату' }));
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Порівняти' })[1]).toHaveFocus());
    expect(useCartStore.getState().items).toEqual([]);
  });
  it('preserves detailed characteristics behind a disclosure and still adds the chosen quantity', () => {
    render(<ProductDetails medication={med} alternatives={[]} />);
    const extra = screen.getByText('Додаткові характеристики').closest('details')!;
    expect(extra.open).toBe(false);
    fireEvent.click(screen.getByText('Додаткові характеристики'));
    expect(extra.open).toBe(true);
    expect(within(extra).getByText('Від 12 років')).toBeInTheDocument();
    expect(within(extra).getByText('TEST')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Збільшити кількість' }));
    fireEvent.click(screen.getByRole('button', { name: 'Додати до кошика' }));
    expect(useCartStore.getState().items[0].quantity).toBe(2);
  });
});
