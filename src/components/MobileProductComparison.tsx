'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { Medication } from '@/lib/types';
import { money, productFacts } from '@/lib/product';
import styles from './MobileProductComparison.module.css';

const priceFormat = new Intl.NumberFormat('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function MobileProductComparison({ reference, alternative, onClose }: { reference: Medication; alternative: Medication; onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const products = [reference, alternative];
  useEffect(() => { heading.current?.focus({ preventScroll: true }); window.scrollTo?.(0, 0); }, []);
  const rows: [string, (item: Medication) => string][] = [
    ['Діюча речовина', item => item.activeIngredient || 'Не вказано'],
    ['Дозування', item => item.dosage || 'Не вказано'],
    ['Лікарська форма', item => productFacts(item).find(([label]) => label === 'Лікарська форма')![1]],
    ['Упаковка', item => item.packSize ? `${item.packSize} ${item.dosageForm === 'tablets' ? 'табл.' : item.dosageForm === 'capsules' ? 'капс.' : 'од.'}` : item.packageDescription || 'Не вказано'],
    ['Ціна упаковки', item => money(item.price)],
    [products.every(item => item.dosageForm === 'tablets') ? 'Ціна за таблетку' : 'Ціна за одиницю', item => item.packSize && item.packSize > 0 ? `${priceFormat.format(item.price / item.packSize)} грн` : 'Не вказано'],
    ['Країна', item => item.country || 'Не вказано'],
  ];
  return <section className={styles.screen} aria-labelledby="mobile-comparison-title">
    <div className={styles.introduction}>
      <div className={styles.heading}><button type="button" aria-label="Назад до препарату" onClick={onClose}><Image src="/images/catalog/mobile-search-back.svg" alt="" width={24} height={24} /></button><h1 ref={heading} tabIndex={-1} id="mobile-comparison-title">Порівняння препаратів</h1></div>
      <div className={styles.products}>{products.map((item, index) => <article key={item._id}>
        <Link href={`/product/${item._id}`} onClick={onClose}>{item.name}</Link>
        <div className={styles.image}>{item.image && <Image src={item.image} alt={item.name} fill sizes="100px" />}</div>
        <p>{index === 0 ? 'Переглядаєте зараз' : 'Обрано для порівняння'}</p>
      </article>)}</div>
    </div>
    <div className={styles.body}><dl className={styles.facts}>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt>{products.map(item => <dd key={item._id}><span className="sr-only">{item.name}: </span>{value(item)}</dd>)}</div>)}</dl>
      <p className={styles.disclaimer}>Різні дозування не є рівнозначною заміною. Порівняння цін не є рекомендацією змінювати лікування; заміну узгодьте з лікарем або фармацевтом.</p>
    </div>
  </section>;
}
