import { addDoc, collection, doc, Firestore, getDoc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Functions, httpsCallable } from 'firebase/functions';
import { paths } from './workspace';
import { isPublicToken, newPublicToken } from '../../shared/publicInvoice';
import type { Invoice, InvoiceDelivery } from '../types/invoice';

/** A new unguessable token for an invoice's public link (F5-03). */
export const generatePublicToken = () => newPublicToken(bytes => crypto.getRandomValues(bytes));

/** The address customers open; on this app's own origin. */
export const publicInvoiceUrl = (token: string, origin = window.location.origin) => `${origin}/i/${token}`;

export interface PublicInvoice {
  invoice: Invoice;
  orgId: string;
}

/**
 * The public copy of an invoice, or null when the link does not exist (never
 * made, turned off, replaced, or the invoice deleted).
 */
export const getPublicInvoice = async (db: Firestore, token: string): Promise<PublicInvoice | null> => {
  if (!isPublicToken(token)) return null;
  const snap = await getDoc(doc(db, 'publicInvoices', token));
  if (!snap.exists()) return null;
  const data = snap.data() as { invoice: Omit<Invoice, 'id'>; orgId: string };
  return { orgId: data.orgId, invoice: { ...data.invoice, id: token, createdAt: '' } as Invoice };
};

/** Tells the workspace its customer opened the link; failures are not the visitor's concern. */
export const recordInvoiceView = async (functions: Functions, token: string) => {
  try {
    await httpsCallable(functions, 'recordInvoiceView')({ token });
  } catch (error) {
    console.warn('Could not record the view', error);
  }
};

export type ClientDelivery = Pick<InvoiceDelivery, 'channel' | 'to' | 'status' | 'purpose'>;

export const logDelivery = (db: Firestore, orgId: string, invoiceId: string, uid: string, entry: ClientDelivery) =>
  addDoc(collection(db, `${paths.invoice(orgId, invoiceId)}/deliveries`), {
    ...entry,
    createdAt: new Date().toISOString(),
    createdBy: uid,
  });

/** The latest sending log entries of an invoice, newest first. */
export const subscribeDeliveries = (
  db: Firestore,
  orgId: string,
  invoiceId: string,
  onChange: (deliveries: InvoiceDelivery[]) => void,
  max = 20
) =>
  onSnapshot(
    query(collection(db, `${paths.invoice(orgId, invoiceId)}/deliveries`), orderBy('createdAt', 'desc'), limit(max)),
    snap => onChange(snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<InvoiceDelivery, 'id'>) }))),
    error => {
      console.error('Failed to load the sending log', error);
      onChange([]);
    }
  );

export interface SendEmailInput {
  orgId: string;
  invoiceId: string;
  to: string;
  subject: string;
  message: string;
  /** Public link, so the function knows the app's address when none is configured. */
  link?: string;
  attachment?: { filename: string; contentBase64: string } | null;
}

export const sendInvoiceEmail = async (functions: Functions, input: SendEmailInput) => {
  const result = await httpsCallable<SendEmailInput, { sent: boolean; simulated: boolean }>(functions, 'sendInvoiceEmail')(input);
  return result.data;
};
