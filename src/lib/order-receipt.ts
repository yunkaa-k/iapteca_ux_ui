import { MedicationModel } from './db';
import type { Medication, Order } from './types';
import type { OrderReceipt } from './store/checkoutStore';

export async function orderReceipt(order: Order): Promise<OrderReceipt | undefined> {
  if (!order.checkout) return;
  const medicines = await MedicationModel.find({ _id: { $in: order.items.filter(item => item.kind !== 'bundle').map(item => item.medication) } }).lean() as unknown as Medication[];
  const byId = new Map(medicines.map(med => [med._id.toString(), med]));
  return {
    id: order._id.toString(), createdAt: new Date(order.createdAt).toISOString(),
    ...(order.user ? { ownerId: order.user.toString() } : {}),
    status: order.status, total: order.total, checkout: order.checkout,
    items: order.items.map(item => {
      const med = byId.get(item.medication.toString());
      return { _id: item.medication.toString(), kind: item.kind, slug: item.slug,
        name: item.name || med?.name || 'Препарат', description: item.description || med?.description || '',
        image: item.image || med?.image, manufacturer: med?.manufacturer || '', category: med?.category || '',
        requiresPrescription: med?.requiresPrescription, stock: med?.stock || 0, price: item.price, quantity: item.quantity };
    }),
  };
}
