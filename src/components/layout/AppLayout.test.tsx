import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AppLayout from './AppLayout';

const logout = vi.fn().mockResolvedValue(undefined);
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { displayName: 'Andi Wijaya', email: 'andi@toko.test', photoURL: null }, logout }),
}));
vi.mock('../../context/OrgContext', () => ({ useOrg: () => ({ organization: { name: 'Toko Sinar' } }) }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<p>halaman dashboard</p>} />
          <Route path="invoices" element={<p>halaman invoice</p>} />
          <Route path="invoices/new" element={<p>halaman buat</p>} />
          <Route path="settings" element={<p>halaman pengaturan</p>} />
        </Route>
        <Route path="/login" element={<p>halaman login</p>} />
      </Routes>
    </MemoryRouter>
  );

describe('AppLayout', () => {
  it('marks the current page in the sidebar and the bottom navigation', () => {
    renderAt('/invoices');
    expect(screen.getByText('halaman invoice')).toBeInTheDocument();
    const navs = screen.getAllByRole('navigation', { name: 'Menu utama' });
    expect(navs).toHaveLength(2);
    for (const nav of navs) {
      expect(within(nav).getByRole('link', { name: 'Invoice' })).toHaveAttribute('aria-current', 'page');
      expect(within(nav).getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
    }
  });

  it('navigates between pages', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(within(screen.getAllByRole('navigation', { name: 'Menu utama' })[0]).getByRole('link', { name: 'Invoice' }));
    expect(screen.getByText('halaman invoice')).toBeInTheDocument();
  });

  it('lists products in the sidebar and, on phones, in the account menu', async () => {
    const user = userEvent.setup();
    renderAt('/');
    const [sidebar, bottom] = screen.getAllByRole('navigation', { name: 'Menu utama' });
    expect(within(sidebar).getByRole('link', { name: 'Produk' })).toHaveAttribute('href', '/products');
    expect(within(bottom).queryByRole('link', { name: 'Produk' })).not.toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Menu akun' })[1]);
    expect(await screen.findByRole('menuitem', { name: 'Produk' })).toBeInTheDocument();
  });

  it('hides the bottom navigation in the invoice editor', () => {
    renderAt('/invoices/new');
    expect(screen.getAllByRole('navigation', { name: 'Menu utama' })).toHaveLength(1);
  });

  it('signs out from the account menu', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getAllByRole('button', { name: 'Menu akun' })[0]);
    expect(await screen.findByRole('menu')).toHaveTextContent('andi@toko.test');
    await user.click(screen.getByRole('menuitem', { name: 'Keluar' }));
    expect(logout).toHaveBeenCalled();
    expect(await screen.findByText('halaman login')).toBeInTheDocument();
  });
});
