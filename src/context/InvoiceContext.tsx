import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import {
  collection,
  updateDoc,
  deleteDoc,
  deleteField,
  doc,
  query,
  onSnapshot,
  orderBy
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { useOrg } from './OrgContext';
import { paths } from '../services/workspace';
import { markPaid, saveInvoice, withTotals } from '../services/invoices';
import { allocateInvoiceNumber, InvoiceNumberTakenError, isInvoiceNumberTaken } from '../services/invoiceNumber';
import { invoiceNumberKey } from '../utils/invoiceNumber';
import { Invoice, InvoiceFormData, InvoiceTemplate } from '../types/invoice';
import type { InvoiceStatus } from '../../shared/invoiceStatus';

interface InvoiceContextType {
  invoices: Invoice[];
  currentInvoice: Invoice | null;
  setCurrentInvoice: (invoice: Invoice | null) => void;
  createInvoice: (data: InvoiceFormData) => Promise<Invoice>;
  updateInvoice: (id: string, data: InvoiceFormData) => Promise<Invoice>;
  deleteInvoice: (id: string) => Promise<void>;
  /** Changes only the status. */
  setInvoiceStatus: (id: string, status: InvoiceStatus) => Promise<void>;
  /**
   * Marks an invoice paid by recording what it still had to receive as a
   * payment (on its DP invoice for a settlement invoice), with the status.
   */
  markInvoicePaid: (id: string) => Promise<void>;
  /** Sets or (with null) removes the public link token, or stores the chosen template. */
  setInvoiceFields: (id: string, patch: { publicToken?: string | null; template?: InvoiceTemplate }) => Promise<void>;
  getInvoice: (id: string) => Invoice | undefined;
  loading: boolean;
}

const InvoiceContext = createContext<InvoiceContextType | undefined>(undefined);

export const useInvoices = () => {
  const context = useContext(InvoiceContext);
  if (!context) {
    throw new Error('useInvoices must be used within an InvoiceProvider');
  }
  return context;
};

interface InvoiceProviderProps {
  children: ReactNode;
}

export const InvoiceProvider: React.FC<InvoiceProviderProps> = ({ children }) => {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [currentInvoice, setCurrentInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();
  const { orgId, organization } = useOrg();
  const userId = user?.uid ?? null;

  // Subscribe to the active workspace's invoices
  useEffect(() => {
    if (!orgId) {
      setInvoices([]);
      setLoading(!!userId);
      return;
    }

    setLoading(true);
    const q = query(collection(db, paths.invoices(orgId)), orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedInvoices = snapshot.docs.map(d => withTotals(d.id, d.data()));

      setInvoices(fetchedInvoices);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching invoices:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [orgId, userId]);

  const createInvoice = async (data: InvoiceFormData) => {
    if (!userId || !orgId) throw new Error("User must be logged in to create an invoice");

    // Empty number = next number from the workspace sequence; a typed number must be unused.
    let invoiceNumber = data.invoiceNumber.trim();
    if (!invoiceNumber) {
      invoiceNumber = await allocateInvoiceNumber(db, orgId, organization?.numbering, data.date);
    } else if (await isInvoiceNumberTaken(db, orgId, invoiceNumber)) {
      throw new InvoiceNumberTakenError(invoiceNumber);
    }

    try {
      return await saveInvoice(db, orgId, userId, data, { invoiceNumber, invoiceNumberKey: invoiceNumberKey(invoiceNumber) });
    } catch (error) {
      console.error("Error creating invoice:", error);
      throw error;
    }
  };

  const updateInvoice = async (id: string, data: InvoiceFormData) => {
    if (!userId || !orgId) throw new Error("User must be logged in to update an invoice");

    let invoiceNumber = data.invoiceNumber.trim();
    if (!invoiceNumber) {
      invoiceNumber = await allocateInvoiceNumber(db, orgId, organization?.numbering, data.date);
    } else if (await isInvoiceNumberTaken(db, orgId, invoiceNumber, id)) {
      throw new InvoiceNumberTakenError(invoiceNumber);
    }

    try {
      return await saveInvoice(db, orgId, userId, data, { invoiceNumber, invoiceNumberKey: invoiceNumberKey(invoiceNumber) }, id);
    } catch (error) {
      console.error("Error updating invoice:", error);
      throw error;
    }
  };

  const deleteInvoice = async (id: string) => {
    if (!userId || !orgId) throw new Error("User must be logged in to delete an invoice");

    try {
      await deleteDoc(doc(db, paths.invoice(orgId, id)));
      if (currentInvoice?.id === id) {
        setCurrentInvoice(null);
      }
    } catch (error) {
      console.error("Error deleting invoice:", error);
      throw error;
    }
  };

  const setInvoiceFields = async (id: string, patch: { publicToken?: string | null; template?: InvoiceTemplate }) => {
    if (!userId || !orgId) throw new Error("User must be logged in to update an invoice");
    const update: Record<string, string | ReturnType<typeof deleteField>> = { updatedAt: new Date().toISOString() };
    if (patch.publicToken !== undefined) update.publicToken = patch.publicToken ?? deleteField();
    if (patch.template !== undefined) update.template = patch.template;
    await updateDoc(doc(db, paths.invoice(orgId, id)), update);
  };

  const setInvoiceStatus = async (id: string, status: InvoiceStatus) => {
    if (!userId || !orgId) throw new Error("User must be logged in to update an invoice");
    await updateDoc(doc(db, paths.invoice(orgId, id)), { status, updatedAt: new Date().toISOString() });
  };

  const markInvoicePaid = async (id: string) => {
    if (!userId || !orgId) throw new Error("User must be logged in to update an invoice");
    await markPaid(db, orgId, userId, id);
  };

  const getInvoice = (id: string) => {
    return invoices.find((invoice) => invoice.id === id);
  };

  return (
    <InvoiceContext.Provider
      value={{
        invoices,
        currentInvoice,
        setCurrentInvoice,
        createInvoice,
        updateInvoice,
        deleteInvoice,
        setInvoiceStatus,
        markInvoicePaid,
        setInvoiceFields,
        getInvoice,
        loading
      }}
    >
      {children}
    </InvoiceContext.Provider>
  );
};