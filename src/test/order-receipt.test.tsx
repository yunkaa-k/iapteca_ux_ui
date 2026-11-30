import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrderResult } from '@/components/OrderResult';
import { useCheckoutStore, type OrderReceipt } from '@/lib/store/checkoutStore';
import { useAuthStore } from '@/lib/store/authStore';
vi.mock('@/lib/useHydrated', () => ({ useHydrated: () => true }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
const receipt: OrderReceipt = { id: 'a'.repeat(24), ownerId: 'owner', status: 'PENDING', createdAt: '2026-11-30', total: 145,
  items: [{ _id: 'med', name: 'Нурофен 200 мг №24', description: '200 мг · 24 табл.', manufacturer: '', category: '', stock: 20, price: 145, quantity: 1 }],
  checkout: { contact: { name: 'Тестовий покупець', phone: '+380670000000' }, delivery: { method: 'pickup', fee: 0 }, payment: 'online', paymentMode: 'demo', demoPaymentStatus: 'paid' } };
const response = (data: unknown, ok = true) => ({ ok, json: async () => data });
beforeEach(() => {
  vi.clearAllMocks(); useCheckoutStore.setState({ receipts: {}, drafts: {}, attempts: {} });
  useAuthStore.setState({ user: { _id: 'owner', role: 'CUSTOMER', isBanned: false }, isLoading: false });
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe('receipt hydration from the server', () => {
  it('opens a saved order with no browser storage and refreshes a cancelled status on focus', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(response(receipt)).mockResolvedValueOnce(response({ ...receipt, status: 'CANCELLED', checkout: { ...receipt.checkout, demoRefundStatus: 'pending' } }));
    vi.stubGlobal('fetch', fetchMock);
    render(<OrderResult orderId={receipt.id} />);
    expect(await screen.findByRole('heading', { name: 'Замовлення оформлено та оплачено!' })).toBeInTheDocument();
    act(() => window.dispatchEvent(new Event('focus')));
    expect(await screen.findByRole('heading', { name: 'Замовлення скасовано' })).toBeInTheDocument();
    expect(screen.getByText('До повернення')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Було обрано отримання' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Повторити оплату' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/orders/' + receipt.id, expect.objectContaining({ cache: 'no-store' }));
  });
  it('does not present a cached success after access is denied on the server', async () => {
    useCheckoutStore.setState({ receipts: { [receipt.id]: receipt } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response({ error: 'Замовлення недоступне.' }, false)));
    render(<OrderResult orderId={receipt.id} />);
    expect(screen.queryByText('Замовлення оформлено та оплачено!')).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Підтвердження недоступне' })).toBeInTheDocument();
  });
  it('handles network failures without fabricating a result', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    render(<OrderResult orderId={receipt.id} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Не вдалося завантажити');
  });
  it('opens the full saved checkout after a server-loaded mobile payment failure', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ ...receipt, checkout: { ...receipt.checkout, demoPaymentStatus: 'failed' } }));
    vi.stubGlobal('fetch', fetchMock);
    render(<OrderResult orderId={receipt.id} />);
    expect(await screen.findByRole('heading', { name: 'Не вдалося підтвердити оплату' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'До оформлення' })).toHaveAttribute('href', '/checkout?order=' + receipt.id);
    fireEvent.click(screen.getByRole('button', { name: 'Повторити оплату' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });
});
