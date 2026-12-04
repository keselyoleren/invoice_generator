// @vitest-environment jsdom
import { afterAll, describe, expect, it, vi } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { PROJECT_ID } from './setup';

// The real AuthProvider against the Auth emulator, so sign-up, sign-in and reset
// go through Firebase Auth itself (F2-09).
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const app = initializeApp({ projectId: PROJECT_ID, apiKey: 'demo-api-key' }, `auth-${Date.now()}`);
const auth = getAuth(app);
connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });

vi.mock('../../src/config/firebase', () => ({ auth, googleProvider: {}, db: {} }));

const { AuthProvider, useAuth } = await import('../../src/context/AuthContext');

type Ctx = ReturnType<typeof useAuth>;

/** Renders the provider; records every user it publishes. */
const renderAuth = () => {
  const ref: { current: Ctx | null } = { current: null };
  const published: { uid: string; displayName: string | null }[] = [];
  const Probe = () => {
    const ctx = useAuth();
    ref.current = ctx;
    if (ctx.user && published.at(-1)?.uid !== ctx.user.uid) {
      published.push({ uid: ctx.user.uid, displayName: ctx.user.displayName });
    }
    return null;
  };
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );
  return { ctx: () => ref.current as Ctx, published };
};

afterAll(async () => {
  await deleteApp(app);
});

describe('email accounts', () => {
  const email = `rina-${Date.now()}@toko.test`;
  const password = 'sandi-uji-123';

  it('signs up a new user, publishing them only with their name set', async () => {
    const { ctx, published } = renderAuth();
    await waitFor(() => expect(ctx()).not.toBeNull());

    await act(() => ctx().signUpWithEmail('Rina', email, password));
    await waitFor(() => expect(ctx().user?.email).toBe(email));
    // The workspace is created from the first user seen, so it must carry the name.
    expect(published).toEqual([{ uid: ctx().user!.uid, displayName: 'Rina' }]);
  });

  it('signs out and in again with the password', async () => {
    const { ctx } = renderAuth();
    await waitFor(() => expect(ctx()).not.toBeNull());
    await act(() => ctx().logout());
    await waitFor(() => expect(ctx().user).toBeNull());

    await expect(ctx().signInWithEmail(email, 'salah-salah')).rejects.toMatchObject({ code: expect.stringMatching(/auth\/(invalid-credential|wrong-password)/) });
    await act(() => ctx().signInWithEmail(` ${email} `, password));
    await waitFor(() => expect(ctx().user?.displayName).toBe('Rina'));
  });

  it('refuses a second account with the same email', async () => {
    const { ctx } = renderAuth();
    await waitFor(() => expect(ctx()).not.toBeNull());
    await act(() => ctx().logout());
    await expect(ctx().signUpWithEmail('Lain', email, password)).rejects.toMatchObject({ code: 'auth/email-already-in-use' });
  });

  it('sends a password reset email', async () => {
    const { ctx } = renderAuth();
    await waitFor(() => expect(ctx()).not.toBeNull());
    await expect(ctx().resetPassword(email)).resolves.toBeUndefined();

    const res = await fetch(`http://${authHost}/emulator/v1/projects/${PROJECT_ID}/oobCodes`);
    const { oobCodes } = (await res.json()) as { oobCodes: { email: string; requestType: string }[] };
    expect(oobCodes.some(c => c.email === email && c.requestType === 'PASSWORD_RESET')).toBe(true);
  });
});
