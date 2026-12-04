import { FileText, LayoutDashboard, Settings, type LucideIcon } from 'lucide-react';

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
];

/** Shown apart from the main menu: at the bottom of the sidebar. */
export const SETTINGS_NAV: NavItem = { to: '/settings', label: 'Pengaturan', icon: Settings };

export const ROUTES = {
  dashboard: '/',
  invoices: '/invoices',
  newInvoice: '/invoices/new',
  editInvoice: (id: string) => `/invoices/${id}/edit`,
  settings: '/settings',
} as const;
