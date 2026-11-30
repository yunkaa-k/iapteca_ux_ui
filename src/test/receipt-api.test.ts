import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), find: vi.fn(), update: vi.fn(), medicines: vi.fn(), connect: vi.fn() }));
vi.mock('@/lib/auth', () => ({ getAuthUser: mocks.auth }));
vi.mock('@/lib/db', () => ({ connectDB: mocks.connect, OrderModel: { findOne: mocks.find, findOneAndUpdate: mocks.update }, MedicationModel: { find: mocks.medicines } }));
import { GET } from '@/app/api/orders/[id]/route';
import { POST } from '@/app/api/orders/[id]/checkout/route';
import { hasCommonPickupPharmacy } from '@/lib/pickup-availability';
const id = 'a'.repeat(24), token = 'b'.repeat(64);
const context = { params: Promise.resolve({ id }) };
const form = { name: 'Тестовий покупець', phone: '+380670000000', email: '', receiving: 'courier', city: 'Харків', address: 'Тестова, 12', pharmacyId: '', payment: 'online', demoPaymentOutcome: 'success' };
const order = { _id: id, user: 'owner', createdAt: '2026-11-30', status: 'PENDING', items: [{ medication: 'med', name: 'Нурофен 200 мг №24', quantity: 2, price: 145 }], total: 290,
  checkout: { contact: { name: form.name, phone: form.phone }, delivery: { method: 'pickup', pharmacyId: 'center', fee: 0 }, payment: 'online', paymentMode: 'demo', demoPaymentStatus: 'failed' }, guestPaymentTokenHash: 'secret', submissionHash: 'secret' };
function request(body?: unknown, cookie = false, origin = 'http://localhost:3000') {
  return new Request(`http://localhost:3000/api/orders/${id}`, { method: body ? 'POST' : 'GET', headers: { origin, ...(cookie ? { cookie: `iapteca-order-${id}=${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
beforeEach(() => {
  vi.resetAllMocks(); mocks.auth.mockResolvedValue({ _id: 'owner' });
  mocks.find.mockReturnValue({ ...order, lean: async () => order });
  mocks.medicines.mockReturnValue({ lean: async () => [{ _id: 'med', name: 'Нурофен 200 мг №24', stock: 20, image: '/medicine.png', requiresPrescription: false }] });
  mocks.update.mockImplementation(async (_filter, update) => ({ ...order, ...update.$set }));
});
describe('server-backed private receipts and saved checkout', () => {
  it('loads the actual order without a browser receipt and never returns secret hashes', async () => {
    const response = await GET(request(), context);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    const data = await response.json();
    expect(data).toMatchObject({ id, status: 'PENDING', items: [{ name: order.items[0].name, image: '/medicine.png', quantity: 2, price: 145 }] });
    expect(JSON.stringify(data)).not.toContain('secret');
    expect(mocks.find).toHaveBeenCalledWith({ _id: id, user: 'owner' });
  });
  it('uses a protected cookie to recover a guest receipt in another tab', async () => {
    mocks.auth.mockResolvedValue(null);
    await GET(request(undefined, true), context);
    expect(mocks.find).toHaveBeenCalledWith({ _id: id, user: { $exists: false }, guestPaymentTokenHash: createHash('sha256').update(token).digest('hex') });
  });
  it('rejects anonymous IDs and scopes an authenticated user to their own order', async () => {
    mocks.auth.mockResolvedValue(null);
    expect((await GET(request(), context)).status).toBe(401);
    expect(mocks.find).not.toHaveBeenCalled();
    mocks.auth.mockResolvedValue({ _id: 'other-owner' }); mocks.find.mockReturnValue({ lean: async () => null });
    expect((await GET(request(), context)).status).toBe(404);
    expect(mocks.find).toHaveBeenCalledWith({ _id: id, user: 'other-owner' });
  });
  it('changes delivery and pays the same saved order at its original item prices', async () => {
    const response = await POST(request({ checkout: form, items: [], total: 1 }), context);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id, total: 349, checkout: { delivery: { method: 'courier', fee: 59 }, demoPaymentStatus: 'paid' } });
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ _id: id, user: 'owner', status: { $in: ['PENDING', 'CONFIRMED'] }, 'checkout.demoPaymentStatus': 'failed' }), expect.objectContaining({ $set: expect.objectContaining({ subtotal: 290, total: 349 }) }), { new: true });
    expect(mocks.update.mock.calls[0][1].$set).not.toHaveProperty('items');
  });
  it('replays an identical successful submission after a lost response without updating again', async () => {
    const checkout = { contact: { name: form.name, phone: form.phone }, delivery: { method: 'courier', city: form.city, address: form.address, fee: 59 }, payment: 'online', paymentMode: 'demo', demoPaymentStatus: 'paid' };
    mocks.find.mockResolvedValue({ ...order, total: 349, checkout });
    const response = await POST(request({ checkout: form }), context);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id, total: 349, checkout: { demoPaymentStatus: 'paid' } });
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('allows changing a failed online payment to payment on receipt without a new reservation', async () => {
    const response = await POST(request({ checkout: { ...form, payment: 'on-receipt' } }), context);
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.checkout.payment).toBe('on-receipt');
    expect(data.checkout).not.toHaveProperty('demoPaymentStatus');
    expect(data.items[0]).toMatchObject({ price: 145, quantity: 2 });
  });
  it.each(['paid', 'cancelled', 'concurrently changed'])('does not overwrite a %s order', async () => {
    mocks.update.mockResolvedValue(null);
    expect((await POST(request({ checkout: form }), context)).status).toBe(409);
  });
  it('rejects a foreign origin and invalid optional email before updating', async () => {
    expect((await POST(request({ checkout: form }, false, 'https://other.example'), context)).status).toBe(403);
    expect((await POST(request({ checkout: { ...form, email: 'bad@' } }), context)).status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('blocks the same combination during saved checkout as during initial checkout', async () => {
    mocks.find.mockResolvedValue({ ...order, items: [...order.items, { kind: 'bundle', slug: 'travel', name: 'Аптечка «Для подорожі»', medication: 'kit', quantity: 1, price: 249 }] });
    expect((await POST(request({ checkout: { ...form, receiving: 'pickup', pharmacyId: 'center' } }), context)).status).toBe(409);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('keeps each item and unrelated combinations available for pickup', () => {
    const med = { name: 'Нурофен 200 мг №24' }, kit = { kind: 'bundle', slug: 'travel' };
    expect(hasCommonPickupPharmacy([med])).toBe(true);
    expect(hasCommonPickupPharmacy([kit])).toBe(true);
    expect(hasCommonPickupPharmacy([med, kit])).toBe(false);
    expect(hasCommonPickupPharmacy([{ name: 'Нурофен Форте №12' }, kit])).toBe(true);
  });
});
