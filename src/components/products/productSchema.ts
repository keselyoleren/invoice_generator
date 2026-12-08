import { z } from 'zod';
import type { ProductInput } from '../../types/product';

const num = (required: string) => z.number({ error: required }).refine(Number.isFinite, required);

/** Product form rules; the limits match firestore.rules. */
export const productSchema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi.').max(500, 'Maksimal 500 karakter.'),
  price: num('Isi harga.').refine(v => v >= 0 && v <= 1e12, 'Harga tidak valid.'),
  currency: z.enum(['idr', 'usd']),
  tax: num('Isi PPN (0 jika tidak ada).').refine(v => v >= 0 && v <= 100, 'PPN 0–100%.'),
  notes: z.string().trim().max(2000, 'Maksimal 2000 karakter.'),
});

export type ProductFormValues = z.infer<typeof productSchema>;

export const productValuesFrom = (p?: Partial<ProductInput>): ProductFormValues => ({
  name: p?.name ?? '',
  price: p?.price ?? 0,
  currency: p?.currency ?? 'idr',
  tax: p?.tax ?? 0,
  notes: p?.notes ?? '',
});
