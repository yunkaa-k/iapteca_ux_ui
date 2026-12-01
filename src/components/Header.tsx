'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { LayoutGrid, FileText, Truck, Info, UserRound, Heart, CircleHelp, Phone, ChevronRight } from 'lucide-react';
import { MobilePanel } from './MobilePanel';
import { useIsMobile } from '@/lib/useIsMobile';
import { useAuthStore } from '@/lib/store/authStore';
import { useCartStore } from '@/lib/store/cartStore';
import styles from './Header.module.css';
import { useFavoritesStore } from '@/lib/store/favoritesStore';
import { useHydrated } from '@/lib/useHydrated';

export function Header() {
  const pathname = usePathname();
  const { user } = useAuthStore();
  const itemsCount = useCartStore((state) => state.items.reduce((total, item) => total + item.quantity, 0));
  const favoritesCount = useFavoritesStore((state) => state.items.length);
  const hydrated = useHydrated();
  const displayedCount = hydrated ? itemsCount : 0;
  const [menuOpen, setMenuOpen] = useState(false);
  const isCompact = useIsMobile(960);
  const menuGroups = [
    [{ href: '/catalog', label: 'Каталог', icon: LayoutGrid }, { href: '/prescription', label: 'Рецепт', icon: FileText }, { href: '/delivery', label: 'Доставка та оплата', icon: Truck }, { href: '/about', label: 'Про нас', icon: Info }],
    [{ href: user ? '/profile' : '/login', label: 'Особистий кабінет', icon: UserRound }, { href: '/favorites', label: 'Обране', icon: Heart }],
    [{ href: '/faq', label: 'Часті запитання', icon: CircleHelp }, { href: '/contacts', label: 'Контакти', icon: Phone }],
  ];
  const mobileCart = <Link href="/cart" className={styles.mobileCart} aria-label={`Кошик, товарів: ${displayedCount}`} onClick={() => setMenuOpen(false)}><Image src="/images/mobile/cart.svg" alt="" width={21.9342} height={21.9172} />{displayedCount > 0 && <span>{displayedCount}</span>}</Link>;

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.brandAndNav}>
          <button className={styles.mobileMenuButton} type="button" aria-label="Відкрити меню" aria-expanded={menuOpen && isCompact} onClick={() => setMenuOpen(true)}><Image src="/images/mobile/menu.svg" width={18} height={14} alt="" /></button>
          <Link href="/" className={styles.brand} aria-label="iApteca — на головну">
            <Image src="/images/home/brand-emblem.svg" alt="" width={30} height={30} aria-hidden="true" />
            <span>iApteca</span>
          </Link>

          <nav className={styles.navigation} aria-label="Головна навігація">
            <Link href="/catalog" aria-current={pathname === '/catalog' ? 'page' : undefined}>Каталог</Link>
            <Link href="/prescription" aria-current={pathname === '/prescription' ? 'page' : undefined}>Рецепт</Link>
            <Link href="/delivery" aria-current={pathname === '/delivery' ? 'page' : undefined}>Доставка</Link>
            <Link href="/about" aria-current={pathname === '/about' ? 'page' : undefined}>Про нас</Link>
          </nav>
        </div>

        <div className={styles.actions}>
          <Link className={styles.iconButton} href={user ? '/profile' : '/login'} aria-label={user ? 'Особистий кабінет' : 'Увійти або створити акаунт'}>
            <Image src="/images/home/profile.svg" alt="" width={28} height={28} aria-hidden="true" />
          </Link>

          <Link className={styles.iconButton} href="/favorites" aria-label={`Обране, товарів: ${hydrated ? favoritesCount : 0}`}>
            <Image src="/images/home/heart-header.svg" alt="" width={28} height={28} aria-hidden="true" />
          </Link>

          <Link href="/cart" className={styles.cartButton} aria-label={`Кошик, товарів: ${displayedCount}`}>
              <span className={styles.cartIcon} aria-hidden="true"><Image src="/images/home/cart-header-thin.svg" alt="" width={25.53} height={25.51} /></span>
              <span className={styles.mobileCartIcon} aria-hidden="true"><Image src="/images/mobile/cart.svg" alt="" width={21.9342} height={21.9172} /></span>
              <span>Кошик</span>
              {displayedCount > 0 && <span className={styles.cartCount} aria-hidden="true">{displayedCount}</span>}
          </Link>

          <button className={styles.languageButton} type="button" aria-label="Мова інтерфейсу: українська">
            <span>UA</span>
            <Image src="/images/home/language-chevron.svg" alt="" width={24} height={24} aria-hidden="true" />
          </button>
        </div>
      </div>
      <MobilePanel open={menuOpen && isCompact} onOpenChange={setMenuOpen} title="Меню" brand={<Link className={styles.brand} href="/" onClick={() => setMenuOpen(false)}><Image src="/images/home/brand-emblem.svg" alt="" width={30} height={30} /><span>iApteca</span></Link>} action={mobileCart}>
        <nav aria-label="Мобільна навігація" className={styles.mobileNavigation}>
          {menuGroups.map((group, index) => <div className={styles.menuGroup} key={index}>{group.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={() => setMenuOpen(false)}><Icon size={24} aria-hidden="true" /><span>{label}</span><ChevronRight size={20} aria-hidden="true" /></Link>)}</div>)}
          <div className={styles.menuLanguage}><span>Мова</span><span>UA</span></div>
        </nav>
      </MobilePanel>
    </header>
  );
}
