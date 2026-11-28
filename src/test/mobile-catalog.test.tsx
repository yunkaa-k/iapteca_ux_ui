import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SearchAndFilters } from '@/components/SearchAndFilters';
import type { CatalogFacets } from '@/lib/catalog';

const navigation = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: navigation.push }), useSearchParams: () => new URLSearchParams() }));
const facets: CatalogFacets = { forms: { tablets: 2 }, dosage: [], packSize: [], activeIngredient: [], country: [], atcCode: [], brand: [], manufacturer: [], ageGroup: [], packageType: [], maxPrice: 10000 };
const view = (queryString = 'search=ліки&sort=price_desc') => render(<SearchAndFilters queryString={queryString} facets={facets} categories={[{ _id: 'pain', name: 'Біль і запалення' }]} total={2}><p>Results</p></SearchAndFilters>);

beforeEach(() => {
  navigation.push.mockClear();
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('mobile catalog panels', () => {
  it('discards unapplied filter changes and returns focus to the opener', async () => {
    view();
    const opener = screen.getByRole('button', { name: 'Фільтри' });
    act(() => opener.focus());
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Лише в наявності' }));
    expect(navigation.push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Закрити: Фільтри' }));
    await waitFor(() => expect(opener).toHaveFocus());
    fireEvent.click(opener);
    expect(screen.getByRole('checkbox', { name: 'Лише в наявності' })).toHaveAttribute('aria-checked', 'false');
  });

  it('applies the draft once while keeping search and sort', () => {
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Фільтри' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Лише в наявності' }));
    fireEvent.click(screen.getByRole('button', { name: 'Показати товари' }));
    expect(navigation.push).toHaveBeenCalledTimes(1);
    const params = new URL(navigation.push.mock.calls[0][0], 'http://localhost').searchParams;
    expect(params.get('inStock')).toBe('true');
    expect(params.get('search')).toBe('ліки');
    expect(params.get('sort')).toBe('price_desc');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('chooses a category in a nested sheet without applying other drafts', () => {
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Фільтри' }));
    fireEvent.click(screen.getByRole('button', { name: 'Категорія' }));
    const sheet = screen.getByRole('dialog', { name: 'Категорія' });
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Біль і запалення' }));
    expect(screen.queryByRole('dialog', { name: 'Категорія' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Фільтри' })).toBeInTheDocument();
    expect(navigation.push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Показати товари' }));
    expect(new URL(navigation.push.mock.calls[0][0], 'http://localhost').searchParams.get('category')).toBe('Біль і запалення');
  });

  it('resets the draft without navigating until Apply', () => {
    view('search=ліки&inStock=true&form=tablets');
    fireEvent.click(screen.getByRole('button', { name: 'Фільтри' }));
    fireEvent.click(screen.getByRole('button', { name: 'Скинути' }));
    expect(navigation.push).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox', { name: 'Лише в наявності' })).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Показати товари' }));
    const params = new URL(navigation.push.mock.calls[0][0], 'http://localhost').searchParams;
    expect(params.get('search')).toBe('ліки');
    expect(params.has('inStock')).toBe(false);
    expect(params.has('form')).toBe(false);
  });

  it('sorts from the bottom sheet and preserves other filters', () => {
    view('form=tablets');
    fireEvent.click(screen.getByRole('button', { name: 'Спочатку дешевші' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Спочатку дорожчі' }));
    const params = new URL(navigation.push.mock.calls[0][0], 'http://localhost').searchParams;
    expect(params.get('sort')).toBe('price_desc');
    expect(params.get('form')).toBe('tablets');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
