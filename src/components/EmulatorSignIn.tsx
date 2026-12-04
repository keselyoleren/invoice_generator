import { useState } from 'react';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { auth } from '../config/firebase';

const enabled = import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';

/**
 * Development only: signs in with a demo account on the Auth emulator
 * (credentials in .env.emulator). Renders nothing outside emulator mode.
 */
const EmulatorSignIn = () => {
  const [busy, setBusy] = useState(false);
  if (!enabled) return null;

  const email = import.meta.env.VITE_EMULATOR_DEMO_EMAIL || 'demo@invoice.test';
  const password = import.meta.env.VITE_EMULATOR_DEMO_PASSWORD || 'demo-password';

  const signIn = async () => {
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: 'Demo' });
      await cred.user.reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={signIn}
      disabled={busy}
      data-testid="emulator-sign-in"
      className="w-full py-2.5 px-4 rounded-xl border border-dashed border-warning-400 bg-warning-50 text-sm font-semibold text-warning-800 hover:bg-warning-100 transition disabled:opacity-60"
    >
      {busy ? 'Masuk…' : 'Emulator: masuk sebagai akun demo'}
    </button>
  );
};

export default EmulatorSignIn;
