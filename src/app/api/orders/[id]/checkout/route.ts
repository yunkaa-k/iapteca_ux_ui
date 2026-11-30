import { NextResponse } from 'next/server';
import { connectDB, OrderModel, MedicationModel } from '@/lib/db';
import { orderAccess } from '@/lib/order-access';
import { orderReceipt } from '@/lib/order-receipt';
import { parseCheckout } from '@/lib/checkout';
import { hasCommonPickupPharmacy } from '@/lib/pickup-availability';
import { isSameOriginRequest } from '@/lib/requestOrigin';
import type { OrderItem, Medication } from '@/lib/types';

// Edit the saved, unpaid order atomically. Inventory was reserved on creation;
// this operation never creates another order or touches stock.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'Недозволений запит.' }, { status: 403 });
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) return NextResponse.json({ error: 'Замовлення недоступне.' }, { status: 404 });
  const access = await orderAccess(req, id);
  if (!access) return NextResponse.json({ error: 'Потрібен доступ до цього замовлення.' }, { status: 401 });
  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Некоректні дані оформлення.' }, { status: 400 }); }
  const parsed = parseCheckout(body?.checkout);
  if (!parsed.details) return NextResponse.json({ error: 'Перевірте обов’язкові поля та спосіб отримання.', fields: parsed.errors }, { status: 400 });
  try {
    await connectDB();
    const order = await OrderModel.findOne({ _id: id, ...access });
    if (!order) return NextResponse.json({ error: 'Замовлення недоступне.' }, { status: 404 });
    // A lost response may be retried after the update already succeeded. Return
    // the existing result only for exactly the same normalized checkout.
    const normalized = (value: typeof parsed.details) => JSON.stringify([
      value?.contact.name, value?.contact.phone, value?.contact.email || '', value?.delivery.method,
      value?.delivery.pharmacyId || '', value?.delivery.city || '', value?.delivery.address || '',
      value?.delivery.fee, value?.payment, value?.paymentMode || '', value?.demoPaymentStatus || '',
    ]);
    if (['PENDING', 'CONFIRMED'].includes(order.status) && normalized(order.checkout) === normalized(parsed.details)) {
      return NextResponse.json(await orderReceipt(order));
    }
    const medicines = await MedicationModel.find({ _id: { $in: order.items.map((item: OrderItem) => item.medication) } }).lean() as unknown as Medication[];
    const lines = order.items.map((item: OrderItem) => ({ kind: item.kind, slug: item.slug, name: item.name || medicines.find(med => med._id.toString() === item.medication.toString())?.name }));
    if (parsed.details.delivery.method === 'pickup' && !hasCommonPickupPharmacy(lines)) return NextResponse.json({ error: 'Немає аптеки з усіма товарами. Оберіть доставку або змініть склад кошика.' }, { status: 409 });
    const subtotal = order.items.reduce((sum: number, item: OrderItem) => sum + Math.round(item.price * 100) * item.quantity, 0) / 100;
    const updated = await OrderModel.findOneAndUpdate({ _id: id, ...access,
      status: { $in: ['PENDING', 'CONFIRMED'] }, 'checkout.demoPaymentStatus': 'failed',
      'checkout.paymentMode': 'demo', 'checkout.payment': 'online',
    }, { $set: { checkout: parsed.details, subtotal, total: subtotal + parsed.details.delivery.fee } }, { new: true });
    if (!updated) return NextResponse.json({ error: 'Замовлення вже оплачене, скасоване або недоступне для зміни. Оновіть сторінку.' }, { status: 409 });
    return NextResponse.json(await orderReceipt(updated));
  } catch { return NextResponse.json({ error: 'Не вдалося оновити замовлення. Спробуйте ще раз.' }, { status: 503 }); }
}
