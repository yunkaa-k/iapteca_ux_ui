import { CheckoutContent } from '@/components/CheckoutContent';
import { OrderResult } from '@/components/OrderResult';

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ request?: string; pickup?: string; order?: string }> }) {
  const { request, pickup, order } = await searchParams;
  if (order) return <OrderResult orderId={order} reviewPayment />;
  const pickupUnavailablePreview = process.env.NODE_ENV === 'development' && pickup === 'unavailable';
  return <CheckoutContent requestId={request} pickupUnavailablePreview={pickupUnavailablePreview} />;
}
