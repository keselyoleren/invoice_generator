import { NavLink } from 'react-router-dom';
import { Plus } from 'lucide-react';
import BrandLogo from '../BrandLogo';
import { ButtonLink } from '../ui';
import { cn } from '../ui/cn';
import { MAIN_NAV, NavItem, ROUTES, SETTINGS_NAV } from '../../config/navigation';
import UserMenu from './UserMenu';

const SidebarLink = ({ item }: { item: NavItem }) => (
  <NavLink
    to={item.to}
    end={item.end}
    className={({ isActive }) =>
      cn(
        'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
        isActive ? 'bg-primary-50 text-primary-800' : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
      )
    }
  >
    {({ isActive }) => (
      <>
        <item.icon size={18} aria-hidden className={isActive ? 'text-primary-700' : 'text-neutral-400'} />
        {item.label}
      </>
    )}
  </NavLink>
);

/** Desktop navigation (lg and up). */
const Sidebar = () => (
  <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-neutral-200 bg-white lg:flex">
    <div className="flex h-16 items-center px-5">
      <BrandLogo className="text-lg" markClassName="h-8 w-8" />
    </div>
    <div className="px-3 pb-2">
      <ButtonLink to={ROUTES.newInvoice} fullWidth icon={<Plus size={16} />}>
        Invoice Baru
      </ButtonLink>
    </div>
    <nav aria-label="Menu utama" className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
      {MAIN_NAV.map(item => (
        <SidebarLink key={item.to} item={item} />
      ))}
    </nav>
    <div className="space-y-1 border-t border-neutral-100 p-3">
      <nav aria-label="Pengaturan">
        <SidebarLink item={SETTINGS_NAV} />
      </nav>
      <UserMenu />
    </div>
  </aside>
);

export default Sidebar;
