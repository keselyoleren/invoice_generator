import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { bootstrapWorkspace, paths } from '../services/workspace';
import { migrateLogos } from '../services/logoMigration';
import { migrateInvoiceStatuses } from '../services/statusMigration';
import { migrateDownPayments } from '../services/payments';
import { imageSrcToDataUrl } from '../utils/image';
import type { Member, MemberRole, Organization } from '../types/organization';

type Status = 'idle' | 'loading' | 'ready' | 'error';

export interface OrgContextType {
  status: Status;
  orgId: string | null;
  organization: Organization | null;
  role: MemberRole | null;
  error: Error | null;
  retry: () => void;
}

export const OrgContext = createContext<OrgContextType | undefined>(undefined);

export const useOrg = () => {
  const context = useContext(OrgContext);
  if (!context) throw new Error('useOrg must be used within an OrgProvider');
  return context;
};

export const OrgProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const [status, setStatus] = useState<Status>('idle');
  const [orgId, setOrgId] = useState<string | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [role, setRole] = useState<MemberRole | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => setAttempt(a => a + 1), []);

  // Make sure the signed-in user has a workspace (and migrate legacy invoices once).
  useEffect(() => {
    setOrgId(null);
    setOrganization(null);
    setRole(null);
    setError(null);
    if (!user) {
      setStatus('idle');
      return;
    }

    let cancelled = false;
    setStatus('loading');
    bootstrapWorkspace(db, { uid: user.uid, email: user.email, displayName: user.displayName })
      .then(({ orgId: id, migrated }) => {
        if (cancelled) return;
        if (migrated > 0) console.info(`Migrated ${migrated} invoice(s) into workspace ${id}`);
        setOrgId(id);
      })
      .catch(err => {
        if (cancelled) return;
        console.error('Failed to prepare workspace', err);
        setError(err instanceof Error ? err : new Error(String(err)));
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [user, attempt]);

  // Live organization profile and the user's role in it.
  useEffect(() => {
    if (!user || !orgId) return;
    let gotOrg = false;
    let gotRole = false;
    const markReady = () => gotOrg && gotRole && setStatus('ready');
    const fail = (err: Error) => {
      console.error('Failed to load workspace', err);
      setError(err);
      setStatus('error');
    };

    const unsubOrg = onSnapshot(
      doc(db, paths.organization(orgId)),
      snap => {
        setOrganization(snap.exists() ? ({ id: snap.id, ...snap.data() } as Organization) : null);
        gotOrg = true;
        markReady();
      },
      fail
    );
    const unsubMember = onSnapshot(
      doc(db, paths.member(orgId, user.uid)),
      snap => {
        setRole(snap.exists() ? (snap.data() as Member).role : null);
        gotRole = true;
        markReady();
      },
      fail
    );
    return () => {
      unsubOrg();
      unsubMember();
    };
  }, [user, orgId]);

  // One-time background move of inline/legacy logos into assets (owners and admins only).
  const logoMigrationStarted = useRef<string | null>(null);
  useEffect(() => {
    if (status !== 'ready' || !user || !orgId || !organization || organization.logoMigratedAt) return;
    if (role !== 'owner' && role !== 'admin') return;
    if (logoMigrationStarted.current === orgId) return;
    logoMigrationStarted.current = orgId;
    migrateLogos(db, orgId, user.uid, imageSrcToDataUrl)
      .then(r => {
        if (!r.skipped) console.info(`Logo migration: ${r.assets} asset(s), ${r.invoices} invoice(s), ${r.failed} failed`);
      })
      .catch(err => console.error('Logo migration failed', err));
  }, [status, user, orgId, organization, role]);

  // One-time background rewrite of status names of earlier versions (owners and admins only).
  const statusMigrationStarted = useRef<string | null>(null);
  useEffect(() => {
    if (status !== 'ready' || !orgId || !organization || organization.statusMigratedAt) return;
    if (role !== 'owner' && role !== 'admin') return;
    if (statusMigrationStarted.current === orgId) return;
    statusMigrationStarted.current = orgId;
    migrateInvoiceStatuses(db, orgId)
      .then(n => {
        if (n) console.info(`Status migration: ${n} invoice(s)`);
      })
      .catch(err => console.error('Status migration failed', err));
  }, [status, orgId, organization, role]);

  // One-time background move of down payments stored on invoices into payment records (owners and admins only).
  const paymentMigrationStarted = useRef<string | null>(null);
  useEffect(() => {
    if (status !== 'ready' || !user || !orgId || !organization || organization.paymentsMigratedAt) return;
    if (role !== 'owner' && role !== 'admin') return;
    if (paymentMigrationStarted.current === orgId) return;
    paymentMigrationStarted.current = orgId;
    migrateDownPayments(db, orgId, user.uid)
      .then(n => {
        if (n) console.info(`Down payment migration: ${n} invoice(s)`);
      })
      .catch(err => console.error('Down payment migration failed', err));
  }, [status, user, orgId, organization, role]);

  return (
    <OrgContext.Provider value={{ status, orgId, organization, role, error, retry }}>{children}</OrgContext.Provider>
  );
};
