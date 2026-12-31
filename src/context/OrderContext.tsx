import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { useOrg } from './OrgContext';
import { useCustomers } from './customers';
import { useProducts } from './products';
import { useToast } from './ToastContext';
import { paths } from '../services/workspace';
import * as service from '../services/orders';
import { forgetGoogleAccess, googleSheetsConfigured, GoogleSheetsError, hasGoogleAccess, readRows, requestGoogleAccess } from '../services/googleSheets';
import { readOrders, sameOrder } from '../utils/sheetOrders';
import { ROLES_THAT_CAN_EDIT } from '../types/organization';
import type { OrderImport, OrderProblem, OrderSheet, SheetOrder } from '../types/order';
import { OrderContext, type OrderContextType } from './orders';

const CHECK_EVERY_MS = 60_000;
/** An order whose rows are still being written looks different a moment later; it then waits for the next check. */
const SETTLE_MS = 4_000;
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Orders from the workspace's connected Google Sheet. While the app is open and
 * Google access is valid, the sheet is read every minute and each new order
 * becomes a draft invoice.
 */
export const OrderProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const { orgId, organization, role } = useOrg();
  const { customers, loading: customersLoading } = useCustomers();
  const { products, loading: productsLoading } = useProducts();
  const { showToast } = useToast();
  const uid = user?.uid ?? null;
  const canImport = !!role && ROLES_THAT_CAN_EDIT.includes(role);

  const [sheet, setSheet] = useState<OrderSheet | null | undefined>(undefined);
  const [imports, setImports] = useState<OrderImport[] | undefined>(undefined);
  const [problems, setProblems] = useState<OrderProblem[]>([]);
  const [hasAccess, setHasAccess] = useState(false);
  const [checking, setChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSheet(undefined);
    setImports(undefined);
    setProblems([]);
    setError(null);
    setLastCheckedAt(null);
    setHasAccess(!!uid && hasGoogleAccess(uid));
    if (!uid) forgetGoogleAccess();
    if (!orgId) return;
    const fail = (e: Error) => console.error('Error fetching orders:', e);
    const unsubscribe = [
      onSnapshot(doc(db, paths.orderSheet(orgId)), snap => setSheet(snap.exists() ? (snap.data() as OrderSheet) : null), e => {
        fail(e);
        setSheet(null);
      }),
      onSnapshot(
        query(collection(db, paths.orderImports(orgId)), orderBy('createdAt', 'desc')),
        snap => setImports(snap.docs.map(d => ({ id: d.id, ...d.data() }) as OrderImport)),
        e => {
          // Without this list handled orders cannot be told apart, so nothing is imported (see ready).
          fail(e);
          setImports(undefined);
        }
      ),
    ];
    return () => unsubscribe.forEach(stop => stop());
  }, [orgId, uid]);

  const ready = !!(uid && orgId && organization && canImport && imports && !customersLoading && !productsLoading);
  // What a check in progress reads after waiting: the current values, not those of when it started.
  const latest = useRef({ organization, customers, products, imports, sheet });
  latest.current = { organization, customers, products, imports, sheet };
  const busy = useRef(false);

  /** Drafts for `chosen`, one by one so their numbers follow the sheet's order. Returns how many were made. */
  const process = useCallback(
    async (chosen: SheetOrder[], skipped: SheetOrder[] = []) => {
      const { organization, customers, imports } = latest.current;
      if (!orgId || !uid || !organization || !imports) return 0;
      const handled: Pick<OrderImport, 'id'>[] = [...imports];
      const known = [...customers];
      for (const order of skipped) {
        const id = service.orderImportId(order, handled);
        await service.skipOrder(db, orgId, uid, order, id);
        handled.push({ id });
      }
      let made = 0;
      for (const order of chosen) {
        const id = service.orderImportId(order, handled);
        const result = await service.importOrder(db, orgId, uid, order, id, { organization, customers: known });
        handled.push({ id });
        if (!result) continue;
        made++;
        if (result.newCustomer) known.push(result.newCustomer);
      }
      return made;
    },
    [orgId, uid]
  );

  const run = useCallback(async () => {
    const { sheet } = latest.current;
    if (!ready || !uid || !sheet || busy.current) return;
    busy.current = true;
    setChecking(true);
    try {
      const read = async () => {
        const rows = await readRows(uid, sheet.spreadsheetId, sheet.tab);
        const { products, imports } = latest.current;
        return readOrders(rows, sheet, products, imports ?? []);
      };
      let found = await read();
      if (found.missingColumns.length) {
        throw new GoogleSheetsError('no-tab', `Kolom "${found.missingColumns[0]}" tidak ada lagi di sheet. Atur ulang sambungannya.`);
      }
      if (found.orders.length) {
        const before = found.orders;
        await wait(SETTLE_MS);
        found = await read();
        // The connection may have been changed or removed while waiting.
        if (latest.current.sheet !== sheet) return;
        const made = await process(found.orders.filter(o => before.some(b => sameOrder(o, b))));
        if (made) showToast(`${made} draf invoice dibuat dari pesanan baru`, 'success');
      }
      setProblems(found.problems);
      setError(null);
      setLastCheckedAt(new Date());
    } catch (e) {
      if (!(e instanceof GoogleSheetsError)) console.error('Checking orders failed', e);
      setError(e instanceof GoogleSheetsError ? e.message : 'Pesanan gagal dibuatkan invoice. Coba lagi.');
    } finally {
      busy.current = false;
      setChecking(false);
      setHasAccess(hasGoogleAccess(uid));
    }
  }, [ready, uid, process, showToast]);

  // While access lasts: check now, every minute, and on coming back to the tab.
  const connected = !!sheet;
  useEffect(() => {
    if (!ready || !connected || !hasAccess) return;
    const tick = () => {
      if (document.visibilityState === 'visible') void run();
    };
    tick();
    const timer = setInterval(tick, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [ready, connected, hasAccess, run]);

  const check = useCallback(async () => {
    if (!uid) return;
    if (hasGoogleAccess(uid)) return run();
    try {
      await requestGoogleAccess(uid);
      setError(null);
      // The effect above starts the check.
      setHasAccess(true);
    } catch (e) {
      const message = e instanceof GoogleSheetsError ? e.message : 'Gagal terhubung ke Google. Coba lagi.';
      setError(message);
      showToast(message, 'error');
    }
  }, [uid, run, showToast]);

  const value = useMemo<OrderContextType>(
    () => ({
      configured: googleSheetsConfigured(),
      canConnect: role === 'owner' || role === 'admin',
      canImport,
      loading: sheet === undefined || imports === undefined,
      sheet: sheet ?? null,
      imports: imports ?? [],
      problems,
      hasAccess,
      checking,
      lastCheckedAt,
      error,
      check,
      connect: async (input, chosen, skipped) => {
        if (!orgId || !uid) throw new Error('Sign in to connect a sheet');
        // The orders first: saving the connection starts the automatic checks.
        busy.current = true;
        try {
          const made = await process(chosen, skipped);
          await service.saveOrderSheet(db, orgId, uid, input);
          showToast(made ? `Sheet terhubung, ${made} draf invoice dibuat` : 'Sheet terhubung', 'success');
        } finally {
          busy.current = false;
        }
        setProblems([]);
        setError(null);
        setHasAccess(hasGoogleAccess(uid));
      },
      disconnect: async () => {
        if (!orgId) return;
        await service.removeOrderSheet(db, orgId);
        forgetGoogleAccess();
        setHasAccess(false);
        setProblems([]);
        setError(null);
      },
      redo: async id => {
        if (!orgId) return;
        await service.forgetOrderImport(db, orgId, id);
        await check();
      },
    }),
    [role, canImport, sheet, imports, problems, hasAccess, checking, lastCheckedAt, error, check, orgId, uid, process, showToast]
  );

  return <OrderContext.Provider value={value}>{children}</OrderContext.Provider>;
};
