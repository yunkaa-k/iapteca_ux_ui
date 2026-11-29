'use client';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Check, X } from 'lucide-react';
import { useAuthStore } from '@/lib/store/authStore';
import type { User } from '@/lib/types';
import styles from './ProfileAccount.module.css';
import { LogoutDialog } from './LogoutDialog';
import { profileNames } from '@/lib/profile';
import { usePrescriptionRequestStore } from '@/lib/store/prescriptionRequestStore';
import { useHydrated } from '@/lib/useHydrated';

export function ProfileAccount({ user, children, initialOrders = false, requestDetails = false, orderDetails = false, emptyOrders = false }: { user: User; children: ReactNode; initialOrders?: boolean; requestDetails?: boolean; orderDetails?: boolean; emptyOrders?: boolean }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const requests = usePrescriptionRequestStore(state => state.requests);
  const showEmptyOrders = emptyOrders && (!hydrated || !requests.some(request => request.ownerId === user._id && request.state === 'active'));
  const [profile, setProfile] = useState(user);
  const [editing, setEditing] = useState(false);
  const [names, setNames] = useState(() => profileNames(user));
  const [phone, setPhone] = useState(user.phone || '');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwords, setPasswords] = useState(['', '', '']);
  const [visible, setVisible] = useState([false, false, false]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [orders, setOrders] = useState(initialOrders);
  const [passwordErrors, setPasswordErrors] = useState<string[]>([]);
  useEffect(() => { if (!message) return; const timer = setTimeout(() => setMessage(''), 5000); return () => clearTimeout(timer); }, [message]);
  function resetNotice() { setError(''); setMessage(''); setPasswordErrors([]); }
  async function save(event: FormEvent, password: boolean) {
    event.preventDefault(); if (pending) return; setError(''); setMessage(''); if (!password) setPasswordErrors([]);
    if (password) {
      const validation = [!passwords[0] ? 'Введіть поточний пароль.' : passwordErrors[0] || '', passwords[1].length < 8 ? 'Пароль має містити щонайменше 8 символів.' : new TextEncoder().encode(passwords[1]).length > 72 ? 'Пароль має містити не більше 72 байтів.' : passwords[1] === passwords[0] ? 'Новий пароль має відрізнятися від поточного.' : '', passwords[2] !== passwords[1] ? 'Паролі не збігаються. Повторіть новий пароль.' : ''];
      if (validation.some(Boolean)) { setPasswordErrors(validation); return; }
    }
    setPending(true);
    try {
      const response = await fetch(password ? '/api/profile/password' : '/api/profile', { method: password ? 'POST' : 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(password ? { currentPassword: passwords[0], newPassword: passwords[1], confirmation: passwords[2] } : { ...names, phone }) });
      const data = await response.json();
      if (!response.ok) { if (password && data.fields) setPasswordErrors([data.fields.currentPassword || '', data.fields.newPassword || '', data.fields.confirmation || '']); else setError(data.error || 'Не вдалося зберегти зміни.'); return; }
      if (password) { setPasswords(['', '', '']); setVisible([false, false, false]); setChangingPassword(false); setMessage('Пароль змінено'); }
      else { setProfile(data.user); useAuthStore.getState().setUser(data.user); setEditing(false); setMessage('Зміни збережено'); }
      router.refresh();
    } catch { setError('Немає зв’язку із сервером. Спробуйте ще раз.'); }
    finally { setPending(false); }
  }
  return <div className={styles.page}>
    <nav className={styles.breadcrumbs} aria-label="Навігаційний шлях"><Link href="/">Головна</Link> / Особистий кабінет{orders && ' / Мої замовлення'}{orders && requestDetails && ' / Заявка'}</nav>
    <h1>{orders ? orderDetails ? 'Деталі замовлення' : requestDetails ? 'Деталі заявки' : 'Мої замовлення' : 'Особистий кабінет'}</h1>
    <p className={styles.subtitle}>{orders ? orderDetails ? 'Уся інформація про товари, оплату та спосіб отримання.' : requestDetails ? 'Товари, прикріплені рецепти та результати їх перевірки.' : showEmptyOrders ? 'Тут з’являться ваші замовлення після оформлення.' : 'Заявки на перевірку рецепта, оформлені замовлення та статуси їх отримання.' : editing ? 'Оновіть контактні дані для наступних замовлень.' : 'Керуйте особистими даними та переглядайте свої замовлення.'}</p>
    {message && <div className={styles.toast} role="status"><span className={styles.toastIcon}><Check size={16} aria-hidden="true" /></span><span>{message}</span><button type="button" aria-label="Закрити сповіщення" onClick={() => setMessage('')}><X size={16} aria-hidden="true" /></button></div>}
    <div className={styles.columns}>
      <aside className={styles.sidebar} aria-label="Особистий кабінет">
        <div className={styles.identity}><strong>{profile.name || 'Мій акаунт'}</strong><span>{profile.email}</span></div>
        <button aria-current={!orders ? 'page' : undefined} onClick={() => { setOrders(false); router.push('/profile'); resetNotice(); }}><span className={styles.navIcon}><Image src="/images/account/profile.svg" alt="" width={22} height={22} /></span>Мій профіль</button>
        <button aria-current={orders ? 'page' : undefined} onClick={() => { setOrders(true); router.push('/profile?tab=orders'); resetNotice(); }}><Image src="/images/account/orders.svg" alt="" width={24} height={24} />Мої замовлення</button>
        {user.role === 'ADMIN' && <Link href="/admin">Адміністрування</Link>}
        <LogoutDialog><button type="button" className={styles.logout} disabled={pending}><Image src="/images/account/logout.svg" alt="" width={24} height={24} />Вийти з акаунта</button></LogoutDialog>
      </aside>
      <div className={styles.main}>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {orders ? children : <>
          <section className={styles.card} aria-labelledby="personal-title">
            <div className={styles.row}><h2 id="personal-title">{editing ? 'Редагування профілю' : 'Особисті дані'}</h2>{!editing && <button className={`${styles.secondary} ${styles.profileAction}`} onClick={() => { setNames(profileNames(profile)); setPhone(profile.phone || ''); setEditing(true); resetNotice(); }}>Редагувати</button>}</div>
            <form onSubmit={event => save(event, false)} className={styles.form}>
              <div className={`${styles.fields} ${editing ? styles.editingFields : ''}`}>
                {([{ key: 'firstName', label: 'Ім’я', complete: 'given-name' }, { key: 'lastName', label: 'Прізвище', complete: 'family-name' }] as const).map(field => <label key={field.key}>{field.label}{editing ? <input value={names[field.key]} onChange={e => setNames(value => ({ ...value, [field.key]: e.target.value }))} required maxLength={100} autoComplete={field.complete} disabled={pending} /> : <strong>{profileNames(profile)[field.key] || 'Не вказано'}</strong>}</label>)}
                <label>Електронна пошта{editing ? <span className={styles.lockedEmail}><input type="email" value={profile.email || ''} readOnly aria-readonly="true" autoComplete="email" /><Image src="/images/account/email-lock.svg" alt="" width={24} height={24} aria-hidden="true" /></span> : <strong>{profile.email || 'Не вказано'}</strong>}</label>
                <label>Номер телефону{editing ? <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+380 XX XXX XX XX" autoComplete="tel" disabled={pending} /> : <strong>{profile.phone || 'Не вказано'}</strong>}</label>
              </div>
              {editing && <div className={styles.passwordActions}><button className={styles.primary} disabled={pending}>Зберегти зміни</button><button type="button" className={styles.secondary} disabled={pending} onClick={() => { setEditing(false); resetNotice(); }}>Скасувати</button></div>}
            </form>
          </section>
          <section className={`${styles.card} ${changingPassword ? styles.securityEditing : styles.securityDefault}`} aria-labelledby="security-title"><h2 id="security-title">Пароль та безпека</h2>
            {changingPassword ? <form className={styles.form} noValidate onSubmit={e => save(e, true)}><p>Введіть поточний пароль та створіть новий.</p><div className={styles.passwordGrid}>{['Поточний пароль', 'Новий пароль', 'Підтвердіть новий пароль'].map((label, index) => <div key={label} className={styles.passwordLabel}><label htmlFor={`profile-password-${index}`}>{label}</label><span className={styles.passwordField}><input id={`profile-password-${index}`} aria-invalid={!!passwordErrors[index]} aria-describedby={[passwordErrors[index] ? `password-field-error-${index}` : '', index === 1 ? 'new-password-help' : ''].filter(Boolean).join(' ') || undefined} type={visible[index] ? 'text' : 'password'} placeholder={['Введіть поточний пароль', 'Придумайте новий пароль', 'Повторіть новий пароль'][index]} value={passwords[index]} autoComplete={index === 0 ? 'current-password' : 'new-password'} required minLength={index ? 8 : undefined} disabled={pending} onChange={e => { setPasswords(values => values.map((v, i) => i === index ? e.target.value : v)); setPasswordErrors(values => values.map((v, i) => i === index || (index === 1 && i === 2) ? '' : v)); setError(''); }} /><button type="button" disabled={pending} aria-label={`${visible[index] ? 'Приховати' : 'Показати'}: ${label}`} aria-pressed={visible[index]} onClick={() => setVisible(values => values.map((v, i) => i === index ? !v : v))}><Image src={visible[index] ? '/images/auth/eye-off.svg' : '/images/auth/eye.svg'} alt="" width={24} height={24} /></button></span>{passwordErrors[index] && <span className={styles.fieldError} id={`password-field-error-${index}`} role="alert">{passwordErrors[index]}</span>}{index === 1 && <span className={styles.passwordHint} id="new-password-help">Мінімум 8 символів</span>}</div>)}</div><div className={styles.passwordActions}><button className={styles.primary} disabled={pending || passwords.every(value => !value)}>Зберегти пароль</button><button className={styles.secondary} type="button" disabled={pending} onClick={() => { setChangingPassword(false); setPasswords(['', '', '']); setVisible([false, false, false]); resetNotice(); }}>Скасувати</button></div></form> : <div className={`${styles.row} ${styles.securitySummary}`}><div><strong>Пароль до акаунта</strong><p>Оновіть пароль для захисту вашого акаунта.</p></div><button className={`${styles.secondary} ${styles.profileAction}`} onClick={() => { setChangingPassword(true); resetNotice(); }}>Змінити пароль</button></div>}
          </section>
        </>}
      </div>
    </div>
  </div>;
}
