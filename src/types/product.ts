/** A product or service the workspace sells: organizations/{orgId}/products/{id} (F5-02). */
export interface ProductRecord {
  id: string;
  /** Becomes the item description on an invoice. */
  name: string;
  /** Lower-cased name, for search and duplicate checks. */
  nameKey: string;
  /** Price of one unit, in `currency`. */
  price: number;
  currency: 'idr' | 'usd';
  /** Tax in percent, 0 when none. */
  tax: number;
  /** Internal note, never on an invoice. */
  notes?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export type ProductInput = Pick<ProductRecord, 'name' | 'price' | 'currency' | 'tax' | 'notes'>;
