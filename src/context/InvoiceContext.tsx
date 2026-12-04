import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import {
  collection,
  addDoc,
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
import { allocateInvoiceNumber, InvoiceNumberTakenError, isInvoiceNumberTaken } from '../services/invoiceNumber';
import { invoiceNumberKey } from '../utils/invoiceNumber';
import { Invoice, InvoiceFormData, InvoiceTemplate } from '../types/invoice';
import { calculateTotals, SERVER_TOTAL_FIELDS, totalsPatch } from '../../shared/invoiceTotals';
import { normalizeStatus, type InvoiceStatus } from '../../shared/invoiceStatus';

/**
 * What the app writes: the form with its down payment clamped. Totals are left
 * out: a Cloud Function computes and stores them (F2-07), and firestore.rules
 * refuse them from the client.
 */
const toWrite = (data: InvoiceFormData) => {
  const out: Record<string, unknown> = { ...data };
  for (const key of SERVER_TOTAL_FIELDS) delete out[key];
  // Firestore refuses undefined values (e.g. no customerId picked).
  for (const key of Object.keys(out)) if (out[key] === undefined) delete out[key];
  const { downPaymentPercentage, downPaymentAmount } = calculateTotals(data);
  return { ...out, downPaymentPercentage, downPaymentAmount };
};

/**
 * An invoice as read. For a moment after a save the stored totals are missing
 * (new invoice) or stale (edited items) until the Cloud Function has written
 * them; meanwhile they are computed here with the same code, so the list and
 * previews never show blanks or old amounts. Status names of earlier versions
 * read as their current code (the function and the migration rewrite them).
 */
const withTotals = (id: string, data: Record<string, unknown>): Invoice => {
  const patch = totalsPatch(data);
  return { id, ...data, ...patch, status: normalizeStatus(data.status) } as Invoice;
};

interface InvoiceContextType {
  invoices: Invoice[];
  currentInvoice: Invoice | null;
  setCurrentInvoice: (invoice: Invoice | null) => void;
  createInvoice: (data: InvoiceFormData) => Promise<Invoice>;
  updateInvoice: (id: string, data: InvoiceFormData) => Promise<Invoice>;
  deleteInvoice: (id: string) => Promise<void>;
  /** Changes only the status (bulk actions); the server recomputes the balance. */
  setInvoiceStatus: (id: string, status: InvoiceStatus) => Promise<void>;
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

    const now = new Date().toISOString();
    const newInvoiceData = {
      ...toWrite(data),
      invoiceNumber,
      invoiceNumberKey: invoiceNumberKey(invoiceNumber),
      createdBy: userId,
      createdAt: now,
      updatedAt: now
    };

    try {
      const docRef = await addDoc(collection(db, paths.invoices(orgId)), newInvoiceData);
      return withTotals(docRef.id, newInvoiceData);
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

    const updatedData = {
      ...toWrite(data),
      invoiceNumber,
      invoiceNumberKey: invoiceNumberKey(invoiceNumber),
      updatedAt: new Date().toISOString()
    };

    try {
      const invoiceRef = doc(db, paths.invoice(orgId, id));
      await updateDoc(invoiceRef, updatedData);
      const createdAt = invoices.find(inv => inv.id === id)?.createdAt || new Date().toISOString();
      return withTotals(id, { ...updatedData, createdAt });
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
        setInvoiceFields,
        getInvoice,
        loading
      }}
    >
      {children}
    </InvoiceContext.Provider>
  );
};