'use client';
import Link from 'next/link';
import { toast } from 'sonner';
export const feedbackToastId = 'iapteca-product-feedback';
export function notifyCartAdded(name: string) {
  toast.success('Додано до кошика', { id: feedbackToastId, description: <><span>{name}</span><Link href="/cart">Перейти до кошика</Link></> });
}
export function notifyFavorite(name: string, wasSaved: boolean) {
  toast.success(wasSaved ? 'Вилучено з обраного' : 'Додано до обраного', { id: feedbackToastId, description: name });
}
