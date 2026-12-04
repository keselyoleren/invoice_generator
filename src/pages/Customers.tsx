import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, Mail, Phone, Plus, Search, Users } from 'lucide-react';
import { useCustomers } from '../context/customers';
import { useInvoices } from '../context/InvoiceContext';
import { useToast } from '../context/ToastContext';
import CustomerFormModal from '../components/customers/CustomerFormModal';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { Alert, Button, Card, EmptyState, Input, PageHeader, Skeleton, Table, TBody, Td, Th, THead, Tr } from '../components/ui';
import { customersToImport, customerStats, invoicesOfCustomer, nameKey } from '../utils/customers';
import { formatCurrency } from '../utils/format';
import { ROUTES } from '../config/navigation';
import type { CustomerStats } from '../utils/customers';

const money = (amounts: CustomerStats['outstanding']) => {
  const parts = (['idr', 'usd'] as const).filter(c => amounts[c]).map(c => formatCurrency(amounts[c] as number, c));
  return parts.length ? parts.join(' · ') : '—';
};

const Customers: React.FC = () => {
  const navigate = useNavigate();
  const { customers, loading, importCustomers } = useCustomers();
  const { invoices, loading: invoicesLoading } = useInvoices();
  const { showToast } = useToast();
  const wide = useMediaQuery('(min-width: 768px)');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);

  const rows = useMemo(
    () => customers.map(c => ({ customer: c, stats: customerStats(invoicesOfCustomer(c, invoices), invoices) })),
    [customers, invoices]
  );
  const toImport = useMemo(
    () => (loading || invoicesLoading ? [] : customersToImport(invoices, customers)),
    [invoices, customers, loading, invoicesLoading]
  );

  const shown = useMemo(() => {
    const q = nameKey(search);
    if (!q) return rows;
    const digits = q.replace(/\D/g, '');
    return rows.filter(
      ({ customer: c }) =>
        c.nameKey.includes(q) || c.email.toLowerCase().includes(q) || (digits.length >= 3 && c.phone.replace(/\D/g, '').includes(digits))
    );
  }, [rows, search]);

  const runImport = async () => {
    setImporting(true);
    try {
      const n = await importCustomers(toImport);
      showToast(`${n} pelanggan diimpor dari invoice`, 'success');
    } catch (error) {
      console.error('Failed to import customers', error);
      showToast('Gagal mengimpor pelanggan. Coba lagi.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const open = (id: string) => navigate(ROUTES.customer(id));

  return (
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
      <PageHeader
        title="Pelanggan"
        description="Daftar pelanggan, riwayat invoice, dan sisa tagihan masing-masing."
        actions={
          <Button icon={<Plus size={16} />} onClick={() => setAdding(true)}>
            Tambah pelanggan
          </Button>
        }
      />

      {toImport.length > 0 && (
        <Alert tone="info" className="mb-4 items-center">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Ada <strong>{toImport.length} pelanggan</strong> di invoice lama yang belum masuk daftar.
            </span>
            <Button size="sm" variant="secondary" icon={<Download size={14} />} loading={importing} onClick={runImport}>
              Impor dari invoice
            </Button>
          </div>
        </Alert>
      )}

      {loading ? (
        <div className="space-y-2" aria-busy="true" aria-label="Memuat pelanggan">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : customers.length === 0 ? (
        <EmptyState
          dashed
          icon={<Users size={26} />}
          title="Belum ada pelanggan"
          description="Simpan pelanggan sekali, lalu pilih saat membuat invoice."
          action={<Button icon={<Plus size={16} />} onClick={() => setAdding(true)}>Tambah pelanggan</Button>}
        />
      ) : (
        <>
          <Card padding="sm" className="mb-4">
            <Input
              type="search"
              leading={<Search size={16} />}
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Cari nama, email, atau nomor telepon…"
              aria-label="Cari pelanggan"
            />
          </Card>

          {shown.length === 0 ? (
            <EmptyState title="Tidak ada pelanggan yang cocok" description="Coba kata kunci lain." />
          ) : (
            <>
              {wide ? (
                <Table>
                  <THead>
                    <Tr>
                      <Th>Nama</Th>
                      <Th>Kontak</Th>
                      <Th align="right">Invoice</Th>
                      <Th align="right">Belum dibayar</Th>
                    </Tr>
                  </THead>
                  <TBody>
                    {shown.map(({ customer: c, stats }) => (
                      <Tr key={c.id} className="cursor-pointer" onClick={() => open(c.id)}>
                        <Td>
                          <Link to={ROUTES.customer(c.id)} className="font-semibold text-neutral-900 hover:text-primary-800" onClick={e => e.stopPropagation()}>
                            {c.name}
                          </Link>
                          {c.address && <p className="max-w-xs truncate text-xs text-neutral-500">{c.address}</p>}
                        </Td>
                        <Td className="text-neutral-600">
                          {c.email && <p className="truncate">{c.email}</p>}
                          {c.phone && <p className="text-xs text-neutral-500">{c.phone}</p>}
                          {!c.email && !c.phone && '—'}
                        </Td>
                        <Td align="right" className="tabular-nums">{stats.invoiceCount}</Td>
                        <Td align="right" className="font-semibold tabular-nums text-neutral-900">{money(stats.outstanding)}</Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              ) : (
                <ul className="space-y-2">
                  {shown.map(({ customer: c, stats }) => (
                    <li key={c.id}>
                      <Link to={ROUTES.customer(c.id)} className="block rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm active:bg-neutral-50">
                        <div className="flex items-start justify-between gap-3">
                          <p className="min-w-0 truncate font-semibold text-neutral-900">{c.name}</p>
                          <span className="shrink-0 text-xs text-neutral-500">{stats.invoiceCount} invoice</span>
                        </div>
                        <div className="mt-1 space-y-0.5 text-xs text-neutral-500">
                          {c.phone && <p className="flex items-center gap-1.5"><Phone size={12} aria-hidden /> {c.phone}</p>}
                          {c.email && <p className="flex items-center gap-1.5 truncate"><Mail size={12} aria-hidden /> {c.email}</p>}
                        </div>
                        {money(stats.outstanding) !== '—' && (
                          <p className="mt-2 text-sm">
                            <span className="text-neutral-500">Belum dibayar </span>
                            <span className="font-semibold text-neutral-900">{money(stats.outstanding)}</span>
                          </p>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}

      <CustomerFormModal open={adding} onClose={() => setAdding(false)} onSaved={c => c && open(c.id)} />
    </div>
  );
};

export default Customers;
