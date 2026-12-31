import { ClipboardList, FileText, LayoutDashboard, Package, Settings, Users, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Active only on this exact path (for "/"). */
  end?: boolean;
  /**
   * Left out of the bottom navigation on phones, which has room for four
   * pages; reached from the account menu there instead.
   */
  desktopOnly?: boolean;
}

/**
 * Main menu, in order. Add a page here when it exists; menus for features
 * that are not built yet are left out rather than shown as "coming soon".
 */
export const MAIN_NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/invoices', label: 'Invoice', icon: FileText },
  { to: '/orders', label: 'Pesanan', icon: ClipboardList, desktopOnly: true },
  { to: '/customers', label: 'Pelanggan', icon: Users },
  { to: '/products', label: 'Produk', icon: Package, desktopOnly: true },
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
  products: '/products',
  orders: '/orders',
  settings: '/settings',
} as const;
