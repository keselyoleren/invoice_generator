import { FormEvent, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Alert, Button, Field, Input } from './ui';
import { useAuth } from '../context/AuthContext';
import { authErrorMessage } from '../utils/authErrors';

export type EmailAuthMode = 'signin' | 'signup' | 'reset';

const MIN_PASSWORD = 8;

const TITLES: Record<EmailAuthMode, string> = {
  signin: 'Masuk',
  signup: 'Daftar akun baru',
  reset: 'Reset password',
};

const SUBMIT: Record<EmailAuthMode, { idle: string; busy: string }> = {
  signin: { idle: 'Masuk', busy: 'Masuk…' },
  signup: { idle: 'Daftar', busy: 'Mendaftar…' },
  reset: { idle: 'Kirim link reset', busy: 'Mengirim…' },
};

interface EmailAuthFormProps {
  /** Disables the form while another sign-in (Google) is running. */
  disabled?: boolean;
  /** Reports whether this form is busy, so the page can disable other buttons. */
  onBusyChange?: (busy: boolean) => void;
  /** The form to open on: sign-up when a visitor came from a "Coba gratis" button. */
  initialMode?: 'signin' | 'signup';
}

/** Sign in, sign up and password reset with email and password. */
const EmailAuthForm = ({ disabled = false, onBusyChange, initialMode = 'signin' }: EmailAuthFormProps) => {
  const { signInWithEmail, signUpWithEmail, resetPassword } = useAuth();
  const [mode, setMode] = useState<EmailAuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const switchMode = (next: EmailAuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const validate = (): string | null => {
    if (mode === 'signup' && !name.trim()) return 'Masukkan nama Anda.';
    if (!email.trim()) return 'Masukkan email.';
    if (mode !== 'reset' && !password) return 'Masukkan password.';
    if (mode === 'signup' && password.length < MIN_PASSWORD) return `Password minimal ${MIN_PASSWORD} karakter.`;
    return null;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const invalid = validate();
    setError(invalid);
    setNotice(null);
    if (invalid) return;

    // Same message whether or not the email has an account, so it reveals nothing.
    const resetNotice = `Jika ${email.trim()} terdaftar, link untuk membuat password baru sudah dikirim. Periksa juga folder spam.`;

    setBusy(true);
    onBusyChange?.(true);
    try {
      if (mode === 'signin') await signInWithEmail(email, password);
      else if (mode === 'signup') await signUpWithEmail(name, email, password);
      else {
        await resetPassword(email);
        setNotice(resetNotice);
      }
    } catch (err) {
      // An unknown email is not reported for a reset either.
      if (mode === 'reset' && (err as { code?: string })?.code === 'auth/user-not-found') {
        setNotice(resetNotice);
      } else {
        setError(authErrorMessage(err));
      }
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  };

  const locked = busy || disabled;

  return (
    <form onSubmit={submit} noValidate className="space-y-3.5" aria-labelledby="email-auth-title">
      <h3 id="email-auth-title" className="text-sm font-semibold text-neutral-900">{TITLES[mode]}</h3>

      {mode === 'reset' && (
        <p className="text-xs text-neutral-600">Masukkan email akun Anda. Kami kirim link untuk membuat password baru.</p>
      )}

      {mode === 'signup' && (
        <Field label="Nama">
          <Input id="auth-name" type="text" autoComplete="name" value={name} onChange={e => setName(e.target.value)} disabled={locked} maxLength={200} />
        </Field>
      )}

      <Field label="Email">
        <Input
          id="auth-email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          disabled={locked}
          maxLength={320}
        />
      </Field>

      {mode !== 'reset' && (
        <Field
          label="Password"
          hint={mode === 'signup' ? `Minimal ${MIN_PASSWORD} karakter.` : undefined}
          labelAside={
            mode === 'signin' && (
              <button type="button" onClick={() => switchMode('reset')} className="text-xs font-medium text-primary-700 hover:underline">
                Lupa password?
              </button>
            )
          }
        >
          <Input
            id="auth-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            value={password}
            onChange={e => setPassword(e.target.value)}
            disabled={locked}
            trailing={
              <button
                type="button"
                onClick={() => setShowPassword(s => !s)}
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                aria-pressed={showPassword}
                className="flex h-full items-center px-3 text-neutral-500 hover:text-neutral-700"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            }
          />
        </Field>
      )}

      {error && <Alert tone="danger">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      <Button type="submit" size="lg" fullWidth loading={busy} disabled={disabled}>
        {busy ? SUBMIT[mode].busy : SUBMIT[mode].idle}
      </Button>

      <p className="text-center text-xs text-neutral-600">
        {mode === 'signin' && (
          <>Belum punya akun? <button type="button" onClick={() => switchMode('signup')} className="font-semibold text-primary-700 hover:underline">Daftar</button></>
        )}
        {mode === 'signup' && (
          <>Sudah punya akun? <button type="button" onClick={() => switchMode('signin')} className="font-semibold text-primary-700 hover:underline">Masuk</button></>
        )}
        {mode === 'reset' && (
          <button type="button" onClick={() => switchMode('signin')} className="font-semibold text-primary-700 hover:underline">Kembali ke halaman masuk</button>
        )}
      </p>
    </form>
  );
};

export default EmailAuthForm;
