import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import { feedbackToastId, notifyCartAdded, notifyFavorite } from '@/components/ProductFeedback';

afterEach(() => { act(() => { toast.dismiss(feedbackToastId); }); cleanup(); });

describe('product feedback replacement', () => {
  it('replaces cart and favorite messages with the most recent action', async () => {
    render(<Toaster />);
    act(() => { notifyCartAdded('Нурофен 200 мг №24'); });
    expect(await screen.findByText('Нурофен 200 мг №24')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Перейти до кошика' })).toHaveAttribute('href', '/cart');

    act(() => {
      notifyFavorite('Парацетамол 500 мг №10', false);
      notifyCartAdded('Ібупрофен-Дарниця №20');
      notifyFavorite('Парацетамол 500 мг №10', true);
    });
    expect(await screen.findByText('Вилучено з обраного')).toBeInTheDocument();
    expect(screen.getByText('Парацетамол 500 мг №10')).toBeInTheDocument();
    await waitFor(() => expect(document.querySelectorAll('[data-sonner-toast]')).toHaveLength(1));
    expect(screen.queryByText('Нурофен 200 мг №24')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Перейти до кошика' })).not.toBeInTheDocument();
    expect(document.querySelector('[data-sonner-theme]')).toHaveAttribute('data-sonner-theme', 'light');
  });
});
