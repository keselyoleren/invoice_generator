import { describe, expect, it } from 'vitest';
import type { Invoice } from '../types/invoice';
import type { CustomerRecord } from '../types/customer';
import { customersToImport, customerStats, findDuplicate, invoicesOfCustomer, nameKey } from './customers';

const customer = (id: string, name: string, email = ''): CustomerRecord => ({
  id, name, nameKey: nameKey(name), email, phone: '', address: '', createdAt: 't', updatedAt: 't', createdBy: 'u',
});
const inv = (id: string, extra: Partial<Invoice> = {}) =>
  ({
    id, invoiceNumber: id, date: '2026-11-01', dueDate: '2026-12-31', status: 'sent', total: 100, currency: 'idr', createdAt: id,
    customer: { name: 'Toko Sinar', email: 'halo@sinar.test', address: 'Jl. A', phone: '' },
    ...extra,
  }) as Invoice;

describe('customers', () => {
  it('normalizes names', () => {
    expect(nameKey('  Toko   SINAR ')).toBe('toko sinar');
  });

  it('finds the same customer by email or name', () => {
    const list = [customer('a', 'Toko Sinar', 'halo@sinar.test')];
    expect(findDuplicate(list, { name: 'toko sinar' })?.id).toBe('a');
    expect(findDuplicate(list, { name: 'Lain', email: 'HALO@sinar.test' })?.id).toBe('a');
    expect(findDuplicate(list, { name: 'Toko Sinar' }, 'a')).toBeUndefined();
  });

  it('imports each customer once, newest details first, skipping known ones', () => {
    const invoices = [
      inv('1', { createdAt: '2026-01', customer: { name: 'Toko Sinar', email: 'halo@sinar.test', address: 'Lama' } }),
      inv('2', { createdAt: '2026-06', customer: { name: 'toko sinar', email: '', address: 'Baru', phone: '0811' } }),
      inv('3', { customer: { name: 'Warung Rina', email: 'rina@w.test', address: '' } }),
      inv('4', { customer: { name: 'Pak Budi', email: '', address: '' } }),
      inv('5', { customer: { name: '', email: '', address: '' } }),
    ];
    const result = customersToImport(invoices, [customer('x', 'Pak Budi')]);
    expect(result.map(c => c.name).sort()).toEqual(['Warung Rina', 'toko sinar']);
    expect(result.find(c => c.name === 'toko sinar')).toMatchObject({ address: 'Baru', phone: '0811' });
  });

  it('finds a customer’s invoices by link, or by name and email for older ones', () => {
    const c = customer('c1', 'Toko Sinar', 'halo@sinar.test');
    const invoices = [
      inv('linked', { customerId: 'c1', customer: { name: 'Nama lama', email: '', address: '' } }),
      inv('other-link', { customerId: 'c2' }),
      inv('by-name'),
      inv('by-email', { customer: { name: 'Sinar', email: 'HALO@sinar.test', address: '' } }),
      inv('stranger', { customer: { name: 'Lain', email: '', address: '' } }),
    ];
    expect(invoicesOfCustomer(c, invoices).map(i => i.id).sort()).toEqual(['by-email', 'by-name', 'linked']);
  });

  it('totals billed and outstanding, counting a DP and its settlement once', () => {
    const invoices = [
      inv('dp', { status: 'partially_paid', total: 1000, downPaymentAmount: 400, balanceDue: 600 }),
      inv('pl', { status: 'sent', invoiceType: 'pelunasan', parentInvoiceId: 'dp', total: 1000 }),
      inv('draft', { status: 'draft', total: 99 }),
    ];
    const stats = customerStats(invoices, invoices);
    expect(stats.billed).toEqual({ idr: 1000 });
    expect(stats.outstanding).toEqual({ idr: 600 });
    expect(stats.invoiceCount).toBe(3);
  });
});
