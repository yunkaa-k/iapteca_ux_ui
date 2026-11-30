'use client';
import { useEffect, useState } from 'react';
import { useCheckoutStore, type OrderReceipt } from './store/checkoutStore';
import { useAuthStore } from './store/authStore';
import { useHydrated } from './useHydrated';

export function useOrderReceipt(id?: string) {
  const cached = useCheckoutStore(state => id ? state.receipts[id] : undefined);
  const owner = useAuthStore(state => state.user?._id);
  const hydrated = useHydrated();
  const [result, setResult] = useState<{ id?: string; owner?: string; receipt?: OrderReceipt; error?: string }>();
  const token = cached?.guestPaymentToken;
  useEffect(() => {
    if (!hydrated || !id) return;
    const controller = new AbortController();
    let sequence = 0;
    async function refresh() {
      const current = ++sequence;
      try {
        const response = await fetch('/api/orders/' + encodeURIComponent(id!), {
          cache: 'no-store', signal: controller.signal,
          headers: token ? { Authorization: 'Bearer ' + token } : {},
        });
        const data = await response.json();
        if (controller.signal.aborted || current !== sequence) return;
        if (!response.ok || data.id !== id) { setResult({ id, owner, error: data.error || 'Замовлення недоступне.' }); return; }
        const receipt = { ...data, ...(token ? { guestPaymentToken: token } : {}) } as OrderReceipt;
        useCheckoutStore.setState(state => ({ receipts: { ...state.receipts, [id!]: receipt } }));
        setResult({ id, owner, receipt });
      } catch {
        if (!controller.signal.aborted && current === sequence) setResult({ id, owner, error: 'Не вдалося завантажити замовлення. Спробуйте ще раз.' });
      }
    }
    void refresh();
    const visible = () => { if (document.visibilityState === 'visible') void refresh(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', visible);
    return () => { controller.abort(); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', visible); };
  }, [id, token, owner, hydrated]);
  const current = result?.id === id && result?.owner === owner ? result : undefined;
  return { receipt: current?.receipt ? cached : undefined, error: current?.error, loading: !!id && (!hydrated || !current) };
}
