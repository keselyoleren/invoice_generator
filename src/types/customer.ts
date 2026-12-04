/** A customer of the workspace: organizations/{orgId}/customers/{id} (F5-01). */
export interface CustomerRecord {
  id: string;
  name: string;
  email: string;
  /** Phone or WhatsApp number. */
  phone: string;
  address: string;
  /** NPWP, optional. */
  taxId?: string;
  notes?: string;
  /** Lower-cased name, for search and duplicate checks. */
  nameKey: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  /** Set when the customer was imported from older invoices. */
  importedAt?: string;
}

export type CustomerInput = Pick<CustomerRecord, 'name' | 'email' | 'phone' | 'address' | 'taxId' | 'notes'>;
