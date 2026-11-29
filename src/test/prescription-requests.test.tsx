import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountOrders } from '@/components/AccountOrders';
import { useCheckoutStore } from '@/lib/store/checkoutStore';
import { CheckoutContent } from '@/components/CheckoutContent';
import { PrescriptionVerification } from '@/components/PrescriptionVerification';
import { useCartStore, type CartItem } from '@/lib/store/cartStore';
import { useAuthStore } from '@/lib/store/authStore';
import { usePrescriptionStore, REVIEW_DELAY } from '@/lib/store/prescriptionStore';
import { requestStatus, usePrescriptionRequestStore } from '@/lib/store/prescriptionRequestStore';

const navigation = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => navigation }));
vi.mock('@/lib/useHydrated', () => ({ useHydrated: () => true }));
const user = { _id: 'owner-one', email: 'demo@example.test', role: 'CUSTOMER' as const, isBanned: false };
const rx: CartItem = { _id: 'medicine-a', name: 'Препарат А', description: 'Демонстраційний товар', category: 'Test', manufacturer: 'Test', stock: 5, quantity: 1, requiresPrescription: true, price: 120 };
const other: CartItem = { ...rx, _id: 'medicine-b', name: 'Препарат Б', requiresPrescription: false, price: 40 };
function createRequest(name = 'clear.jpg') {
  const draft = usePrescriptionStore.getState();
  draft.attach(rx, name); draft.submit([rx, other]);
  return usePrescriptionRequestStore.getState().create(user._id, [rx, other], usePrescriptionStore.getState().entries)!;
}
beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ user, isLoading: false });
  useCartStore.setState({ items: [rx, other] });
  usePrescriptionStore.getState().clear();
  usePrescriptionRequestStore.setState({ requests: [] });
  useCheckoutStore.setState({ drafts: {}, attempts: {}, receipts: {} });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('account prescription requests', () => {
  it('shows the catalog recovery action only for a truly empty history', () => {
    const view = render(<AccountOrders ownerId={user._id} orders={[]} />);
    expect(screen.getByRole('heading', { name: 'У вас ще немає замовлень' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Перейти до каталогу' })).toHaveAttribute('href', '/catalog');
    expect(screen.queryByRole('heading', { name: 'Оформлені замовлення · 0' })).not.toBeInTheDocument();
    act(() => { createRequest(); });
    expect(screen.queryByRole('heading', { name: 'У вас ще немає замовлень' })).not.toBeInTheDocument();
    view.unmount();
  });
  it('uses plural labels for two prescriptions in the list and approved request details', () => {
    vi.useFakeTimers();
    const second = { ...rx, _id: 'second-rx', name: 'Другий рецептурний препарат' };
    const items = [rx, second, other];
    const draft = usePrescriptionStore.getState();
    draft.attach(rx, 'first.jpg'); draft.attach(second, 'second.jpg'); draft.submit(items);
    const id = usePrescriptionRequestStore.getState().create(user._id, items, usePrescriptionStore.getState().entries)!;
    const view = render(<AccountOrders ownerId={user._id} orders={[]} />);
    expect(screen.getByText('Очікує перевірки рецептів')).toBeInTheDocument();
    expect(screen.getByText('Рецепти надіслано на перевірку.')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(REVIEW_DELAY));
    view.rerender(<AccountOrders ownerId={user._id} orders={[]} requestId={id} />);
    expect(screen.getByRole('heading', { name: 'Рецепти' })).toBeInTheDocument();
    expect(screen.getByText('Підтвердження стосується рецептурних препаратів у цій заявці.')).toBeInTheDocument();
    expect(screen.getByText('first.jpg')).toBeInTheDocument();
    expect(screen.getByText('second.jpg')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Продовжити оформлення' })).toHaveAttribute('href', `/checkout?request=${id}`);
  });
  it('saves one independent snapshot and avoids duplicate submissions', () => {
    const id = createRequest();
    expect(createRequest()).toBe(id);
    useCartStore.setState({ items: [{ ...other, quantity: 4 }] });
    usePrescriptionStore.getState().clear();
    const request = usePrescriptionRequestStore.getState().requests[0];
    expect(request.items.map(item => item.quantity)).toEqual([1, 1]);
    expect(request.entries[rx._id].fileName).toBe('clear.jpg');
    expect(usePrescriptionRequestStore.getState().requests).toHaveLength(1);
  });
  it('asks a guest to sign in and resumes the draft on return', () => {
    useAuthStore.setState({ user: null });
    usePrescriptionStore.getState().attach(rx, 'photo.jpg');
    const verification = render(<PrescriptionVerification />);
    fireEvent.click(screen.getByRole('button', { name: 'Надіслати на перевірку' }));
    expect(navigation.push).toHaveBeenCalledWith('/login?returnTo=%2Fcart%2Fprescription');
    expect(usePrescriptionStore.getState().entries[rx._id].fileName).toBe('photo.jpg');
    expect(usePrescriptionRequestStore.getState().requests).toHaveLength(0);
    verification.unmount();
    useAuthStore.setState({ user });
    render(<PrescriptionVerification />);
    expect(screen.getByText('photo.jpg')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Надіслати на перевірку' }));
    expect(usePrescriptionRequestStore.getState().requests[0]).toMatchObject({
      ownerId: user._id,
      entries: { [rx._id]: { fileName: 'photo.jpg', status: 'reviewing' } },
    });
  });
  it('updates status in My orders after leaving the upload screen', () => {
    vi.useFakeTimers();
    const id = createRequest();
    render(<AccountOrders ownerId={user._id} orders={[]} />);
    expect(screen.getByText('Очікує перевірки рецепта')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(REVIEW_DELAY));
    expect(screen.getByText('Рецепт підтверджено')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Заявка №/ })).toHaveAttribute('href', `/profile?tab=orders&request=${id}`);
  });
  it('hides other owners requests and rejects cross-account changes', () => {
    const id = createRequest();
    render(<AccountOrders ownerId="different-owner" orders={[]} requestId={id} />);
    expect(screen.getByText('Заявка недоступна')).toBeInTheDocument();
    expect(screen.queryByText('clear.jpg')).not.toBeInTheDocument();
    expect(usePrescriptionRequestStore.getState().cancel(id, 'different-owner')).toBe(false);
    usePrescriptionRequestStore.getState().replaceFile(id, 'different-owner', rx._id, 'wrong.jpg');
    expect(usePrescriptionRequestStore.getState().requests[0].entries[rx._id].fileName).toBe('clear.jpg');
  });
  it('restores a serialized request and replaces only the rejected file', () => {
    vi.useFakeTimers();
    const second = { ...rx, _id: 'rx-two' };
    const draft = usePrescriptionStore.getState();
    draft.attach(rx, 'blur.jpg'); draft.attach(second, 'clear.jpg'); draft.submit([rx, second]);
    const store = usePrescriptionRequestStore.getState();
    const id = store.create(user._id, [rx, second], usePrescriptionStore.getState().entries)!;
    usePrescriptionRequestStore.setState({ requests: JSON.parse(JSON.stringify(usePrescriptionRequestStore.getState().requests)) });
    vi.advanceTimersByTime(REVIEW_DELAY); store.settle();
    expect(requestStatus(usePrescriptionRequestStore.getState().requests[0])).toBe('needs-new-photo');
    store.replaceFile(id, user._id, rx._id, 'replacement.jpg'); store.submit(id, user._id);
    expect(usePrescriptionRequestStore.getState().requests[0].entries[second._id].status).toBe('approved');
    vi.advanceTimersByTime(REVIEW_DELAY); store.settle();
    expect(requestStatus(usePrescriptionRequestStore.getState().requests[0])).toBe('approved');
  });
  it('asks for cancellation confirmation; repeated cancellation never alters cart or stock', () => {
    const id = createRequest();
    render(<AccountOrders ownerId={user._id} orders={[]} requestId={id} />);
    fireEvent.click(screen.getByRole('button', { name: 'Скасувати заявку' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Скасувати заявку?');
    fireEvent.click(screen.getByRole('button', { name: 'Залишити заявку' }));
    expect(usePrescriptionRequestStore.getState().requests[0].state).toBe('active');
    fireEvent.click(screen.getByRole('button', { name: 'Скасувати заявку' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Скасувати заявку' }).at(-1)!);
    expect(usePrescriptionRequestStore.getState().requests[0].state).toBe('cancelled');
    expect(usePrescriptionRequestStore.getState().cancel(id, user._id)).toBe(false);
    expect(useCartStore.getState().items).toEqual([rx, other]);
  });
  it('checks out two independently verified prescriptions from a saved request and preserves unrelated cart products', async () => {
    vi.useFakeTimers();
    const secondRx = { ...rx, _id: 'rx-second', name: 'Препарат В' };
    useCartStore.setState({ items: [rx, secondRx, other] });
    const verification = render(<PrescriptionVerification />);
    function attachFile(item: CartItem, fileName: string) {
      fireEvent.change(screen.getByLabelText('Файл рецепта для ' + item.name), {
        target: { files: [new File(['demo'], fileName, { type: 'image/jpeg' })] },
      });
    }
    function expectStatus(item: CartItem, status: string) {
      const card = screen.getByRole('heading', { name: item.name }).closest('article')!;
      expect(within(card).getByRole('status')).toHaveTextContent(status);
    }
    attachFile(rx, 'blur.jpg');
    attachFile(secondRx, 'clear.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Надіслати на перевірку' }));
    const [{ id }] = usePrescriptionRequestStore.getState().requests;
    expect(navigation.replace).toHaveBeenCalledWith('/cart/prescription?request=' + id);
    act(() => vi.advanceTimersByTime(REVIEW_DELAY));
    expectStatus(rx, 'Потрібне нове фото');
    expectStatus(secondRx, 'Рецепт підтверджено');
    expect(screen.queryByRole('link', { name: 'Перейти до оформлення' })).not.toBeInTheDocument();
    attachFile(rx, 'replacement.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Надіслати на перевірку' }));
    expectStatus(secondRx, 'Рецепт підтверджено');
    act(() => vi.advanceTimersByTime(REVIEW_DELAY));
    expectStatus(rx, 'Рецепт підтверджено');
    expect(screen.getByRole('link', { name: 'Перейти до оформлення' })).toHaveAttribute('href', '/checkout?request=' + id);
    verification.unmount();

    const unrelated = { ...other, _id: 'new-purchase', quantity: 2 };
    useCartStore.setState({ items: [unrelated] });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ _id: 'new-order' }) });
    vi.stubGlobal('fetch', fetchMock);
    render(<CheckoutContent requestId={id} />);
    fireEvent.change(screen.getByLabelText('Ім’я та прізвище *'), { target: { value: 'Тестовий покупець' } });
    fireEvent.change(screen.getByLabelText('Номер телефону *'), { target: { value: '+380670000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Обрати iApteca · Центр' }));
    fireEvent.click(screen.getByRole('radio', { name: /^При отриманні/ }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Підтвердити замовлення' })));
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.items.map((line: { medication: string }) => line.medication)).toEqual([rx._id, secondRx._id, other._id]);
    expect(fetchMock.mock.calls[0][1].body).not.toMatch(/clear\.jpg|replacement\.jpg/);
    expect(useCartStore.getState().items).toEqual([unrelated]);
    expect(usePrescriptionRequestStore.getState().requests[0].state).toBe('completed');
  });
});
