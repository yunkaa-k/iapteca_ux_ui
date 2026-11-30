import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CheckoutPage from '@/app/checkout/page';
import { CheckoutContent } from '@/components/CheckoutContent';
import { OrderResult } from '@/components/OrderResult';
import { useCartStore, type CartItem } from '@/lib/store/cartStore';
import { useAuthStore } from '@/lib/store/authStore';
import { usePrescriptionStore } from '@/lib/store/prescriptionStore';
import { useCheckoutStore } from '@/lib/store/checkoutStore';
import { emptyCheckout, type CheckoutDetails } from '@/lib/checkout';

const navigation = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => navigation }));
vi.mock('@/lib/useHydrated', () => ({ useHydrated: () => true }));
vi.mock('@/lib/useOrderReceipt', () => ({ useOrderReceipt: (id: string) => ({ receipt: useCheckoutStore(state => state.receipts[id]), loading: false }) }));
const item: CartItem = { _id: 'product', name: 'Тестовий товар', description: '20 табл.', category: 'Test', manufacturer: 'Test', image: '/images/home/product-nurofen-200.png', price: 25, stock: 10, quantity: 2, requiresPrescription: false };
const checkout: CheckoutDetails = { contact: { name: 'Тестовий покупець', phone: '+380670000000' }, delivery: { method: 'pickup', pharmacyId: 'center', pharmacyName: 'iApteca · Центр', fee: 0 }, payment: 'online', paymentMode: 'demo', demoPaymentStatus: 'failed' };
const id = 'a'.repeat(24);
function receipt() {
  useCheckoutStore.setState({ receipts: { [id]: { id, status: 'PENDING', createdAt: '2026-11-22', items: [item], total: 50, checkout, guestPaymentToken: 'guest-token' } } });
}
function card() {
  fireEvent.change(screen.getByLabelText('Номер картки *'), { target: { value: '4242424242424242' } });
  fireEvent.change(screen.getByLabelText('Термін дії *'), { target: { value: '1235' } });
  fireEvent.change(screen.getByLabelText('CVV / CVC *'), { target: { value: '123' } });
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal('fetch', vi.fn());
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  useCartStore.setState({ items: [item] });
  useAuthStore.setState({ user: null, isLoading: false });
  usePrescriptionStore.getState().clear();
  useCheckoutStore.setState({ drafts: {}, receipts: {}, attempts: {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('mobile checkout and payment screens', () => {
  it('shows product rows, the OTC notice and allows changing a selected pharmacy', () => {
    render(<CheckoutContent />);
    const summary = screen.getByRole('complementary', { name: 'Ваше замовлення' });
    expect(within(summary).getByRole('list')).toHaveTextContent('2 упаковки · 50 грн');
    expect(screen.getByText('Поточні товари не потребують рецепта')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Обрати аптеку на мапі' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Обрати iApteca · Центр' }));
    fireEvent.click(screen.getByRole('button', { name: 'Змінити аптеку' }));
    const picker = screen.getByRole('dialog', { name: 'Аптека для самовивозу' });
    fireEvent.click(within(picker).getByRole('button', { name: 'Обрати iApteca · Культури' }));
    fireEvent.click(within(picker).getByRole('button', { name: 'Обрати цю аптеку' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('iApteca · Культури')).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('shows processing while creating an online order and saves the returned failure without resubmitting', async () => {
    let finish!: (value: Response) => void;
    vi.mocked(fetch).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const key = 'cart:' + JSON.stringify([[item._id, item.quantity, item.price]]);
    useCheckoutStore.setState({ drafts: { [key]: { ...emptyCheckout, name: 'Тестовий покупець', phone: '+380670000000', receiving: 'pickup', pharmacyId: 'center', payment: 'online' } } });
    render(<CheckoutContent />); card();
    fireEvent.click(screen.getByRole('button', { name: 'Підтвердити замовлення' }));
    expect(screen.getByRole('heading', { name: 'Обробляємо оплату' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Сума оплати50 грн');
    expect(screen.queryByLabelText('Номер картки *')).not.toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);
    await act(async () => finish({ ok: true, json: async () => ({ _id: id, total: 50, checkout, guestPaymentToken: 'guest-token' }) } as Response));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/order/result?order=' + id));
    expect(useCheckoutStore.getState().receipts[id].checkout.demoPaymentStatus).toBe('failed');
    expect(useCartStore.getState().items).toHaveLength(0);
  });

  it('renders the compact failed payment and only retries payment for that saved order', async () => {
    receipt();
    let finish!: (value: Response) => void;
    vi.mocked(fetch).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const result = render(<OrderResult orderId={id} />);
    expect(screen.getByRole('heading', { name: 'Не вдалося підтвердити оплату' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'До оформлення' })).toHaveAttribute('href', '/checkout?order=' + id);
    fireEvent.click(screen.getByRole('button', { name: 'Повторити оплату' }));
    expect(navigation.push).toHaveBeenCalledWith('/checkout?order=' + id);
    expect(fetch).not.toHaveBeenCalled();
    result.unmount();
    render(await CheckoutPage({ searchParams: Promise.resolve({ order: id }) }));
    card(); fireEvent.click(screen.getByRole('button', { name: 'Підтвердити замовлення' }));
    expect(screen.getByRole('heading', { name: 'Обробляємо оплату' })).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledExactlyOnceWith(`/api/orders/${id}/checkout`, expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse(vi.mocked(fetch).mock.calls[0][1]!.body as string).checkout.demoPaymentOutcome).toBe('success');
    await act(async () => finish({ ok: true, json: async () => ({ ...useCheckoutStore.getState().receipts[id], checkout: { ...checkout, demoPaymentStatus: 'paid' } }) } as Response));
    await waitFor(() => expect(navigation.push).toHaveBeenLastCalledWith('/order/result?order=' + id));
    expect(useCheckoutStore.getState().receipts[id].total).toBe(50);
    expect(useCheckoutStore.getState().receipts[id].items).toHaveLength(1);
  });

  it('returns to the complete editable form even when the cart is empty', async () => {
    receipt(); useCartStore.setState({ items: [] });
    render(await CheckoutPage({ searchParams: Promise.resolve({ order: id }) }));
    expect(screen.getByRole('heading', { name: 'Оформлення замовлення' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Спосіб отримання' })).toBeInTheDocument();
    expect(screen.getByLabelText('Ім’я та прізвище *')).toHaveValue('Тестовий покупець');
    fireEvent.change(screen.getByLabelText('Ім’я та прізвище *'), { target: { value: 'Інший покупець' } });
    expect(screen.getByLabelText('Номер телефону *')).toHaveValue('+380670000000');
    expect(screen.queryByRole('heading', { name: 'Кошик порожній' })).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });
});
