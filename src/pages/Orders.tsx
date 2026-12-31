import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, ExternalLink, FileSpreadsheet, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useInvoices } from '../context/InvoiceContext';
import { useOrders } from '../context/orders';
import { useToast } from '../context/ToastContext';
import { ROUTES } from '../config/navigation';
import ConfirmDialog from '../components/ConfirmDialog';
import ConnectSheetModal, { type PickedSheet } from '../components/orders/ConnectSheetModal';
import OrderItems from '../components/orders/OrderItems';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Skeleton, StatusBadge } from '../components/ui';
import { GoogleSheetsError, hasGoogleAccess, pickSpreadsheet, preloadGoogle, readTabs, requestGoogleAccess } from '../services/googleSheets';
import { displayStatus, todayIn } from '../../shared/invoiceStatus';

const PAGE_SIZE = 25;

/** Orders from a Google Form: connect its sheet once, and every order becomes a draft invoice. */
const Orders: React.FC = () => {
  const { user } = useAuth();
  const { invoices, loading: invoicesLoading } = useInvoices();
  const orders = useOrders();
  const { showToast } = useToast();
  const { sheet, configured, canConnect, canImport, problems, imports } = orders;
  const [picked, setPicked] = useState<PickedSheet | null>(null);
  const [picking, setPicking] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [redoing, setRedoing] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [today] = useState(() => todayIn());

  useEffect(() => {
    if (configured) void preloadGoogle();
  }, [configured]);

  const byId = useMemo(() => new Map(invoices.map(inv => [inv.id, inv])), [invoices]);

  const pick = async () => {
    if (!user) return;
    setPicking(true);
    try {
      if (!hasGoogleAccess(user.uid)) await requestGoogleAccess(user.uid);
      const file = await pickSpreadsheet(user.uid);
      if (!file) return;
      const tabs = await readTabs(user.uid, file.id);
      if (!tabs.length) throw new GoogleSheetsError('no-tab', 'File itu tidak punya tab yang bisa dibaca.');
      setPicked({ ...file, tabs });
    } catch (error) {
      if (!(error instanceof GoogleSheetsError)) console.error('Failed to pick a sheet', error);
      showToast(error instanceof GoogleSheetsError ? error.message : 'Gagal membuka Google Sheet. Coba lagi.', 'error');
    } finally {
      setPicking(false);
    }
  };

  const disconnect = async () => {
    setDisconnecting(true);
    try {
      await orders.disconnect();
      setConfirmDisconnect(false);
      showToast('Sambungan sheet diputus', 'success');
    } catch (error) {
      console.error('Failed to disconnect the order sheet', error);
      showToast('Gagal memutus sambungan. Coba lagi.', 'error');
    } finally {
      setDisconnecting(false);
    }
  };

  const redo = async (id: string) => {
    setRedoing(id);
    try {
      await orders.redo(id);
    } catch (error) {
      console.error('Failed to redo an order', error);
      showToast('Gagal memproses ulang pesanan. Coba lagi.', 'error');
    } finally {
      setRedoing(null);
    }
  };

  const status = orders.checking
    ? 'Memeriksa pesanan…'
    : orders.hasAccess
      ? `Diperiksa tiap menit selama aplikasi terbuka${
          orders.lastCheckedAt ? `, terakhir ${orders.lastCheckedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}` : ''
        }.`
      : 'Klik "Ambil pesanan" untuk memeriksa pesanan baru.';

  return (
    <div className="mx-auto max-w-4xl px-3 py-5 sm:px-6 sm:py-8">
      <PageHeader
        title="Pesanan"
        description="Pesanan dari Google Form langsung menjadi draf invoice."
        actions={
          sheet &&
          configured &&
          canImport && (
            <Button icon={<RefreshCw size={16} />} loading={orders.checking} onClick={orders.check}>
              Ambil pesanan
            </Button>
          )
        }
      />

      {orders.loading ? (
        <div className="space-y-2" aria-busy="true" aria-label="Memuat pesanan">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : (
        <div className="space-y-4">
          {!configured && (
            <Alert tone="warning">Koneksi Google Sheet belum diaktifkan di aplikasi ini. Admin aplikasi perlu mengisi VITE_GOOGLE_CLIENT_ID.</Alert>
          )}

          {sheet ? (
            <Card padding="sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700" aria-hidden="true">
                    <FileSpreadsheet size={18} />
                  </span>
                  <div className="min-w-0">
                    <a
                      href={`https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheet.spreadsheetId)}/edit`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex max-w-full items-center gap-1.5 font-medium text-neutral-900 hover:underline"
                    >
                      <span className="truncate">{sheet.spreadsheetName || 'Google Sheet'}</span>
                      <ExternalLink size={14} className="shrink-0 text-neutral-400" aria-hidden />
                    </a>
                    <p className="text-xs text-neutral-500">
                      Tab {sheet.tab}
                      {sheet.acceptedStatus ? `, status ${sheet.acceptedStatus}` : ''}. {canImport && configured ? status : ''}
                    </p>
                  </div>
                </div>
                {canConnect && (
                  <div className="flex shrink-0 gap-2">
                    <Button size="sm" variant="secondary" onClick={pick} loading={picking} disabled={!configured}>
                      Ganti sheet
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirmDisconnect(true)}>
                      Putuskan
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          ) : (
            <EmptyState
              dashed
              icon={<ClipboardList size={26} />}
              title="Hubungkan Google Form Anda"
              description={
                canConnect
                  ? 'Pilih Google Sheet tempat hasil form tercatat. Aplikasi hanya bisa membuka sheet yang Anda pilih.'
                  : 'Pemilik atau admin workspace perlu menghubungkan Google Sheet hasil form lebih dulu.'
              }
              action={
                canConnect && (
                  <Button icon={<FileSpreadsheet size={16} />} onClick={pick} loading={picking} disabled={!configured}>
                    Hubungkan Google Sheet
                  </Button>
                )
              }
            />
          )}

          {sheet && orders.error && <Alert tone="danger">{orders.error}</Alert>}

          {problems.length > 0 && (
            <Alert tone="warning">
              <p className="font-semibold">{problems.length} pesanan perlu dibetulkan di sheet</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {problems.slice(0, 10).map(p => (
                  <li key={p.row}>
                    Baris {p.row}, {p.name}: {p.message}
                  </li>
                ))}
              </ul>
              {problems.length > 10 && <p className="mt-1">dan {problems.length - 10} lainnya.</p>}
            </Alert>
          )}

          {imports.length > 0 && (
            <section aria-labelledby="handled-orders">
              <h2 id="handled-orders" className="mb-2 text-sm font-semibold text-neutral-900">Pesanan yang sudah diproses</h2>
              <ul className="divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-100 bg-white shadow-sm">
                {imports.slice(0, limit).map(done => {
                  const invoice = done.invoiceId ? byId.get(done.invoiceId) : undefined;
                  const deleted = !!done.invoiceId && !invoice && !invoicesLoading;
                  return (
                    <li key={done.id} className="flex items-center justify-between gap-4 px-4 py-3">
                      <span className="min-w-0">
                        <span className="block font-medium text-neutral-900">{done.customerName}</span>
                        <OrderItems items={done.items} />
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        {invoice ? (
                          <>
                            <Link to={ROUTES.invoice(invoice.id)} className="text-sm font-semibold text-primary-700 hover:underline">
                              {invoice.invoiceNumber}
                            </Link>
                            <StatusBadge status={displayStatus(invoice, today)} />
                          </>
                        ) : (
                          (deleted || !done.invoiceId) && (
                            <>
                              <Badge>{deleted ? 'Invoice dihapus' : 'Dilewati'}</Badge>
                              {canImport && sheet && configured && (
                                <Button size="sm" variant="ghost" loading={redoing === done.id} disabled={!!redoing} onClick={() => redo(done.id)}>
                                  Buat draf
                                </Button>
                              )}
                            </>
                          )
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {imports.length > limit && (
                <div className="mt-3 flex justify-center">
                  <Button variant="secondary" size="sm" onClick={() => setLimit(n => n + PAGE_SIZE)}>Tampilkan lagi</Button>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      <ConnectSheetModal picked={picked} onClose={() => setPicked(null)} />
      <ConfirmDialog
        open={confirmDisconnect}
        title="Putuskan sheet ini?"
        description="Pesanan baru tidak lagi dibuatkan draf. Invoice yang sudah ada dan isi sheet tidak berubah."
        confirmLabel="Putuskan"
        loading={disconnecting}
        onConfirm={disconnect}
        onCancel={() => setConfirmDisconnect(false)}
      />
    </div>
  );
};

export default Orders;
