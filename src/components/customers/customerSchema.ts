import { z } from 'zod';
import type { CustomerInput } from '../../types/customer';

/** Customer form rules; the limits match firestore.rules. */
export const customerSchema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi.').max(200, 'Maksimal 200 karakter.'),
  email: z.union([z.literal(''), z.string().trim().email('Format email tidak valid.').max(320)]),
  phone: z
    .string()
    .trim()
    .max(60, 'Maksimal 60 karakter.')
    .refine(v => v === '' || /^[+\d][\d\s().-]{5,}$/.test(v), 'Nomor telepon hanya berisi angka, spasi, +, - atau ().'),
  address: z.string().trim().max(1000, 'Maksimal 1000 karakter.'),
  taxId: z.string().trim().max(40, 'Maksimal 40 karakter.'),
  notes: z.string().trim().max(2000, 'Maksimal 2000 karakter.'),
});

export type CustomerFormValues = z.infer<typeof customerSchema>;

export const emptyCustomerValues: CustomerFormValues = { name: '', email: '', phone: '', address: '', taxId: '', notes: '' };

export const customerValuesFrom = (c?: Partial<CustomerInput>): CustomerFormValues => ({
  name: c?.name ?? '',
  email: c?.email ?? '',
  phone: c?.phone ?? '',
  address: c?.address ?? '',
  taxId: c?.taxId ?? '',
  notes: c?.notes ?? '',
});
