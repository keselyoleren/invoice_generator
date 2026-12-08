import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Login from './Login';

vi.mock('../config/firebase', () => ({ db: {}, auth: {} }));

const auth = {
  user: null,
  signInWithGoogle: vi.fn(),
  signInWithEmail: vi.fn(),
  signUpWithEmail: vi.fn(),
  resetPassword: vi.fn(),
};
vi.mock('../context/AuthContext', () => ({ useAuth: () => auth }));

const authError = (code: string) => Object.assign(new Error(code), { code });

const renderLogin = (path = '/login') => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Login />
    </MemoryRouter>
  );
  return userEvent.setup();
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('Login from a sign-up button', () => {
  it('opens on the sign-up form', () => {
    renderLogin('/login?daftar');
    expect(screen.getByLabelText('Nama')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Daftar dengan Google' })).toBeInTheDocument();
  });
});

describe('Login with email', () => {
  it('signs up a new user with name, email and password', async () => {
    const user = renderLogin();
    await user.click(screen.getByRole('button', { name: 'Daftar' }));
    await user.type(screen.getByLabelText('Nama'), 'Rina');
    await user.type(screen.getByLabelText('Email'), 'rina@toko.test');
    await user.type(screen.getByLabelText('Password'), 'rahasia123');
    await user.click(screen.getByRole('button', { name: 'Daftar' }));
    expect(auth.signUpWithEmail).toHaveBeenCalledWith('Rina', 'rina@toko.test', 'rahasia123');
  });

  it('asks for a password of at least 8 characters before signing up', async () => {
    const user = renderLogin();
    await user.click(screen.getByRole('button', { name: 'Daftar' }));
    await user.type(screen.getByLabelText('Nama'), 'Rina');
    await user.type(screen.getByLabelText('Email'), 'rina@toko.test');
    await user.type(screen.getByLabelText('Password'), 'pendek');
    await user.click(screen.getByRole('button', { name: 'Daftar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Password minimal 8 karakter.');
    expect(auth.signUpWithEmail).not.toHaveBeenCalled();
  });

  it('signs in and explains a failure', async () => {
    auth.signInWithEmail.mockRejectedValueOnce(authError('auth/invalid-credential'));
    const user = renderLogin();
    await user.type(screen.getByLabelText('Email'), 'rina@toko.test');
    await user.type(screen.getByLabelText('Password'), 'salah-salah');
    await user.click(screen.getByRole('button', { name: 'Masuk' }));
    expect(auth.signInWithEmail).toHaveBeenCalledWith('rina@toko.test', 'salah-salah');
    expect(await screen.findByRole('alert')).toHaveTextContent('Email atau password salah.');
  });

  it('sends a reset link without revealing whether the email exists', async () => {
    auth.resetPassword.mockRejectedValueOnce(authError('auth/user-not-found'));
    const user = renderLogin();
    await user.click(screen.getByRole('button', { name: 'Lupa password?' }));
    await user.type(screen.getByLabelText('Email'), 'siapa@toko.test');
    await user.click(screen.getByRole('button', { name: 'Kirim link reset' }));
    expect(auth.resetPassword).toHaveBeenCalledWith('siapa@toko.test');
    expect(await screen.findByRole('status')).toHaveTextContent('Jika siapa@toko.test terdaftar');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('Login with Google', () => {
  it('says nothing when the popup is closed, and explains other errors', async () => {
    auth.signInWithGoogle.mockRejectedValueOnce(authError('auth/popup-closed-by-user'));
    const user = renderLogin();
    await user.click(screen.getByRole('button', { name: 'Masuk dengan Google' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    auth.signInWithGoogle.mockRejectedValueOnce(authError('auth/popup-blocked'));
    await user.click(screen.getByRole('button', { name: 'Masuk dengan Google' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Popup login diblokir');
  });
});
