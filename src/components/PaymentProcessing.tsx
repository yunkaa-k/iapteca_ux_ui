import Image from 'next/image';
import { money } from '@/lib/product';
import styles from './PaymentProcessing.module.css';

export function PaymentProcessing({ total }: { total: number }) {
  return <section className={styles.card} data-payment-processing role="status" aria-live="polite" aria-busy="true">
    <span className={styles.icon}><Image src="/images/checkout/payment.svg" width={24} height={24} alt="" /></span>
    <h1>Обробляємо оплату</h1>
    <p>Зачекайте, будь ласка. Не закривайте сторінку.</p>
    <div><span>Сума оплати</span><strong>{money(total)}</strong></div>
  </section>;
}
