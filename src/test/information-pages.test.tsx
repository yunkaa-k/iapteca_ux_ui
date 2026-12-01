import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FaqPage } from '@/components/FaqPage';
import ContactsPage from '@/app/contacts/page';
import DeliveryPage from '@/app/delivery/page';

afterEach(cleanup);

describe('information page navigation', () => {
  it('keeps FAQ disclosure controls working alongside the contact recovery action', () => {
    render(<FaqPage />);
    const question = screen.getByRole('button', { name: /Як оформити замовлення/ });
    expect(question).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(question);
    expect(question).toHaveAttribute('aria-expanded', 'false');
    const prescription = screen.getByRole('button', { name: /Як придбати рецептурний препарат/ });
    fireEvent.click(prescription);
    expect(screen.getByRole('region', { name: /Як придбати рецептурний препарат/ })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Контакти' })).toHaveAttribute('href', '/contacts');
  });
  it('links contact help back to FAQ', () => {
    render(<ContactsPage />);
    expect(screen.getByRole('link', { name: 'Часті запитання' })).toHaveAttribute('href', '/faq');
    expect(screen.getByRole('heading', { name: 'Зв’язок з нами' })).toBeInTheDocument();
  });
  it('describes courier pricing as address-dependent in the delivery information card', () => {
    render(<DeliveryPage />);
    expect(screen.getByText('Залежно від адреси')).toBeInTheDocument();
    expect(screen.getByText('Безкоштовно')).toBeInTheDocument();
    expect(screen.queryByText('59 грн')).not.toBeInTheDocument();
  });
});
