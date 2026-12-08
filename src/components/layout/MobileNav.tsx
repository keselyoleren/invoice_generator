import { Link, NavLink } from 'react-router-dom';
import { Plus } from 'lucide-react';
import BrandLogo from '../BrandLogo';
import { cn } from '../ui/cn';
import { MAIN_NAV, NavItem, ROUTES, SETTINGS_NAV } from '../../config/navigation';
import UserMenu from './UserMenu';

/** Top bar on phones and tablets: logo and the account menu. */
export const MobileTopBar = () => (
  <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-neutral-200 bg-white/95 px-4 backdrop-blur lg:hidden">
    <Link to={ROUTES.dashboard} aria-label="Dashboard" className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600">
      <BrandLogo className="text-base" markClassName="h-7 w-7" />
    </Link>
    <UserMenu variant="compact" />
  </header>
);

const TabLink = ({ item }: { item: NavItem }) => (
  <NavLink
    to={item.to}
    end={item.end}
    className={({ isActive }) =>
      cn(
        'flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium',
        'focus:outline-none focus-visible:bg-neutral-100',
        isActive ? 'text-primary-700' : 'text-neutral-500'
      )
    }
  >
    <item.icon size={20} aria-hidden />
    {item.label}
  </NavLink>
);

/** Bottom navigation on phones and tablets, with "new invoice" in the middle. */
export const BottomNav = () => {
  const main = MAIN_NAV.filter(item => !item.desktopOnly);
  const half = Math.ceil(main.length / 2);
  const tabs = [...main, SETTINGS_NAV];
  return (
    <nav
      aria-label="Menu utama"
      className="fixed inset-x-0 bottom-0 z-30 flex min-h-[4rem] items-stretch border-t border-neutral-200 bg-white pb-safe lg:hidden"
    >
      {tabs.slice(0, half).map(item => (
        <TabLink key={item.to} item={item} />
      ))}
      <div className="flex flex-1 items-center justify-center">
        <Link
          to={ROUTES.newInvoice}
          aria-label="Invoice baru"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-700 text-white shadow-md transition hover:bg-primary-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 active:scale-95"
        >
          <Plus size={22} aria-hidden />
        </Link>
      </div>
      {tabs.slice(half).map(item => (
        <TabLink key={item.to} item={item} />
      ))}
    </nav>
  );
};
