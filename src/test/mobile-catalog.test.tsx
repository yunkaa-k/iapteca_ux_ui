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
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ total: 1 }) }));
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

  it('applies the draft once while keeping search and sort', async () => {
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Фільтри' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Лише в наявності' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Показати 1 товар' }));
    expect(navigation.push).toHaveBeenCalledTimes(1);
    const params = new URL(navigation.push.mock.calls[0][0], 'http://localhost').searchParams;
    expect(params.get('inStock')).toBe('true');
    expect(params.get('search')).toBe('ліки');
    expect(params.get('sort')).toBe('price_desc');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('chooses a category in a nested sheet without applying other drafts', async () => {
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Фільтри' }));
    fireEvent.click(screen.getByRole('button', { name: 'Категорія' }));
    const sheet = screen.getByRole('dialog', { name: 'Категорія' });
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Біль і запалення' }));
    expect(screen.queryByRole('dialog', { name: 'Категорія' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Фільтри' })).toBeInTheDocument();
    expect(navigation.push).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Показати 1 товар' }));
    expect(new URL(navigation.push.mock.calls[0][0], 'http://localhost').searchParams.get('category')).toBe('Біль і запалення');
  });

  it('resets the draft without navigating until Apply', async () => {
    view('search=ліки&inStock=true&form=tablets');
    fireEvent.click(screen.getByRole('button', { name: 'Фільтри · 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Скинути' }));
    expect(navigation.push).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox', { name: 'Лише в наявності' })).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(await screen.findByRole('button', { name: 'Показати 1 товар' }));
    const params = new URL(navigation.push.mock.calls[0][0], 'http://localhost').searchParams;
    expect(params.get('search')).toBe('ліки');
    expect(params.has('inStock')).toBe(false);
    expect(params.has('form')).toBe(false);
  });

  it('sorts from the bottom sheet and preserves other filters', () => {
    view('form=tablets');
    fireEvent.click(screen.getByRole('button', { name: 'За популярністю' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Спочатку дорожчі' }));
    const params = new URL(navigation.push.mock.calls[0][0], 'http://localhost').searchParams;
    expect(params.get('sort')).toBe('price_desc');
    expect(params.get('form')).toBe('tablets');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it('selects popularity from a price-sorted filtered search and resets pagination', () => {
    view('search=ібупрофен&form=tablets&sort=price_desc&page=2');
    fireEvent.click(screen.getByRole('button', { name: 'Спочатку дорожчі' }));
    fireEvent.click(screen.getByRole('radio', { name: 'За популярністю' }));
    const params = new URL(navigation.push.mock.calls[0][0], 'http://localhost').searchParams;
    expect(params.get('sort')).toBe('popular');
    expect(params.get('search')).toBe('ібупрофен');
    expect(params.get('form')).toBe('tablets');
    expect(params.has('page')).toBe(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('uses mobile search headings, breadcrumbs and the applied filter count', () => {
    view('search=ібупрофен&prescription=not-required');
    expect(screen.getByRole('heading', { level: 1, name: 'Результати пошуку' })).toBeInTheDocument();
    expect(screen.getByText('Пошук')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('status')).toHaveTextContent('За запитом «ібупрофен» знайдено 2 товари');
    expect(screen.getByRole('button', { name: 'Фільтри · 1' })).toBeInTheDocument();
  });

  it('does not show a stale count when an older draft response arrives late', async () => {
    let finishOld!: (response: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
      .mockResolvedValueOnce({ ok: true, json: async () => ({ total: 0 }) } as Response);
    view('');
    fireEvent.click(screen.getByRole('button', { name: 'Фільтри' }));
    expect(screen.getByRole('button', { name: 'Показати 2 товари' })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'Таблетки' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Лише в наявності' }));
    expect(screen.getByRole('button', { name: 'Підраховуємо…' })).toBeDisabled();
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Таблетки' }));
    expect(await screen.findByRole('button', { name: 'Показати 0 товарів' })).toBeEnabled();
    await act(async () => finishOld({ ok: true, json: async () => ({ total: 10 }) } as Response));
    expect(screen.getByRole('button', { name: 'Показати 0 товарів' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Показати 10 товарів' })).not.toBeInTheDocument();
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it('allows applying the draft if the preview service is unavailable', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('offline'));
    view('');
    fireEvent.click(screen.getByRole('button', { name: 'Фільтри' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Таблетки' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Не вдалося підрахувати товари.');
    fireEvent.click(screen.getByRole('button', { name: 'Показати товари' }));
    expect(new URL(navigation.push.mock.calls[0][0], 'http://localhost').searchParams.get('form')).toBe('tablets');
  });
});
