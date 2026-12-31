import { Navigate, useLocation } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button, Card, Spinner } from './ui';
import { useOrg } from '../context/OrgContext';

interface ProtectedRouteProps {
    children: React.ReactNode;
    /** Shown instead of the sign-in page to visitors at the home address: the landing page. */
    guestHome?: React.ReactNode;
}

const FullScreen = ({ children }: { children: React.ReactNode }) => (
    <div className="min-h-screen flex items-center justify-center bg-neutral-50 px-4">{children}</div>
);

const ProtectedRoute = ({ children, guestHome }: ProtectedRouteProps) => {
    const { user, loading, logout } = useAuth();
    const { status, retry, error, organization, role } = useOrg();
    const location = useLocation();
    const errorCode = (error as { code?: string } | null)?.code;

    if (loading) {
        return (
            <FullScreen>
                <Spinner className="h-10 w-10 text-primary-700" label="Memuat" />
            </FullScreen>
        );
    }

    if (!user) {
        if (guestHome && location.pathname === '/') return <>{guestHome}</>;
        return <Navigate to="/login" replace />;
    }

    if (status === 'error') {
        return (
            <FullScreen>
                <Card className="max-w-sm w-full text-center" role="alert">
                    <div className="mx-auto w-12 h-12 rounded-full bg-danger-50 text-danger-600 flex items-center justify-center">
                        <AlertTriangle size={22} aria-hidden />
                    </div>
                    <h1 className="mt-4 text-base font-semibold text-neutral-900">Workspace gagal dimuat</h1>
                    <p className="mt-1 text-sm text-neutral-600">
                        {errorCode === 'permission-denied'
                            ? 'Akses ke data ditolak. Pastikan Firestore rules terbaru sudah di-deploy.'
                            : 'Periksa koneksi internet Anda, lalu coba lagi.'}
                    </p>
                    {errorCode && (
                        <p className="mt-2 text-xs font-mono text-neutral-400">Kode: {errorCode}</p>
                    )}
                    <div className="mt-5 flex flex-col gap-2">
                        <Button fullWidth onClick={retry}>Coba lagi</Button>
                        <Button fullWidth variant="secondary" onClick={() => logout()}>Keluar</Button>
                    </div>
                </Card>
            </FullScreen>
        );
    }

    if (status !== 'ready') {
        return (
            <FullScreen>
                <div className="flex flex-col items-center gap-3" role="status">
                    <Spinner className="h-10 w-10 text-primary-700" />
                    <p className="text-sm text-neutral-600">Menyiapkan workspace…</p>
                </div>
            </FullScreen>
        );
    }

    // Owners and admins set up the business profile once before using the app.
    const needsOnboarding = !!organization && !organization.onboardingCompletedAt && (role === 'owner' || role === 'admin');
    const onOnboarding = location.pathname === '/onboarding';
    if (needsOnboarding && !onOnboarding) {
        return <Navigate to="/onboarding" replace />;
    }
    if (!needsOnboarding && onOnboarding) {
        return <Navigate to="/" replace />;
    }

    return <>{children}</>;
};

export default ProtectedRoute;
