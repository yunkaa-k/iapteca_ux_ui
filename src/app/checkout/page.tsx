import { CheckoutContent } from '@/components/CheckoutContent';
import { SavedOrderCheckout } from '@/components/SavedOrderCheckout';

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ request?: string; pickup?: string; order?: string }> }) {
  const { request, pickup, order } = await searchParams;
  if (order) return <SavedOrderCheckout orderId={order} />;
  const pickupUnavailablePreview = process.env.NODE_ENV === 'development' && pickup === 'unavailable';
  return <CheckoutContent requestId={request} pickupUnavailablePreview={pickupUnavailablePreview} />;
}
