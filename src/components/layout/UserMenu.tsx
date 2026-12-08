import { useNavigate } from 'react-router-dom';
import { ChevronsUpDown, LogOut, Settings } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useOrg } from '../../context/OrgContext';
import { useToast } from '../../context/ToastContext';
import { Dropdown } from '../ui';
import { cn } from '../ui/cn';
import { MAIN_NAV, ROUTES } from '../../config/navigation';

const initials = (name: string) =>
  name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]!.toUpperCase())
    .join('') || '?';

export const Avatar = ({ name, photoURL, className }: { name: string; photoURL?: string | null; className?: string }) =>
  photoURL ? (
    <img src={photoURL} alt="" referrerPolicy="no-referrer" className={cn('h-8 w-8 shrink-0 rounded-full object-cover', className)} />
  ) : (
    <span
      aria-hidden="true"
      className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-bold text-primary-800', className)}
    >
      {initials(name)}
    </span>
  );

interface UserMenuProps {
  /** `full`: avatar, name and workspace (sidebar). `compact`: avatar only (mobile top bar). */
  variant?: 'full' | 'compact';
}

/** The signed-in user: who and which workspace, a link to settings, and sign out. */
const UserMenu = ({ variant = 'full' }: UserMenuProps) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { organization } = useOrg();
  const { showToast } = useToast();
  const name = user?.displayName || user?.email || 'Akun';

  const signOut = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      console.error('Failed to logout', error);
      showToast('Gagal keluar. Coba lagi.', 'error');
    }
  };

  const header = (
    <>
      <p className="truncate text-sm font-semibold text-neutral-900">{name}</p>
      {user?.email && user.email !== name && <p className="truncate text-xs text-neutral-500">{user.email}</p>}
    </>
  );

  return (
    <Dropdown
      label="Menu akun"
      align={variant === 'full' ? 'start' : 'end'}
      placement={variant === 'full' ? 'top' : 'bottom'}
      header={header}
      triggerClassName={
        variant === 'full'
          ? 'flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-neutral-100'
          : 'rounded-full p-0.5 hover:ring-2 hover:ring-neutral-200'
      }
      trigger={
        variant === 'full' ? (
          <>
            <Avatar name={name} photoURL={user?.photoURL} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-neutral-900">{name}</span>
              {organization?.name && <span className="block truncate text-xs text-neutral-500">{organization.name}</span>}
            </span>
            <ChevronsUpDown size={16} className="shrink-0 text-neutral-400" aria-hidden />
          </>
        ) : (
          <Avatar name={name} photoURL={user?.photoURL} />
        )
      }
      items={[
        // Pages the phone's bottom navigation has no room for.
        ...(variant === 'compact'
          ? MAIN_NAV.filter(item => item.desktopOnly).map(item => ({
              label: item.label,
              icon: <item.icon size={16} />,
              onSelect: () => navigate(item.to),
            }))
          : []),
        { label: 'Pengaturan workspace', icon: <Settings size={16} />, onSelect: () => navigate(ROUTES.settings) },
        { label: 'Keluar', icon: <LogOut size={16} />, onSelect: signOut, danger: true, separated: true },
      ]}
    />
  );
};

export default UserMenu;
