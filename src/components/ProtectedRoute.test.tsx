import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';

const state = vi.hoisted(() => ({ user: null as null | { uid: string } }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: state.user, loading: false, logout: vi.fn() }) }));
vi.mock('../context/OrgContext', () => ({
  useOrg: () => ({ status: 'ready', retry: vi.fn(), error: null, organization: { onboardingCompletedAt: 1 }, role: 'owner' }),
}));

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>halaman login</p>} />
        <Route element={<ProtectedRoute guestHome={<p>landing</p>}><p>dashboard</p></ProtectedRoute>}>
          <Route index element={null} />
          <Route path="invoices" element={null} />
        </Route>
      </Routes>
    </MemoryRouter>
  );

describe('ProtectedRoute guest home', () => {
  it('shows the landing page to a visitor at the home address', () => {
    state.user = null;
    renderAt('/');
    expect(screen.getByText('landing')).toBeInTheDocument();
  });

  it('still sends a visitor on any other page to sign-in', () => {
    state.user = null;
    renderAt('/invoices');
    expect(screen.getByText('halaman login')).toBeInTheDocument();
  });

  it('gives a signed-in user the app at the home address', () => {
    state.user = { uid: 'u1' };
    renderAt('/');
    expect(screen.getByText('dashboard')).toBeInTheDocument();
  });
});
