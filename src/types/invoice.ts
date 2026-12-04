import type { InvoiceStatus } from '../../shared/invoiceStatus';

export interface Customer {
  name: string;
  email: string;
  address: string;
  phone?: string;
  /** NPWP, optional. */
  taxId?: string;
}

export interface Business {
  name: string;
  email: string;
  address: string;
  phone?: string;
  logo?: string;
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
}

export type InvoiceFormData = Omit<
  Invoice,
  'id' | 'subtotal' | 'taxTotal' | 'total' | 'balanceDue' | 'createdAt' | 'updatedAt' | 'createdBy'
>;
