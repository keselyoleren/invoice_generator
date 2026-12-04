import { describe, expect, it } from 'vitest';
import { authErrorMessage } from './authErrors';

describe('authErrorMessage', () => {
  it('explains common errors in Indonesian', () => {
    expect(authErrorMessage({ code: 'auth/invalid-credential' })).toBe('Email atau password salah.');
    expect(authErrorMessage({ code: 'auth/email-already-in-use' })).toMatch(/sudah terdaftar/);
    expect(authErrorMessage({ code: 'auth/too-many-requests' })).toMatch(/Terlalu banyak/);
  });

  it('stays silent when the user closed the Google popup', () => {
    expect(authErrorMessage({ code: 'auth/popup-closed-by-user' })).toBeNull();
  });

  it('falls back to a general message', () => {
    expect(authErrorMessage(new Error('boom'))).toBe('Terjadi kesalahan. Silakan coba lagi.');
    expect(authErrorMessage(null)).toBe('Terjadi kesalahan. Silakan coba lagi.');
  });
});
