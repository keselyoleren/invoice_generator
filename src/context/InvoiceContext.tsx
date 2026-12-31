import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import {
  collection,
  updateDoc,
  writeBatch,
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
import { addPaymentToBatch } from '../services/payments';
import { markPaidPayment, paymentsOnSave, settlementPayment } from '../utils/payments';
import { allocateInvoiceNumber, InvoiceNumberTakenError, isInvoiceNumberTaken } from '../services/invoiceNumber';
import { invoiceNumberKey } from '../../shared/invoiceNumber';
import { Invoice, InvoiceFormData, InvoiceTemplate } from '../types/invoice';
import { SERVER_TOTAL_FIELDS, totalsPatch } from '../../shared/invoiceTotals';
import { normalizeStatus, type InvoiceStatus } from '../../shared/invoiceStatus';

/**
 * What the app writes: the form without totals and down payment. Totals are
 * computed and stored by a Cloud Function (F2-07), and firestore.rules refuse
 * them from the client; a down payment is recorded as a payment instead
 * (F5-05, see paymentsOnSave), which the server counts into amountPaid.
 */
const toWrite = (data: InvoiceFormData) => {
  const out: Record<string, unknown> = { ...data };
  for (const key of SERVER_TOTAL_FIELDS) delete out[key];
  delete out.amountPaid;
  // Firestore refuses undefined values (e.g. no customerId picked).
  for (const key of Object.keys(out)) if (out[key] === undefined) delete out[key];
  return { ...out, downPaymentMode: 'percentage', downPaymentPercentage: 0, downPaymentAmount: 0 };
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
  /** Changes only the status; the server recomputes the balance. */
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

  /** Adds the payments a save stands for (a down payment, paid) to the batch. */
  const recordPayments = (batch: ReturnType<typeof writeBatch>, id: string, data: InvoiceFormData, previous: Invoice | undefined) => {
    if (!userId || !orgId) return;
    const parent = data.parentInvoiceId ? invoices.find(inv => inv.id === data.parentInvoiceId) : undefined;
    const { own, parent: settles } = paymentsOnSave(data, previous, parent);
    for (const input of own) addPaymentToBatch(db, batch, orgId, id, input, userId);
    if (settles) addPaymentToBatch(db, batch, orgId, settles.invoiceId, settles.input, userId);
  };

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
      const docRef = doc(collection(db, paths.invoices(orgId)));
      const batch = writeBatch(db);
      batch.set(docRef, newInvoiceData);
      recordPayments(batch, docRef.id, { ...data, invoiceNumber }, undefined);
      await batch.commit();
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
      const batch = writeBatch(db);
      batch.update(doc(db, paths.invoice(orgId, id)), updatedData);
      recordPayments(batch, id, { ...data, invoiceNumber }, invoices.find(inv => inv.id === id));
      await batch.commit();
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

  const markInvoicePaid = async (id: string) => {
    if (!userId || !orgId) throw new Error("User must be logged in to update an invoice");
    const invoice = invoices.find(inv => inv.id === id);
    if (!invoice) throw new Error('Invoice not found');
    const today = new Date().toISOString().slice(0, 10);
    const batch = writeBatch(db);
    const parent = invoice.invoiceType === 'pelunasan' && invoice.parentInvoiceId
      ? invoices.find(inv => inv.id === invoice.parentInvoiceId)
      : undefined;
    if (invoice.invoiceType === 'pelunasan') {
      const settles = parent ? settlementPayment(parent, today, invoice.invoiceNumber) : null;
      if (settles) addPaymentToBatch(db, batch, orgId, settles.invoiceId, settles.input, userId);
    } else {
      const input = markPaidPayment(invoice, today);
      if (input) addPaymentToBatch(db, batch, orgId, id, input, userId);
    }
    batch.update(doc(db, paths.invoice(orgId, id)), { status: 'paid', updatedAt: new Date().toISOString() });
    await batch.commit();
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