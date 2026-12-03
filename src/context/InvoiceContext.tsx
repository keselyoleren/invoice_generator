import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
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
import { Invoice, InvoiceFormData } from '../types/invoice';
import { calculateTotals } from '../utils/totals';

interface InvoiceContextType {
  invoices: Invoice[];
  currentInvoice: Invoice | null;
  setCurrentInvoice: (invoice: Invoice | null) => void;
  createInvoice: (data: InvoiceFormData) => Promise<Invoice>;
  updateInvoice: (id: string, data: InvoiceFormData) => Promise<Invoice>;
  deleteInvoice: (id: string) => Promise<void>;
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
      const fetchedInvoices = snapshot.docs.map(d => ({
        id: d.id,
        ...d.data()
      })) as Invoice[];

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

    const { subtotal, taxTotal, total, downPaymentPercentage, downPaymentAmount, balanceDue } = calculateTotals(data);

    // Empty number = next number from the workspace sequence; a typed number must be unused.
    let invoiceNumber = data.invoiceNumber.trim();
    if (!invoiceNumber) {
      invoiceNumber = await allocateInvoiceNumber(db, orgId, organization?.numbering, data.date);
    } else if (await isInvoiceNumberTaken(db, orgId, invoiceNumber)) {
      throw new InvoiceNumberTakenError(invoiceNumber);
    }

    const now = new Date().toISOString();
    const newInvoiceData = {
      ...data,
      invoiceNumber,
      invoiceNumberKey: invoiceNumberKey(invoiceNumber),
      createdBy: userId,
      subtotal,
      taxTotal,
      total,
      downPaymentPercentage,
      downPaymentAmount,
      balanceDue,
      createdAt: now,
      updatedAt: now
    };

    try {
      const docRef = await addDoc(collection(db, paths.invoices(orgId)), newInvoiceData);
      return { id: docRef.id, ...newInvoiceData } as Invoice;
    } catch (error) {
      console.error("Error creating invoice:", error);
      throw error;
    }
  };

  const updateInvoice = async (id: string, data: InvoiceFormData) => {
    if (!userId || !orgId) throw new Error("User must be logged in to update an invoice");

    const { subtotal, taxTotal, total, downPaymentPercentage, downPaymentAmount, balanceDue } = calculateTotals(data);

    let invoiceNumber = data.invoiceNumber.trim();
    if (!invoiceNumber) {
      invoiceNumber = await allocateInvoiceNumber(db, orgId, organization?.numbering, data.date);
    } else if (await isInvoiceNumberTaken(db, orgId, invoiceNumber, id)) {
      throw new InvoiceNumberTakenError(invoiceNumber);
    }

    const updatedData = {
      ...data,
      invoiceNumber,
      invoiceNumberKey: invoiceNumberKey(invoiceNumber),
      subtotal,
      taxTotal,
      total,
      downPaymentPercentage,
      downPaymentAmount,
      balanceDue,
      updatedAt: new Date().toISOString()
    };

    try {
      const invoiceRef = doc(db, paths.invoice(orgId, id));
      await updateDoc(invoiceRef, updatedData);
      return { id, ...updatedData, createdAt: invoices.find(inv => inv.id === id)?.createdAt || new Date().toISOString() } as Invoice;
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
        getInvoice,
        loading
      }}
    >
      {children}
    </InvoiceContext.Provider>
  );
};