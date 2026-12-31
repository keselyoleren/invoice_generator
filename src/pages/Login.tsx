import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import EmulatorSignIn from '../components/EmulatorSignIn';
import EmailAuthForm from '../components/EmailAuthForm';
import { BrandMark } from '../components/BrandLogo';
import { BRAND } from '../config/brand';
import { authErrorMessage } from '../utils/authErrors';
import { Sparkles, ShieldCheck, Cloud } from 'lucide-react';
import { Alert, Button, Card, Divider } from '../components/ui';

const BENEFITS = [
    { icon: Cloud, title: 'Simpan di cloud', text: 'Akses invoice dari perangkat apa pun, kapan saja.' },
    { icon: ShieldCheck, title: 'Aman & privat', text: 'Data terenkripsi dan hanya bisa diakses oleh Anda.' },
    { icon: Sparkles, title: 'Cepat & profesional', text: 'Berbagai template, PDF siap kirim dalam sekali klik.' },
];

const GoogleIcon = () => (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12.545,10.239v3.821h5.445c-0.712,2.315-2.647,3.972-5.445,3.972c-3.332,0-6.033-2.701-6.033-6.032s2.701-6.032,6.033-6.032c1.498,0,2.866,0.549,3.921,1.453l2.814-2.814C17.503,2.988,15.139,2,12.545,2C7.021,2,2.543,6.477,2.543,12s4.478,10,10.002,10c8.396,0,10.249-7.85,9.426-11.748L12.545,10.239z" />
    </svg>
);

const Login = () => {
    const { user, signInWithGoogle } = useAuth();
    const navigate = useNavigate();
    // Visitors from the landing page's sign-up buttons arrive with ?daftar.
    const signingUp = useSearchParams()[0].has('daftar');
    const [googleBusy, setGoogleBusy] = useState(false);
    const [googleError, setGoogleError] = useState<string | null>(null);
    const [emailBusy, setEmailBusy] = useState(false);

    const handleGoogle = async () => {
        setGoogleError(null);
        setGoogleBusy(true);
        try {
            await signInWithGoogle();
        } catch (error) {
            console.error('Google sign-in failed', error);
            setGoogleError(authErrorMessage(error));
        } finally {
            setGoogleBusy(false);
        }
    };

    useEffect(() => {
        if (user) {
            navigate('/');
        }
    }, [user, navigate]);

    return (
        <div className="min-h-screen bg-neutral-50 flex flex-col justify-center px-4 py-10 sm:px-6 lg:px-8">
            <div className="sm:mx-auto sm:w-full sm:max-w-md">
                <Link to="/" className="mb-6 inline-flex items-center gap-1 text-sm font-medium text-neutral-500 hover:text-neutral-800">
                    ← Kembali ke beranda
                </Link>
                <div className="flex justify-center">
                    <BrandMark className="h-14 w-14 sm:h-16 sm:w-16" />
                </div>
                <h1 className="mt-5 text-center text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">
                    {BRAND.name}
                </h1>
                <p className="mt-2 text-center text-sm text-neutral-600 px-4">{BRAND.tagline}</p>
            </div>

            <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
                <Card className="space-y-5 py-7 sm:px-8 shadow-lg">
                    <Button
                        size="lg"
                        fullWidth
                        onClick={handleGoogle}
                        loading={googleBusy}
                        disabled={emailBusy}
                        icon={<GoogleIcon />}
                    >
                        {googleBusy ? 'Menghubungkan ke Google…' : signingUp ? 'Daftar dengan Google' : 'Masuk dengan Google'}
                    </Button>
                    {googleError && <Alert tone="danger">{googleError}</Alert>}

                    <Divider label="atau dengan email" />

                    <EmailAuthForm disabled={googleBusy} onBusyChange={setEmailBusy} initialMode={signingUp ? 'signup' : 'signin'} />

                    <EmulatorSignIn />

                    <Divider label="Kenapa masuk?" />

                    <ul className="space-y-2.5">
                        {BENEFITS.map(({ icon: Icon, title, text }) => (
                            <li key={title} className="flex items-start gap-3 rounded-xl border border-neutral-100 bg-neutral-50 p-3">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700" aria-hidden="true">
                                    <Icon className="h-4 w-4" />
                                </span>
                                <span>
                                    <span className="block text-xs font-semibold text-neutral-900">{title}</span>
                                    <span className="block text-[11px] leading-snug text-neutral-600">{text}</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                </Card>

                <p className="mt-5 text-center text-[11px] text-neutral-500">
                    Dengan masuk, Anda menyetujui ketentuan layanan kami.
                </p>
            </div>
        </div>
    );
};

export default Login;
