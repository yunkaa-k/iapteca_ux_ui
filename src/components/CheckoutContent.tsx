'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';
import { useCartStore, type CartItem } from '@/lib/store/cartStore';
import { useAuthStore } from '@/lib/store/authStore';
import { useHydrated } from '@/lib/useHydrated';
import { prescriptionFor, prescriptionsApproved, usePrescriptionStore } from '@/lib/store/prescriptionStore';
import { requestStatus, usePrescriptionRequestStore } from '@/lib/store/prescriptionRequestStore';
import { useCheckoutStore, type OrderReceipt } from '@/lib/store/checkoutStore';
import { hasCommonPickupPharmacy } from '@/lib/pickup-availability';
import { checkoutDetails, DEMO_PHARMACIES, emptyCheckout, validateCheckout, type CheckoutForm } from '@/lib/checkout';
import { money } from '@/lib/product';
import { COURIER_DELIVERY_FEE } from '@/lib/delivery';
import styles from './Checkout.module.css';
import { DemoCardFields } from './DemoCardFields';
import { demoPaymentOutcome, emptyDemoCard, validateDemoCard } from '@/lib/demo-payment';
import { useIsMobile } from '@/lib/useIsMobile';
import { MobilePanel } from './MobilePanel';
import { PaymentProcessing } from './PaymentProcessing';

const quantityPlural = new Intl.PluralRules('uk-UA');
function summaryQuantity(item: CartItem) {
  const labels = item.kind === 'bundle' ? { one: 'набір', few: 'набори', many: 'наборів' } : { one: 'упаковка', few: 'упаковки', many: 'упаковок' };
  const form = quantityPlural.select(item.quantity);
  return `${item.quantity} ${form === 'one' ? labels.one : form === 'few' ? labels.few : labels.many} · ${money(item.price * item.quantity)}`;
}

export function CheckoutContent({ requestId, pickupUnavailablePreview = false, savedOrder }: { requestId?: string; pickupUnavailablePreview?: boolean; savedOrder?: OrderReceipt }) {
  const cartItems = useCartStore(state => state.items);
  const { user, isLoading: authLoading } = useAuthStore();
  const requests = usePrescriptionRequestStore();
  const request = requests.requests.find(r => r.id === requestId && r.ownerId === user?._id && r.state === 'active');
  const items = savedOrder ? savedOrder.items : request ? request.items : requestId ? [] : cartItems;
  const prescriptions = usePrescriptionStore(state => state.entries);
  const approved = !!savedOrder || (request ? requestStatus(request) === 'approved' : prescriptionsApproved(items, prescriptions));
  const requiresPrescription = items.some(item => item.requiresPrescription);
  const prescriptionFiles = [...new Set(items.filter(item => item.requiresPrescription)
    .map(item => prescriptionFor(item, request?.entries ?? prescriptions)?.fileName)
    .filter(Boolean))];
  const key = savedOrder ? 'order:' + savedOrder.id : requestId ? 'request:' + requestId : 'cart:' + JSON.stringify(items.map(i => [i._id, i.quantity, i.price]));
  const { drafts, update, getAttemptId, saveReceipt } = useCheckoutStore();
  const previous = savedOrder?.checkout;
  const draft = drafts[key] || (previous ? {
    ...emptyCheckout, ...previous.contact, email: previous.contact.email || '', receiving: previous.delivery.method,
    pharmacyId: previous.delivery.pharmacyId || '', city: previous.delivery.city || '', address: previous.delivery.method === 'courier' ? previous.delivery.address || '' : '', payment: previous.payment,
  } : emptyCheckout);
  const form: CheckoutForm = draft.payment === 'online-after-confirmation' ? { ...draft, payment: 'online' } : draft;
  const [touched, setTouched] = useState<Partial<Record<keyof CheckoutForm, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [card, setCard] = useState(emptyDemoCard);
  const isMobile = useIsMobile();
  const [pharmacyOpen, setPharmacyOpen] = useState(false);
  const [pharmacyDraft, setPharmacyDraft] = useState('center');
  const submitting = useRef(false);
  const centerPin = useRef<HTMLButtonElement>(null);
  const errorHeading = useRef<HTMLHeadingElement>(null);
  const formHeading = useRef<HTMLHeadingElement>(null);
  const returningToForm = useRef(false);
  const focusCourierCity = useRef(false);
  const router = useRouter();
  const hydrated = useHydrated();
  const errors = validateCheckout(form);
  const cardErrors = form.payment === 'online' ? validateDemoCard(card) : {};
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const deliveryFee = form.receiving === 'courier' ? COURIER_DELIVERY_FEE : 0;
  const pharmacy = DEMO_PHARMACIES.find(p => p.id === form.pharmacyId);
  const pickupUnavailable = form.receiving !== 'courier' && (pickupUnavailablePreview || !hasCommonPickupPharmacy(items));
  const cartPath = request ? '/profile?tab=orders&request=' + request.id : '/cart';
  const started = Object.values(form).some(Boolean);
  useEffect(() => {
    if (error && !pending) errorHeading.current?.focus();
    else if (returningToForm.current) {
      formHeading.current?.focus();
      returningToForm.current = false;
    }
  }, [error, pending]);
  useEffect(() => {
    if (form.receiving === 'courier' && focusCourierCity.current) {
      document.getElementById('checkout-city')?.focus();
      focusCourierCity.current = false;
    }
  }, [form.receiving]);

  function patch(change: Partial<CheckoutForm>) { update(key, { ...form, ...change }); }
  async function handleOrder(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (submitting.current || pickupUnavailable) return;
    setSubmitted(true);
    const firstError = Object.keys(errors)[0];
    if (firstError) {
      if (firstError === 'pharmacyId' && !isMobile) { centerPin.current?.focus(); return; }
      const field = document.getElementById('checkout-' + firstError);
      (field?.querySelector('input') || field)?.focus();
      return;
    }
    if (Object.keys(cardErrors).length) { document.querySelector<HTMLInputElement>('[data-card-field="' + Object.keys(cardErrors)[0] + '"]')?.focus(); return; }
    if (!approved || (requestId && !request)) return;
    submitting.current = true; setPending(true);
    try {
      const outcome = form.payment === 'online' ? demoPaymentOutcome(card.number) : undefined;
      if (savedOrder) {
        const response = await fetch('/api/orders/' + encodeURIComponent(savedOrder.id) + '/checkout', {
          method: 'POST', headers: { 'Content-Type': 'application/json', ...(savedOrder.guestPaymentToken ? { Authorization: 'Bearer ' + savedOrder.guestPaymentToken } : {}) },
          body: JSON.stringify({ checkout: { ...form, ...(outcome ? { demoPaymentOutcome: outcome } : {}) } }),
        });
        const data = await response.json();
        if (!response.ok) { setError(data.error || 'Не вдалося оновити замовлення.'); return; }
        if (data.id !== savedOrder.id) throw new Error('Unexpected order');
        saveReceipt(key, { ...data, guestPaymentToken: savedOrder.guestPaymentToken });
        setCard(emptyDemoCard); setCompleted(true);
        router.push('/order/result?order=' + encodeURIComponent(savedOrder.id));
        return;
      }
      const orderItems = items.map(i => ({ medication: i._id, ...(i.kind === 'bundle' ? { kind: 'bundle' } : {}), quantity: i.quantity }));
      const payload = JSON.stringify({ items: orderItems, checkout: { ...form, ...(outcome ? { demoPaymentOutcome: outcome } : {}) } });
      const attemptId = getAttemptId(key, JSON.stringify({ items: orderItems, checkout: checkoutDetails(form, outcome) }));
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': attemptId },
        body: payload,
      });
      const data = await response.json();
      if (!response.ok) { setError(data.error || 'Не вдалося оформити замовлення. Спробуйте ще раз.'); return; }
      if (typeof data._id !== 'string') throw new Error('Missing order number');
      if (form.payment === 'online' && (data.checkout?.paymentMode !== 'demo' || !['paid', 'failed'].includes(data.checkout?.demoPaymentStatus))) throw new Error('Missing payment result');
      const receiptItems = items.map(item => {
        const saved = data.items?.find((line: { medication: string }) => line.medication === item._id);
        return { ...item, price: typeof saved?.price === 'number' ? saved.price : item.price, quantity: saved?.quantity || item.quantity };
      });
      saveReceipt(key, { id: data._id, status: data.status || 'PENDING', createdAt: data.createdAt || new Date().toISOString(), ownerId: user?._id, ...(typeof data.guestPaymentToken === 'string' ? { guestPaymentToken: data.guestPaymentToken } : {}), items: receiptItems, total: typeof data.total === 'number' ? data.total : subtotal + deliveryFee, checkout: data.checkout || checkoutDetails(form, outcome) });
      setCard(emptyDemoCard);
      if (request && user) requests.complete(request.id, user._id, data._id);
      for (const item of items) {
        const current = useCartStore.getState().items.find(line => line._id === item._id);
        if (current) useCartStore.getState().updateQuantity(item._id, Math.max(0, current.quantity - item.quantity));
      }
      if (!request) usePrescriptionStore.getState().clear();
      setCompleted(true);
      router.push('/order/result?order=' + encodeURIComponent(data._id));
    } catch { setError('Немає зв’язку із сервером. Перевірте з’єднання та спробуйте ще раз.'); }
    finally { submitting.current = false; setPending(false); }
  }
  function field(name: 'name' | 'phone' | 'email' | 'city' | 'address', label: string, placeholder: string, autoComplete: string, type = 'text') {
    const message = (submitted || touched[name]) && errors[name];
    return <div className={styles.field}><label htmlFor={'checkout-' + name}>{label}</label>
      <Input id={'checkout-' + name} name={name} value={form[name]} type={type} autoComplete={autoComplete} placeholder={placeholder} className={styles.input} disabled={pending} maxLength={name === 'address' ? 200 : name === 'email' ? 254 : 100} aria-required={name !== 'email'} aria-invalid={!!message} aria-describedby={'checkout-' + name + '-error'} onBlur={() => setTouched(prev => ({ ...prev, [name]: true }))} onChange={e => patch({ [name]: e.target.value })} />
      <span id={'checkout-' + name + '-error'} className={styles.fieldError}>{message || ''}</span></div>;
  }
  function renderMap(picker = false) {
    return <div className={styles.mapFrame}><div className={styles.map} aria-label="Мапа аптек"><div className={styles.mapCanvas} style={{ transform: 'scale(' + zoom + ')' }}>
      <Image src="/images/checkout/map.png" alt="" fill sizes="(max-width: 767px) 100vw, 768px" />
      {DEMO_PHARMACIES.map(p => <button ref={!picker && p.id === 'center' ? centerPin : undefined} className={styles.pin} style={{ left: p.x / 766 * 100 + '%', top: isMobile ? p.y / 240 * 100 + '%' : p.y }} key={p.id} type="button" disabled={pending} aria-describedby={!picker && submitted && errors.pharmacyId ? 'checkout-pharmacyId-error' : undefined} aria-label={'Обрати ' + p.name} aria-pressed={(picker ? pharmacyDraft : form.pharmacyId) === p.id} onClick={() => picker ? setPharmacyDraft(p.id) : patch({ receiving: 'pickup', pharmacyId: p.id })}><Image src="/images/checkout/map-pin.svg" alt="" width={isMobile ? 24 : 40} height={isMobile ? 31 : 48} /></button>)}
      <Image className={styles.location} src="/images/checkout/location.svg" alt="Ваше розташування у демонстрації" width={28} height={28} />
    </div><div className={styles.zoom}><button type="button" aria-label="Збільшити мапу" disabled={zoom >= 1.5} onClick={() => setZoom(value => Math.min(1.5, value + .1))}>+</button><button type="button" aria-label="Зменшити мапу" disabled={zoom <= 1} onClick={() => setZoom(value => Math.max(1, value - .1))}>−</button></div></div><span className={styles.attribution}>Map data ©2026 Google</span></div>;
  }
  if (!hydrated || (requestId && authLoading && !user)) return <div className={styles.page} role="status">Завантажуємо замовлення…</div>;
  if (completed) return <div className={styles.page} role="status">Відкриваємо підтвердження замовлення…</div>;
  if (requestId && !request) return <div className={styles.page}><h1>Заявка недоступна або вже оформлена</h1><Link href="/profile?tab=orders" className={styles.secondary}>Мої замовлення</Link></div>;
  if (!items.length) return <div className={styles.page}><h1>Кошик порожній</h1><Link className={styles.primary} href="/catalog">Перейти до каталогу</Link></div>;
  if (!approved) return <div className={styles.page}><h1>Потрібна перевірка рецепта</h1><p>Перед оформленням додайте рецепт для кожного рецептурного препарату.</p><Link className={styles.primary} href={request ? '/cart/prescription?request=' + request.id : '/cart/prescription'}>Перейти до перевірки рецепта</Link></div>;
  if (pending && isMobile && form.payment === 'online') return <div className={styles.page + ' ' + styles.processingPage}><PaymentProcessing total={subtotal + deliveryFee} /></div>;
  const canSubmit = !Object.keys(errors).length && !Object.keys(cardErrors).length;
  if (error) return <div className={styles.page + ' ' + styles.submissionError}>
    <section className={styles.errorCard} aria-labelledby="checkout-error-title" aria-busy={pending}>
      <div className={styles.errorHeading}>
        <span className={styles.errorIcon}><Image src="/images/checkout/error.svg" alt="" width={24} height={24} /></span>
        <h1 id="checkout-error-title" ref={errorHeading} tabIndex={-1}>Не вдалося оформити замовлення</h1>
        {isMobile && <p>Можливо, стався тимчасовий збій. Спробуйте оформити замовлення ще раз.</p>}
        <p role="alert">{error}</p>
      </div>
      <div className={styles.recoveryActions}>
        <button type="button" className={styles.secondary} disabled={pending} onClick={() => { returningToForm.current = true; setError(''); }}>До оформлення</button>
        <button type="button" className={styles.primary} disabled={pending || !canSubmit} onClick={() => void handleOrder()}>{pending ? 'Оформлюємо замовлення…' : 'Спробувати ще раз'}</button>
      </div>
    </section>
  </div>;
  return <div className={styles.page}>
    <div className={styles.heading}><h1 ref={formHeading} tabIndex={-1}>Оформлення замовлення</h1><Link href={cartPath}><Image src="/images/checkout/back.svg" alt="" width={16} height={16} />До кошика</Link></div>
    <ol className={styles.progress} aria-label="Етапи замовлення">
      <li className={styles.done}><span><Image src="/images/prescription/check.svg" alt="" width={16} height={16} /></span>Кошик</li>
      {requiresPrescription && <li className={styles.done}><span><Image src="/images/prescription/check.svg" alt="" width={16} height={16} /></span>Перевірка рецепта</li>}
      <li className={styles.current} aria-current="step"><span>{requiresPrescription ? 3 : 2}</span>Оформлення</li>
      <li><span>{requiresPrescription ? 4 : 3}</span>Підтвердження</li>
    </ol>
    {requiresPrescription && <p className={styles.prescriptionApproved}>Рецепт підтверджено{prescriptionFiles.length > 0 && ' · ' + prescriptionFiles.join(', ')}</p>}
    {submitted && !canSubmit && <p role="alert" className={styles.errorBanner}>Перевірте обов’язкові поля та спосіб отримання.</p>}
    <form className={styles.layout} onSubmit={handleOrder} noValidate aria-busy={pending}>
      <div className={styles.sections}>
        <section className={styles.card} aria-labelledby="checkout-contact-title"><h2 id="checkout-contact-title">Контактні дані</h2><div className={styles.twoColumns}>{field('name', 'Ім’я та прізвище *', 'Як до вас звертатися', 'name')}{field('phone', 'Номер телефону *', '+380 (__) ___ __ __', 'tel', 'tel')}</div>{field('email', 'Електронна пошта (необов’язково)', 'example@email.com', 'email', 'email')}</section>
        <fieldset className={styles.card}><legend>Спосіб отримання</legend>
          <div className={styles.twoColumns} id="checkout-receiving">{([{ id: 'pickup', title: 'Самовивіз з аптеки', caption: 'Безкоштовно' }, { id: 'courier', title: 'Кур’єрська доставка', caption: `${COURIER_DELIVERY_FEE} грн за адресою` }] as const).map(option => <label className={styles.choice + (submitted && errors.receiving ? ' ' + styles.invalid : '')} key={option.id}><span><input type="radio" name="receiving" value={option.id} checked={form.receiving === option.id} disabled={pending} onChange={() => patch({ receiving: option.id })} />{option.title}</span><small>{option.caption}</small></label>)}</div>
          {form.receiving === 'courier' ? <div className={styles.addressColumns}>{field('city', 'Місто *', 'Введіть місто', 'address-level2')}{field('address', 'Вулиця, будинок, квартира *', 'Вулиця, будинок, квартира', 'street-address')}</div> : pickupUnavailable ? <div className={styles.noPharmacy}>
            <h2>Немає аптеки з усіма товарами</h2>
            <p>Для всіх товарів із кошика не знайдено спільної аптеки. Оберіть доставку або змініть склад кошика.</p>
            <div>
              <button type="button" className={styles.primary} onClick={() => { focusCourierCity.current = true; patch({ receiving: 'courier' }); }}>Обрати доставку</button>
              <Link href={cartPath} className={styles.secondary}>Повернутися до кошика</Link>
            </div>
          </div> : <div className={styles.pickup}>
            <p className={styles.label}>Аптека для самовивозу *</p>{!isMobile && <p className={styles.legend}><span />Аптеки з наявністю всіх товарів із кошика</p>}
            {renderMap()}
            {isMobile && <p className={styles.legend}>Аптеки з наявністю всіх товарів із кошика</p>}
            <p className={styles.pharmacy}>{pharmacy ? pharmacy.name + (pharmacy.address ? ', ' + pharmacy.address : '') : 'Аптеку ще не обрано'}</p>
            {isMobile && <button id="checkout-pharmacyId" type="button" aria-describedby={submitted && errors.pharmacyId ? 'checkout-pharmacyId-error' : undefined} className={styles.secondary + (submitted && errors.pharmacyId ? ' ' + styles.invalid : '')} onClick={() => { patch({ receiving: 'pickup' }); setPharmacyDraft(form.pharmacyId || 'center'); setPharmacyOpen(true); }}>{pharmacy ? 'Змінити аптеку' : 'Обрати аптеку на мапі'}</button>}
            {submitted && errors.pharmacyId && <p id="checkout-pharmacyId-error" className={styles.fieldError}>{errors.pharmacyId}</p>}
          </div>}
          {submitted && errors.receiving && <p className={styles.fieldError}>{errors.receiving}</p>}
        </fieldset>
        <fieldset className={styles.card}><legend>Спосіб оплати</legend><div className={styles.twoColumns} id="checkout-payment">{([{ id: 'on-receipt', title: 'При отриманні', caption: 'Оплата під час отримання замовлення' }, { id: 'online', title: 'Онлайн', caption: 'Оплата банківською карткою' }] as const).map(option => <label className={styles.choice} key={option.id}><span><input type="radio" name="payment" value={option.id} checked={form.payment === option.id} disabled={pending} onChange={() => { patch({ payment: option.id }); setCard(emptyDemoCard); }} />{option.title}</span><small>{option.caption}</small></label>)}</div>{submitted && errors.payment && <p className={styles.fieldError}>{errors.payment}</p>}{isMobile && form.payment === 'online' && <DemoCardFields embedded value={card} onChange={setCard} errors={submitted ? cardErrors : {}} disabled={pending} />}</fieldset>
        {!isMobile && form.payment === 'online' && <DemoCardFields value={card} onChange={setCard} errors={submitted ? cardErrors : {}} disabled={pending} />}
        {!requiresPrescription && <aside className={styles.otcNotice}><strong>Поточні товари не потребують рецепта</strong><p>Для рецептурних препаратів перед оформленням потрібні фото або скан рецепта та попередня перевірка фармацевтом.</p></aside>}
      </div>
      <aside className={styles.summary} aria-label="Ваше замовлення">
        <h2>Ваше замовлення</h2>
        <ul className={styles.summaryItems}>{items.map(item => <li key={item._id}>
          <span className={styles.summaryImage}>{item.image && <Image src={item.image} alt="" fill sizes="56px" />}</span>
          <div><strong>{item.name}</strong><p>{summaryQuantity(item)}</p></div>
        </li>)}</ul>
        <dl>{items.map(item => <div className={styles.desktopSummaryItem} key={item._id}><dt>{item.name} × {item.quantity}</dt><dd>{money(item.price * item.quantity)}</dd></div>)}
          <div className={styles.divider}><dt>Товари</dt><dd>{money(subtotal)}</dd></div>
          <div><dt>Отримання</dt><dd>{deliveryFee ? money(deliveryFee) : 'Безкоштовно'}</dd></div>
        </dl>
        <div className={styles.total}><span>До сплати</span><strong>{money(subtotal + deliveryFee)}</strong></div>
        <button className={styles.primary} type="submit" disabled={pending || !started || pickupUnavailable}>{pending ? 'Оформлюємо замовлення…' : 'Підтвердити замовлення'}</button>
        <p>Перевірте контактні дані та місце отримання перед підтвердженням.</p>
      </aside>
    </form>
    <MobilePanel open={pharmacyOpen && isMobile} onOpenChange={setPharmacyOpen} title="Аптека для самовивозу" closeAtEnd>
      <div className={styles.pharmacyPicker}>
        <p className={styles.pickerHelp}>Аптеки з наявністю всіх товарів із кошика</p>
        {renderMap(true)}
        {DEMO_PHARMACIES.filter(p => p.id === pharmacyDraft).map(p => <div className={styles.selectedPharmacy} key={p.id}><h3>{p.name}</h3><p>{p.address}</p><small>Усі товари в наявності</small></div>)}
        <button type="button" className={styles.primary} disabled={pending} onClick={() => { patch({ receiving: 'pickup', pharmacyId: pharmacyDraft }); setPharmacyOpen(false); }}>Обрати цю аптеку</button>
      </div>
    </MobilePanel>
  </div>;
}
