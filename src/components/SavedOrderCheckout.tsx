'use client';
import Link from 'next/link';
import { useOrderReceipt } from '@/lib/useOrderReceipt';
import { CheckoutContent } from './CheckoutContent';
import styles from './Checkout.module.css';

export function SavedOrderCheckout({ orderId }: { orderId: string }) {
  const { receipt, error, loading } = useOrderReceipt(orderId);
  if (loading) return <div className={styles.page} role="status">Завантажуємо замовлення…</div>;
  if (error || !receipt) return <div className={styles.page}><h1>Замовлення недоступне</h1><p role="alert">{error}</p><Link className={styles.secondary} href="/profile?tab=orders">Мої замовлення</Link></div>;
  const editable = ['PENDING', 'CONFIRMED'].includes(receipt.status || '') && receipt.checkout.demoPaymentStatus === 'failed' && receipt.checkout.paymentMode === 'demo' && receipt.checkout.payment === 'online';
  if (!editable) return <div className={styles.page}><h1>{receipt.status === 'CANCELLED' ? 'Замовлення скасовано' : 'Замовлення вже підтверджено'}</h1><Link className={styles.primary} href={'/order/result?order=' + encodeURIComponent(orderId)}>Переглянути замовлення</Link></div>;
  return <CheckoutContent key={receipt.id} savedOrder={receipt} />;
}
