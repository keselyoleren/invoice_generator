import { FileText, LayoutDashboard, Settings, Users, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Active only on this exact path (for "/"). */
  end?: boolean;
}

/**
 * Main menu, in order. Add a page here when it exists; menus for features
 * that are not built yet are left out rather than shown as "coming soon".
 */
export const MAIN_NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/invoices', label: 'Invoice', icon: FileText },
  { to: '/customers', label: 'Pelanggan', icon: Users },
];

/** Shown apart from the main menu: at the bottom of the sidebar. */
export const SETTINGS_NAV: NavItem = { to: '/settings', label: 'Pengaturan', icon: Settings };

export const ROUTES = {
  dashboard: '/',
  invoices: '/invoices',
  newInvoice: '/invoices/new',
  invoice: (id: string) => `/invoices/${id}`,
  editInvoice: (id: string) => `/invoices/${id}/edit`,
  customers: '/customers',
  customer: (id: string) => `/customers/${id}`,
  settings: '/settings',
} as const;
