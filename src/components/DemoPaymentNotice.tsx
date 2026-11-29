'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import type { CheckoutDetails } from '@/lib/checkout';
import { DemoCardFields } from './DemoCardFields';
import { demoPaymentOutcome, emptyDemoCard, validateDemoCard } from '@/lib/demo-payment';
import styles from './DemoPaymentNotice.module.css';
import { PaymentProcessing } from './PaymentProcessing';
import { money } from '@/lib/product';
import { useIsMobile } from '@/lib/useIsMobile';

export function DemoPaymentNotice({ orderId, checkout, guestToken, onPaid, compact, initialEditing = false, processingTotal }: {
  orderId: string; checkout: CheckoutDetails; guestToken?: string; onPaid: (checkout: CheckoutDetails) => void;
  compact?: { number: string; total: number }; initialEditing?: boolean;
  processingTotal?: number;
}) {
  const [resolved, setResolved] = useState<CheckoutDetails>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(initialEditing);
  const [card, setCard] = useState(emptyDemoCard);
  const [submitted, setSubmitted] = useState(false);
  const submitting = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const retryButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  const current = resolved || checkout;
  const isMobile = useIsMobile();
  const router = useRouter();
  const errors = validateDemoCard(card);
  useEffect(() => {
    if (editing) formRef.current?.querySelector('input')?.focus();
    else if (wasEditing.current) retryButton.current?.focus();
    wasEditing.current = editing;
  }, [editing, pending]);
  if (current.paymentMode !== 'demo') return null;
  if (isMobile && current.demoPaymentStatus === 'paid') return null;
  async function retry(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    setSubmitted(true);
    if (Object.keys(errors).length) { formRef.current?.querySelector<HTMLInputElement>('[data-card-field="' + Object.keys(errors)[0] + '"]')?.focus(); return; }
    submitting.current = true; setPending(true); setError('');
    try {
      const response = await fetch('/api/orders/' + encodeURIComponent(orderId) + '/demo-payment', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(guestToken ? { Authorization: 'Bearer ' + guestToken } : {}) }, body: JSON.stringify({ outcome: demoPaymentOutcome(card.number) }) });
      const data = await response.json();
      if (!response.ok || data.checkout?.paymentMode !== 'demo' || !['paid', 'failed'].includes(data.checkout?.demoPaymentStatus)) throw new Error('Payment unavailable');
      setResolved(data.checkout);
      setCard(emptyDemoCard); setEditing(false); setSubmitted(false);
      if (data.checkout.demoPaymentStatus === 'paid') onPaid(data.checkout);
      else setError('Оплату не підтверджено. Перевірте дані та спробуйте ще раз.');
    } catch { setError('Не вдалося підтвердити оплату. Спробуйте ще раз.'); }
    finally { submitting.current = false; setPending(false); }
  }
  const retryForm = <form ref={formRef} className={styles.retryForm} onSubmit={retry} noValidate aria-label="Повторна оплата" aria-busy={pending}>
    <DemoCardFields value={card} onChange={setCard} errors={submitted ? errors : {}} disabled={pending} />
    <div className={styles.actions}><button type="submit" disabled={pending}>{pending ? 'Підтверджуємо оплату…' : 'Підтвердити оплату'}</button><button type="button" className={styles.cancel} disabled={pending} onClick={() => { setEditing(false); setCard(emptyDemoCard); setSubmitted(false); setError(''); }}>Скасувати</button></div>
  </form>;
  if (pending && isMobile && processingTotal !== undefined) return <PaymentProcessing total={processingTotal} />;
  if (compact) {
    if (pending) return <PaymentProcessing total={compact.total} />;
    return <section className={styles.compact} aria-labelledby="payment-error-title">
      <span className={styles.errorMark}><Image src="/images/checkout/payment-error.png" alt="" width={24} height={24} /></span>
      <h1 id="payment-error-title">Не вдалося підтвердити оплату</h1>
      <p>Замовлення збережено. Повторіть оплату або поверніться до нього пізніше.</p>
      <strong className={styles.orderNumber}>№ {compact.number}</strong>
      <div className={styles.amount}><span>До сплати</span><strong>{money(compact.total)}</strong></div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {editing ? retryForm : <button ref={retryButton} className={styles.retry} type="button" onClick={() => router.push('/checkout?order=' + encodeURIComponent(orderId))}>Повторити оплату</button>}
      <Link className={styles.review} href={'/checkout?order=' + encodeURIComponent(orderId)}>До оформлення</Link>
    </section>;
  }
  return <div>
    {current.demoPaymentStatus === 'failed' && <section className={styles.notice} aria-label="Помилка оплати" aria-busy={pending}><div><strong>Не вдалося підтвердити оплату</strong><p>Замовлення збережено. Повторіть оплату або поверніться до нього пізніше.</p>{error && <p role="alert">{error}</p>}</div>{!editing && <button ref={retryButton} type="button" onClick={() => { setCard(emptyDemoCard); setSubmitted(false); setError(''); setEditing(true); }}>Повторити оплату</button>}</section>}
    {editing && retryForm}
    <p className={styles.caption}>Демонстраційна оплата — кошти не списуються.</p>
  </div>;
}
