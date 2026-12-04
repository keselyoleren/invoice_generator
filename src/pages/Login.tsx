import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import EmulatorSignIn from '../components/EmulatorSignIn';
import EmailAuthForm from '../components/EmailAuthForm';
import { BrandMark } from '../components/BrandLogo';
import { BRAND } from '../config/brand';
import { authErrorMessage } from '../utils/authErrors';
import { Sparkles, ShieldCheck, Cloud, Loader2 } from 'lucide-react';

const Login = () => {
    const { user, signInWithGoogle } = useAuth();
    const navigate = useNavigate();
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
        <div className="min-h-screen bg-neutral-50 flex flex-col justify-center px-4 py-10 sm:px-6 lg:px-8 relative overflow-hidden">
            <div className="absolute inset-0 pointer-events-none opacity-40">
                <div className="absolute -top-24 -right-24 w-80 h-80 bg-primary-300 rounded-full blur-3xl"></div>
                <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-primary-300 rounded-full blur-3xl"></div>
            </div>

            <div className="relative sm:mx-auto sm:w-full sm:max-w-md">
                <div className="flex justify-center">
                    <BrandMark className="h-14 w-14 sm:h-16 sm:w-16 drop-shadow-md" />
                </div>
                <h2 className="mt-6 text-center text-2xl sm:text-3xl font-extrabold text-neutral-900">
                    {BRAND.name}
                </h2>
                <p className="mt-2 text-center text-sm text-neutral-600 px-4">
                    {BRAND.tagline}
                </p>
            </div>

            <div className="relative mt-8 sm:mx-auto sm:w-full sm:max-w-md">
                <div className="bg-white/80 backdrop-blur-sm py-7 px-5 sm:px-8 shadow-xl rounded-2xl border border-white/60">
                    <div className="space-y-5">
                        <button
                            type="button"
                            onClick={handleGoogle}
                            disabled={googleBusy || emailBusy}
                            className="w-full flex justify-center items-center gap-2.5 py-3 px-4 rounded-xl shadow-md text-sm font-semibold text-white bg-primary-700 hover:bg-primary-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-600 transition active:scale-[0.98] disabled:opacity-60"
                        >
                            {googleBusy ? (
                                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                            ) : (
                                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                    <path d="M12.545,10.239v3.821h5.445c-0.712,2.315-2.647,3.972-5.445,3.972c-3.332,0-6.033-2.701-6.033-6.032s2.701-6.032,6.033-6.032c1.498,0,2.866,0.549,3.921,1.453l2.814-2.814C17.503,2.988,15.139,2,12.545,2C7.021,2,2.543,6.477,2.543,12s4.478,10,10.002,10c8.396,0,10.249-7.85,9.426-11.748L12.545,10.239z" />
                                </svg>
                            )}
                            {googleBusy ? 'Menghubungkan ke Google…' : 'Masuk dengan Google'}
                        </button>
                        {googleError && (
                            <p role="alert" className="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">{googleError}</p>
                        )}

                        <div className="relative">
                            <div className="absolute inset-0 flex items-center">
                                <div className="w-full border-t border-neutral-200" />
                            </div>
                            <div className="relative flex justify-center text-xs">
                                <span className="px-3 bg-white/80 text-neutral-500 font-medium">atau dengan email</span>
                            </div>
                        </div>

                        <EmailAuthForm disabled={googleBusy} onBusyChange={setEmailBusy} />

                        <EmulatorSignIn />

                        <div className="relative">
                            <div className="absolute inset-0 flex items-center">
                                <div className="w-full border-t border-neutral-200" />
                            </div>
                            <div className="relative flex justify-center text-xs">
                                <span className="px-3 bg-white/80 text-neutral-500 font-medium">Kenapa masuk?</span>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-2.5">
                            <div className="flex items-start gap-3 p-3 rounded-xl bg-primary-50/70 border border-primary-100">
                                <div className="shrink-0 w-8 h-8 rounded-lg bg-primary-100 text-primary-800 flex items-center justify-center">
                                    <Cloud className="h-4 w-4" />
                                </div>
                                <div>
                                    <p className="text-xs font-semibold text-primary-950">Simpan di cloud</p>
                                    <p className="text-[11px] text-primary-800 leading-snug">Akses invoice dari perangkat apa pun, kapan saja.</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-3 p-3 rounded-xl bg-success-50/70 border border-success-100">
                                <div className="shrink-0 w-8 h-8 rounded-lg bg-success-100 text-success-700 flex items-center justify-center">
                                    <ShieldCheck className="h-4 w-4" />
                                </div>
                                <div>
                                    <p className="text-xs font-semibold text-success-900">Aman & Privat</p>
                                    <p className="text-[11px] text-success-700 leading-snug">Data terenkripsi dan hanya bisa diakses oleh Anda.</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-3 p-3 rounded-xl bg-warning-50/70 border border-warning-100">
                                <div className="shrink-0 w-8 h-8 rounded-lg bg-warning-100 text-warning-700 flex items-center justify-center">
                                    <Sparkles className="h-4 w-4" />
                                </div>
                                <div>
                                    <p className="text-xs font-semibold text-warning-900">Cepat & Profesional</p>
                                    <p className="text-[11px] text-warning-700 leading-snug">Berbagai template, PDF siap kirim dalam sekali klik.</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <p className="mt-5 text-center text-[11px] text-neutral-500">
                    Dengan masuk, Anda menyetujui ketentuan layanan kami.
                </p>
            </div>
        </div>
    );
};

export default Login;
