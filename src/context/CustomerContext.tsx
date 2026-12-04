import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { useOrg } from './OrgContext';
import { paths } from '../services/workspace';
import * as service from '../services/customers';
import type { CustomerRecord } from '../types/customer';
import { CustomerContext, type CustomerContextType } from './customers';

/** Live list of the active workspace's customers, sorted by name. */
export const CustomerProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const { orgId } = useOrg();
  const uid = user?.uid ?? null;
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgId) {
      setCustomers([]);
      setLoading(!!uid);
      return;
    }
    setLoading(true);
    const q = query(collection(db, paths.customers(orgId)), orderBy('nameKey'));
    return onSnapshot(
      q,
      snap => {
        setCustomers(snap.docs.map(d => ({ id: d.id, ...d.data() }) as CustomerRecord));
        setLoading(false);
      },
      error => {
        console.error('Error fetching customers:', error);
        setLoading(false);
      }
    );
  }, [orgId, uid]);

  const need = useCallback(() => {
    if (!orgId || !uid) throw new Error('Sign in to manage customers');
    return { orgId, uid };
  }, [orgId, uid]);

  const value = useMemo<CustomerContextType>(
    () => ({
      customers,
      loading,
      getCustomer: id => customers.find(c => c.id === id),
      createCustomer: input => {
        const { orgId, uid } = need();
        return service.createCustomer(db, orgId, uid, input);
      },
      updateCustomer: (id, input) => service.updateCustomer(db, need().orgId, id, input),
      deleteCustomer: id => service.deleteCustomer(db, need().orgId, id),
      importCustomers: inputs => {
        const { orgId, uid } = need();
        return service.importCustomers(db, orgId, uid, inputs);
      },
    }),
    [customers, loading, need]
  );

  return <CustomerContext.Provider value={value}>{children}</CustomerContext.Provider>;
};
