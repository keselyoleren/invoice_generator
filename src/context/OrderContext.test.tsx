import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrderProvider } from './OrderContext';
import { useOrders } from './orders';
import { GoogleSheetsError } from '../services/googleSheets';
import type { ReadOrders } from '../utils/sheetOrders';
import type { SheetOrder } from '../types/order';

vi.mock('../config/firebase', () => ({ db: {}, auth: {} }));
const showToast = vi.fn();
vi.mock('./ToastContext', () => ({ useToast: () => ({ showToast }) }));
const user = { uid: 'u1' };
vi.mock('./AuthContext', () => ({ useAuth: () => ({ user }) }));
const org = { orgId: 'org1', organization: { id: 'org1', name: 'Toko' }, role: 'staff' };
vi.mock('./OrgContext', () => ({ useOrg: () => org }));
const customers = { customers: [], loading: false };
vi.mock('./customers', () => ({ useCustomers: () => customers }));
const products = { products: [], loading: false };
vi.mock('./products', () => ({ useProducts: () => products }));

const sheet = { spreadsheetId: 'abc', tab: 'Pesanan', columns: {}, acceptedStatus: '' };
vi.mock('firebase/firestore', () => ({
  doc: (_: unknown, path: string) => path,
  collection: (_: unknown, path: string) => path,
  query: (path: string) => path,
  orderBy: vi.fn(),
  onSnapshot: (path: string, next: (snap: unknown) => void) => {
    next(path.endsWith('orderSheet') ? { exists: () => true, data: () => sheet } : { docs: [] });
    return () => {};
  },
}));

const mocks = vi.hoisted(() => ({ hasAccess: true, readRows: vi.fn(), requestGoogleAccess: vi.fn(), readOrders: vi.fn(), importOrder: vi.fn() }));
vi.mock('../services/googleSheets', async original => ({
  ...(await original<object>()),
  hasGoogleAccess: () => mocks.hasAccess,
  readRows: mocks.readRows,
  requestGoogleAccess: mocks.requestGoogleAccess,
}));
vi.mock('../utils/sheetOrders', async original => ({ ...(await original<object>()), readOrders: mocks.readOrders }));
vi.mock('../services/orders', async original => ({ ...(await original<object>()), importOrder: mocks.importOrder }));

const order = (group: string, quantity = 1): SheetOrder => ({
  groupId: group.repeat(32), date: '2026-12-31', customer: { name: group, phone: '', email: '', address: '' },
  items: [{ description: 'Mug', quantity, price: 80_000, tax: 0 }],
});
const found = (...orders: SheetOrder[]): ReadOrders => ({ orders, problems: [], missingColumns: [] });

const Probe = () => {
  const { check, error, hasAccess } = useOrders();
  return (
    <>
      <button onClick={check}>cek</button>
      <p>{hasAccess ? 'tersambung' : 'terputus'}</p>
      <p>{error}</p>
    </>
  );
};
const show = () => render(<OrderProvider><Probe /></OrderProvider>);
const later = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.clearAllMocks();
  mocks.hasAccess = true;
  org.role = 'staff';
  mocks.readRows.mockResolvedValue([]);
  mocks.readOrders.mockResolvedValue(found());
  mocks.importOrder.mockResolvedValue({ invoiceId: 'i', invoiceNumber: 'INV/1' });
});
afterEach(() => vi.useRealTimers());

describe('OrderProvider', () => {
  it('makes drafts of new orders by itself, every minute, once their rows are settled', async () => {
    show();
    await later(0);
    expect(mocks.readRows).toHaveBeenCalledTimes(1);
    expect(mocks.importOrder).not.toHaveBeenCalled();

    // b is still being written: its second reading has more.
    mocks.readOrders.mockResolvedValueOnce(found(order('a'), order('b'))).mockResolvedValueOnce(found(order('a'), order('b', 2)));
    await later(60_000);
    await later(5_000);
    expect(mocks.importOrder.mock.calls.map(c => [c[3].customer.name, c[4]])).toEqual([['a', `${'a'.repeat(32)}-1`]]);
    expect(showToast).toHaveBeenCalledWith('1 draf invoice dibuat dari pesanan baru', 'success');
  });

  it('waits for a click when Google access is missing, then checks', async () => {
    mocks.hasAccess = false;
    mocks.requestGoogleAccess.mockImplementation(async () => { mocks.hasAccess = true; });
    show();
    await later(120_000);
    expect(mocks.readRows).not.toHaveBeenCalled();
    act(() => screen.getByRole('button', { name: 'cek' }).click());
    await waitFor(() => expect(mocks.readRows).toHaveBeenCalledTimes(1));
    expect(screen.getByText('tersambung')).toBeInTheDocument();
  });

  it('says why a check failed and stops when access has ended', async () => {
    mocks.readRows.mockImplementation(async () => {
      mocks.hasAccess = false;
      throw new GoogleSheetsError('expired', 'Sambungkan lagi ke Google.');
    });
    show();
    expect(await screen.findByText('Sambungkan lagi ke Google.')).toBeInTheDocument();
    expect(screen.getByText('terputus')).toBeInTheDocument();
    await later(180_000);
    expect(mocks.readRows).toHaveBeenCalledTimes(1);
  });

  it('never imports for a viewer', async () => {
    org.role = 'viewer';
    show();
    await later(120_000);
    expect(mocks.readRows).not.toHaveBeenCalled();
  });
});
