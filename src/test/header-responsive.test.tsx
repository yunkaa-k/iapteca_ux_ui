import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Header } from '@/components/Header';
import { useIsMobile } from '@/lib/useIsMobile';

vi.mock('next/navigation', () => ({ usePathname: () => '/' }));
let width = 900;
const listeners = new Set<() => void>();
function DefaultBreakpoint() {
  return <output data-testid="page-mobile">{String(useIsMobile())}</output>;
}
beforeEach(() => {
  width = 900;
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() { return width <= Number(query.match(/\d+/)?.[0]); },
    media: query,
    addEventListener: (_: string, callback: () => void) => listeners.add(callback),
    removeEventListener: (_: string, callback: () => void) => listeners.delete(callback),
  }));
});
afterEach(() => { cleanup(); listeners.clear(); vi.unstubAllGlobals(); });
function resize(value: number) {
  act(() => { width = value; for (const listener of listeners) listener(); });
}

describe('compact header breakpoint', () => {
  it('opens working navigation at tablet widths without switching page content to mobile', () => {
    render(<><Header /><DefaultBreakpoint /></>);
    expect(screen.getByTestId('page-mobile')).toHaveTextContent('false');
    const opener = screen.getByRole('button', { name: 'Відкрити меню' });
    fireEvent.click(opener);
    expect(opener).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('dialog', { name: 'Меню' });
    fireEvent.click(within(menu).getByRole('link', { name: /^Каталог$/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    resize(390);
    expect(screen.getByTestId('page-mobile')).toHaveTextContent('true');
  });

  it('closes the compact panel when returning to the desktop breakpoint', () => {
    render(<Header />);
    resize(960);
    fireEvent.click(screen.getByRole('button', { name: 'Відкрити меню' }));
    expect(screen.getByRole('dialog', { name: 'Меню' })).toBeInTheDocument();
    resize(961);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Відкрити меню' })).toHaveAttribute('aria-expanded', 'false');
  });
});
