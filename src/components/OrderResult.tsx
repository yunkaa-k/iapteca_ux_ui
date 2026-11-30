'use client';
import { useId, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useCheckoutStore } from '@/lib/store/checkoutStore';
import { useOrderReceipt } from '@/lib/useOrderReceipt';
import { orderNumber } from '@/lib/checkout';
import { money } from '@/lib/product';
import styles from './OrderResult.module.css';
import { DemoPaymentNotice } from './DemoPaymentNotice';
import { useIsMobile } from '@/lib/useIsMobile';

function Icon({ name }: { name: string }) { return <Image src={'/images/checkout/' + name + '.svg'} alt="" width={24} height={24} />; }
export function OrderResult({ orderId, reviewPayment = false }: { orderId?: string; reviewPayment?: boolean }) {
  const { receipt, error, loading } = useOrderReceipt(orderId);
  const [copyState, setCopyState] = useState('');
  const [expandedOrder, setExpandedOrder] = useState<string>();
  const productsId = useId();
  const isMobile = useIsMobile();
  if (loading) return <div className={styles.page} role="status">Завантажуємо підтвердження…</div>;
  if (!receipt || error) return <div className={styles.page}><section className={styles.receipt}><h1>Підтвердження недоступне</h1><p role="alert">{error || 'Замовлення недоступне.'}</p><Link href="/profile?tab=orders" className={styles.primary}>Мої замовлення</Link><Link href="/catalog" className={styles.secondary}>Перейти до каталогу</Link></section></div>;
  const { contact, delivery, payment } = receipt.checkout;
  const number = orderNumber(receipt.id, receipt.createdAt);
  const expanded = expandedOrder === receipt.id;
  const displayedItems = expanded ? receipt.items : receipt.items.slice(0, 3);
  const paid = receipt.checkout.paymentMode === 'demo' && receipt.checkout.demoPaymentStatus === 'paid';
  const cancelled = receipt.status === 'CANCELLED';
  const refund = cancelled && paid;
  const failed = receipt.checkout.paymentMode === 'demo' && receipt.checkout.demoPaymentStatus === 'failed';
  if (isMobile && failed && !cancelled && !reviewPayment) return <div className={styles.page}><DemoPaymentNotice key={receipt.id} orderId={receipt.id} checkout={receipt.checkout} guestToken={receipt.guestPaymentToken} onPaid={checkout => useCheckoutStore.getState().updateReceiptCheckout(receipt.id, checkout)} compact={{ number, total: receipt.total }} /></div>;
  return <div className={styles.page}><section className={styles.receipt + (paid ? ' ' + styles.paid : '')} aria-labelledby="order-success-title">
    <header className={styles.heading}>
      <span className={failed || cancelled ? styles.failure : styles.success}><Image src={failed || cancelled ? '/images/checkout/error.svg' : '/images/checkout/success.svg'} alt="" width={failed || cancelled || isMobile ? 24 : 32} height={failed || cancelled || isMobile ? 24 : 32} /></span>
      <h1 id="order-success-title">{cancelled ? 'Замовлення скасовано' : reviewPayment && failed ? 'Оплата замовлення' : paid ? 'Замовлення оформлено та оплачено!' : failed ? 'Замовлення збережено' : 'Замовлення оформлено!'}</h1>
      <p>{cancelled ? refund ? 'Повернення коштів в обробці. Строк зарахування залежить від банку.' : 'Замовлення більше не готується до отримання. Оплата не списувалася.' : paid ? 'Оплату успішно підтверджено. Перевіряйте статус у «Мої замовлення».' : failed ? 'Оплату ще не підтверджено.' : 'Замовлення прийнято. Перевіряйте його статус у «Мої замовлення».'}</p>
    </header>
    {!cancelled && <DemoPaymentNotice key={receipt.id} initialEditing={reviewPayment && failed} processingTotal={receipt.total} orderId={receipt.id} checkout={receipt.checkout} guestToken={receipt.guestPaymentToken} onPaid={checkout => useCheckoutStore.getState().updateReceiptCheckout(receipt.id, checkout)} />}
    <div className={styles.digitalReceipt}>
      <table id={productsId} className={styles.table}><thead><tr><th>Товар</th><th>Кількість</th><th>Сума</th></tr></thead><tbody>{displayedItems.map(item => <tr key={item._id}><td><div className={styles.product}><div className={styles.image}>{item.image && <Image src={item.image} alt="" fill sizes="144px" />}</div><div><strong>{item.name}</strong><p>{item.description}</p></div></div></td><td>{item.quantity} шт.</td><td>{money(item.price * item.quantity)}</td></tr>)}</tbody></table>
      {receipt.items.length > 3 && <div className={styles.listControls}><span aria-live="polite">{expanded ? `Усі ${receipt.items.length} товарів` : `Показано 3 з ${receipt.items.length} товарів`}</span><button type="button" aria-expanded={expanded} aria-controls={productsId} onClick={() => setExpandedOrder(expanded ? undefined : receipt.id)}>{expanded ? 'Згорнути' : `Показати ще ${receipt.items.length - 3}`}<Image src={'/images/faq/chevron-' + (expanded ? 'up' : 'down') + '.svg'} alt="" width={16} height={16} aria-hidden="true" /></button></div>}
      {delivery.fee > 0 && <div className={styles.deliveryFee}><span>Доставка</span><span>{money(delivery.fee)}</span></div>}
      <div className={styles.total}><span>{cancelled ? refund ? 'До повернення' : 'Разом' : paid ? 'Сплачено' : failed ? 'До сплати' : 'Разом'}</span><strong>{money(receipt.total)}</strong></div>
      <div className={styles.details}>
        <section><h2><Icon name="store" />{cancelled ? 'Було обрано отримання' : 'Отримання'}</h2><div className={styles.detail}><Icon name="address" /><div><strong>{delivery.method === 'courier' ? 'Кур’єрська доставка' : 'Самовивіз з аптеки'}</strong><p>{delivery.method === 'courier' ? delivery.city + ', ' + delivery.address : delivery.pharmacyName + (delivery.address ? ', ' + delivery.address : '')}</p></div></div><div className={styles.detail}><Icon name="payment" /><div><strong className={refund ? styles.refund : undefined}>{refund ? 'Повернення коштів' : cancelled ? payment === 'online' ? 'Онлайн' : 'При отриманні' : paid ? 'Оплачено онлайн' : payment === 'online' ? 'Онлайн — повторна спроба оплати' : payment === 'on-receipt' ? 'При отриманні' : 'Онлайн після підтвердження'}</strong><p>{refund ? 'Повернення на картку, з якої виконано оплату, передано в обробку.' : cancelled ? 'Оплата не проводилася.' : paid ? 'Оплату карткою успішно підтверджено.' : payment === 'online' ? 'Оплату ще не підтверджено.' : payment === 'online-after-confirmation' ? 'Посилання для оплати після перевірки' : delivery.method === 'courier' ? 'Оплата під час доставки' : 'Готівкою або карткою в аптеці'}</p></div></div></section>
        <section><h2><span className={styles.profileIcon}><Image src="/images/account/profile.svg" width={22} height={22} alt="" /></span>Контактні дані</h2><div className={styles.detail}><span className={styles.profileIcon}><Image src="/images/account/profile.svg" width={22} height={22} alt="" /></span><div><strong>{contact.name}</strong><p>Отримувач замовлення</p></div></div><div className={styles.detail}><Icon name="phone" /><div><strong>{contact.phone}</strong><p>Номер телефону</p></div></div></section>
      </div>
      <footer className={styles.footer}><div className={styles.number}><Image src="/images/prescription/receipt.svg" width={24} height={24} alt="" /><div><p>Номер замовлення</p><div>{number}<button aria-label="Копіювати номер замовлення" onClick={async () => { try { await navigator.clipboard.writeText(number); setCopyState('Номер скопійовано'); } catch { setCopyState('Не вдалося скопіювати номер. Виділіть і скопіюйте його вручну.'); } }}><Image src="/images/checkout/copy.svg" width={16} height={16} alt="" /></button></div></div></div><nav className={styles.actions} aria-label="Подальші дії">{paid ? <><Link href="/profile?tab=orders" className={styles.primary}>До моїх замовлень</Link><Link href="/catalog" className={styles.secondary}>Перейти до каталогу</Link></> : <><Link href="/catalog" className={styles.primary}>Перейти до каталогу</Link><Link href="/profile?tab=orders" className={styles.secondary}>Мої замовлення</Link></>}</nav></footer>
      {copyState && <p role="status" className={styles.copyState}>{copyState}</p>}
    </div>
  </section></div>;
}
