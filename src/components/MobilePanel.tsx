'use client';

import { useRef, type ReactNode } from 'react';
import { Dialog } from 'radix-ui';
import { X } from 'lucide-react';
import styles from './MobilePanel.module.css';

export function MobilePanel({ open, onOpenChange, title, children, footer, action, brand, sheet = false, closeAtEnd = false }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; children: ReactNode;
  footer?: ReactNode; action?: ReactNode; brand?: ReactNode; sheet?: boolean; closeAtEnd?: boolean;
}) {
  const returnFocus = useRef<HTMLElement | null>(null);
  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className={`${styles.backdrop} ${sheet ? styles.sheetBackdrop : ''}`} />
      <Dialog.Content className={`${styles.panel} ${sheet ? styles.sheet : styles.page}`} aria-describedby={undefined}
        onOpenAutoFocus={() => { returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; }}
        onCloseAutoFocus={event => { if (returnFocus.current?.isConnected) { event.preventDefault(); returnFocus.current.focus(); } }}>
        <div className={styles.heading}>
          {!sheet && !closeAtEnd && <Dialog.Close className={styles.close} aria-label={`Закрити: ${title}`}><X size={24} aria-hidden="true" /></Dialog.Close>}
          <Dialog.Title className={brand ? 'sr-only' : styles.title}>{title}</Dialog.Title>
          {brand}
          <div className={styles.action}>{action}{(sheet || closeAtEnd) && <Dialog.Close className={styles.close} aria-label={`Закрити: ${title}`}><X size={24} aria-hidden="true" /></Dialog.Close>}</div>
        </div>
        <div className={styles.body}>{children}</div>
        {footer && <div className={styles.footer}>{footer}</div>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
