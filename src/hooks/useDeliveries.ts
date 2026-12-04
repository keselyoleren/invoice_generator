import { useEffect, useState } from 'react';
import { db } from '../config/firebase';
import { useOrg } from '../context/OrgContext';
import { subscribeDeliveries } from '../services/sharing';
import type { InvoiceDelivery } from '../types/invoice';

/** Live sending log of an invoice, newest first; null while loading. */
export const useDeliveries = (invoiceId: string | undefined) => {
  const { orgId } = useOrg();
  const [deliveries, setDeliveries] = useState<InvoiceDelivery[] | null>(null);
  useEffect(() => {
    if (!orgId || !invoiceId) return;
    setDeliveries(null);
    return subscribeDeliveries(db, orgId, invoiceId, setDeliveries);
  }, [orgId, invoiceId]);
  return deliveries;
};
