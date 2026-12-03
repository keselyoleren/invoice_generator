import { Navigate, useLocation } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOrg } from '../context/OrgContext';

interface ProtectedRouteProps {
    children: React.ReactNode;
}

const FullScreen = ({ children }: { children: React.ReactNode }) => (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">{children}</div>
);

const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
    const { user, loading, logout } = useAuth();
    const { status, retry, error, organization, role } = useOrg();
    const location = useLocation();
    const errorCode = (error as { code?: string } | null)?.code;

    if (loading) {
        return (
            <FullScreen>
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" role="status" aria-label="Memuat"></div>
            </FullScreen>
        );
    }

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    if (status === 'error') {
        return (
            <FullScreen>
                <div className="max-w-sm w-full bg-white rounded-2xl border border-gray-100 shadow-sm p-6 text-center" role="alert">
                    <div className="mx-auto w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
                        <AlertTriangle size={22} aria-hidden />
                    </div>
                    <h1 className="mt-4 text-base font-semibold text-gray-900">Workspace gagal dimuat</h1>
                    <p className="mt-1 text-sm text-gray-600">
                        {errorCode === 'permission-denied'
                            ? 'Akses ke data ditolak. Pastikan Firestore rules terbaru sudah di-deploy.'
                            : 'Periksa koneksi internet Anda, lalu coba lagi.'}
                    </p>
                    {errorCode && (
                        <p className="mt-2 text-xs font-mono text-gray-400">Kode: {errorCode}</p>
                    )}
                    <div className="mt-5 flex flex-col gap-2">
                        <button
                            type="button"
                            onClick={retry}
                            className="w-full px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition"
                        >
                            Coba lagi
                        </button>
                        <button
                            type="button"
                            onClick={() => logout()}
                            className="w-full px-4 py-2.5 rounded-xl text-sm font-medium text-gray-700 border border-gray-200 hover:bg-gray-50 transition"
                        >
                            Keluar
                        </button>
                    </div>
                </div>
            </FullScreen>
        );
    }

    if (status !== 'ready') {
        return (
            <FullScreen>
                <div className="flex flex-col items-center gap-3" role="status">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" aria-hidden></div>
                    <p className="text-sm text-gray-600">Menyiapkan workspace…</p>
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
