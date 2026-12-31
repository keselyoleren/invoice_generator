import type { InvoiceStatus } from '../../shared/invoiceStatus';
import type { INVOICE_TEMPLATES } from '../../shared/publicInvoice';
import type { PaymentMethod, PaymentSource } from '../../shared/payments';
import type { ClaimRecord } from '../../shared/paymentClaims';

export type InvoiceTemplate = (typeof INVOICE_TEMPLATES)[number];

export interface Customer {
  name: string;
  email: string;
  address: string;
  phone?: string;
  /** NPWP, optional. */
  taxId?: string;
}

/** A bank account for payment (also the shape of the workspace's accounts in Settings). */
export interface BankAccount {
  bank: string;
  accountNumber: string;
  accountName: string;
}

export interface Business {
  name: string;
  email: string;
  address: string;
  phone?: string;
  logo?: string;
  /** Where to pay (F4-02): snapshot of the workspace's accounts. Missing on older invoices. */
  bankAccounts?: BankAccount[];
  /** QRIS image, as an asset ref (data URL in the public copy). */
  qris?: string;
  /** Signature and company stamp (F4-03), as asset refs (data URLs in the public copy). */
  signature?: string;
  stamp?: string;
  /** Printed under the signature. */
  signerName?: string;
  signerTitle?: string;
}

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  price: number;
  tax?: number;
}

export type { DisplayStatus, InvoiceStatus } from '../../shared/invoiceStatus';
export type InvoiceType = 'full' | 'dp' | 'pelunasan';
export type DownPaymentMode = 'percentage' | 'amount';

export interface Invoice {
  id: string;
  invoiceNumber: string;
  /** Lower-cased number used to keep numbers unique within a workspace. */
  invoiceNumberKey?: string;
  date: string;
  dueDate: string;
  customer: Customer;
  /** The customer in the workspace's customer list, if picked from it (F5-01). The `customer` snapshot stays as billed. */
  customerId?: string;
  business: Business;
  items: InvoiceItem[];
  notes?: string;
  terms?: string;
  status: InvoiceStatus;
  subtotal: number;
  taxTotal: number;
  total: number;
  downPaymentMode?: DownPaymentMode;
  downPaymentPercentage?: number;
  downPaymentAmount?: number;
  balanceDue?: number;
  invoiceType?: InvoiceType;
  parentInvoiceId?: string;
  parentInvoiceNumber?: string;
  currency: 'idr' | 'usd';
  language: 'id' | 'en';
  createdAt: string;
  updatedAt?: string;
  /** uid of the member who created the invoice. */
  createdBy?: string;
  /** Look of the document (preview, PDF, public page). Missing means modern. */
  template?: InvoiceTemplate;
  /** Token of the public link /i/{token} (F5-03); missing when not shared. */
  publicToken?: string;
  /** First and latest time the customer opened the public link (server-written). */
  viewedAt?: string;
  lastViewedAt?: string;
  viewCount?: number;
  /** Emails sent for this invoice (server-written, F5-04). */
  sendCount?: number;
  /** Sum of the recorded payments (F5-05), written with each of them. */
  amountPaid?: number;
  /** Customers' "Saya sudah bayar" claims waiting to be checked (server-written). */
  pendingClaims?: number;
}

/** A customer's claim that they paid, sent from the public link. */
export type PaymentClaim = ClaimRecord & { id: string };

export type { PaymentMethod, PaymentSource } from '../../shared/payments';

/** A payment received for an invoice (F5-05). */
export interface InvoicePayment {
  id: string;
  amount: number;
  /** YYYY-MM-DD */
  date: string;
  method: PaymentMethod;
  note?: string;
  /** Storage path of the proof of payment. */
  proofPath?: string;
  source?: PaymentSource;
  createdAt: string;
  createdBy: string;
}

export type InvoiceFormData = Omit<
  Invoice,
  | 'id' | 'subtotal' | 'taxTotal' | 'total' | 'balanceDue' | 'createdAt' | 'updatedAt' | 'createdBy'
  | 'publicToken' | 'viewedAt' | 'lastViewedAt' | 'viewCount' | 'sendCount' | 'amountPaid' | 'pendingClaims'
>;

/** One entry of an invoice's sending log (F5-04). */
export interface InvoiceDelivery {
  id: string;
  channel: 'whatsapp' | 'email' | 'link';
  /** Phone number or email address; empty when the contact was picked in WhatsApp. */
  to: string;
  /** opened: handed to WhatsApp; copied: link copied; sent/failed: email. */
  status: 'opened' | 'copied' | 'sent' | 'failed';
  createdAt: string;
  createdBy: string;
  simulated?: boolean;
  /** Set when the message was a payment reminder rather than the invoice itself. */
  purpose?: 'reminder';
}
