import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Alert, Button, Field, Modal, Select, Skeleton } from '../ui';
import { useAuth } from '../../context/AuthContext';
import { useOrders } from '../../context/orders';
import { useProducts } from '../../context/products';
import { GoogleSheetsError, readRows } from '../../services/googleSheets';
import { columnValues, guessAcceptedStatus, guessColumns, guessTab, orderTotal, readOrders, REQUIRED_FIELDS, type Cell, type ReadOrders } from '../../utils/sheetOrders';
import { formatCurrency } from '../../utils/format';
import { ORDER_FIELDS, type OrderField } from '../../types/order';
import OrderItems from './OrderItems';

const FIELD_LABELS: Record<OrderField, string> = {
  time: 'Waktu pesan',
  name: 'Nama pelanggan',
  phone: 'WhatsApp / telepon',
  email: 'Email',
  address: 'Alamat',
  product: 'Produk',
  quantity: 'Jumlah',
  price: 'Harga satuan',
  status: 'Status',
};

export interface PickedSheet {
  id: string;
  name: string;
  tabs: { title: string; header: Cell[] }[];
}

interface ConnectSheetModalProps {
  /** The spreadsheet just picked; null keeps the dialog closed. */
  picked: PickedSheet | null;
  onClose: () => void;
}

/** A test order someone sent to try the form: left unticked, still there to choose. */
const looksLikeTest = (name: string) => /^tes(t|ting)?\b/i.test(name);

/**
 * Shows which tab and columns were recognized and the orders found, and
 * connects the sheet. The recognized settings are usually right, so they can
 * be changed but do not have to be looked at.
 */
const ConnectSheetModal = ({ picked, onClose }: ConnectSheetModalProps) => {
  const { user } = useAuth();
  const { products } = useProducts();
  const { imports, connect } = useOrders();
  const uid = user?.uid ?? '';
  const [tab, setTab] = useState('');
  const [rows, setRows] = useState<Cell[][] | null>(null);
  const [columns, setColumns] = useState<Partial<Record<OrderField, string>>>({});
  const [acceptedStatus, setAcceptedStatus] = useState('');
  const [found, setFound] = useState<ReadOrders | null>(null);
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const [showColumns, setShowColumns] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (picked) setTab(guessTab(picked.tabs));
  }, [picked]);

  // The chosen tab, with its columns recognized.
  useEffect(() => {
    if (!picked || !tab || !uid) return;
    let cancelled = false;
    setRows(null);
    setFound(null);
    setError(null);
    readRows(uid, picked.id, tab)
      .then(values => {
        if (cancelled) return;
        const guessed = guessColumns(values[0] ?? []);
        setColumns(guessed);
        setAcceptedStatus(guessAcceptedStatus(columnValues(values, guessed.status)));
        setShowColumns(REQUIRED_FIELDS.some(f => !guessed[f]));
        setRows(values);
      })
      .catch(e => {
        if (!cancelled) setError(e instanceof GoogleSheetsError ? e.message : 'Sheet tidak bisa dibaca. Coba lagi.');
      });
    return () => {
      cancelled = true;
    };
  }, [picked, tab, uid]);

  const missing = REQUIRED_FIELDS.filter(f => !columns[f]);
  const importsRef = useRef(imports);
  importsRef.current = imports;
  useEffect(() => {
    if (!rows) return;
    let cancelled = false;
    void readOrders(rows, { columns, acceptedStatus }, products, importsRef.current).then(result => {
      if (cancelled) return;
      setFound(result);
      setUnticked(new Set(result.orders.filter(o => looksLikeTest(o.customer.name)).map(o => o.groupId)));
    });
    return () => {
      cancelled = true;
    };
  }, [rows, columns, acceptedStatus, products]);

  const titles = useMemo(() => (rows?.[0] ?? []).map(c => String(c ?? '').trim()).filter(Boolean), [rows]);
  const statuses = useMemo(() => (rows ? columnValues(rows, columns.status) : []), [rows, columns.status]);
  const orders = found?.orders ?? [];
  const chosen = orders.filter(o => !unticked.has(o.groupId));

  const toggle = (groupId: string) =>
    setUnticked(prev => {
      const next = new Set(prev);
      if (!next.delete(groupId)) next.add(groupId);
      return next;
    });

  const save = async () => {
    if (!picked) return;
    setSaving(true);
    setError(null);
    try {
      const used = Object.fromEntries(Object.entries(columns).filter(([, title]) => title));
      await connect(
        { spreadsheetId: picked.id, spreadsheetName: picked.name, tab, columns: used, acceptedStatus: columns.status ? acceptedStatus : '' },
        chosen,
        orders.filter(o => unticked.has(o.groupId))
      );
      onClose();
    } catch (e) {
      console.error('Failed to connect the order sheet', e);
      setError('Gagal menyimpan. Draf yang sudah dibuat tidak akan dibuat dua kali; coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!picked}
      onClose={() => !saving && onClose()}
      size="lg"
      title="Hubungkan sheet pesanan"
      description={picked?.name}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button onClick={save} loading={saving} disabled={!found || missing.length > 0}>
            {chosen.length ? `Hubungkan & buat ${chosen.length} draf` : 'Hubungkan'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tab pesanan">
            <Select value={tab} onChange={e => setTab(e.target.value)} disabled={saving}>
              {picked?.tabs.map(t => (
                <option key={t.title} value={t.title}>{t.title}</option>
              ))}
            </Select>
          </Field>
          {columns.status && statuses.length > 0 && (
            <Field label="Buat draf untuk status">
              <Select value={acceptedStatus} onChange={e => setAcceptedStatus(e.target.value)} disabled={saving}>
                <option value="">Semua status</option>
                {statuses.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </Field>
          )}
        </div>

        {rows && (
          <div className="rounded-xl border border-neutral-200">
            <button
              type="button"
              onClick={() => setShowColumns(v => !v)}
              aria-expanded={showColumns}
              className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
            >
              <span className="min-w-0">
                <span className="font-medium text-neutral-900">Kolom</span>{' '}
                <span className={missing.length ? 'text-danger-700' : 'text-neutral-500'}>
                  {missing.length ? `Pilih kolom ${missing.map(f => FIELD_LABELS[f].toLowerCase()).join(', ')}` : 'dikenali otomatis'}
                </span>
              </span>
              <ChevronDown size={16} className={`shrink-0 text-neutral-400 transition ${showColumns ? 'rotate-180' : ''}`} aria-hidden />
            </button>
            {showColumns && (
              <div className="grid gap-3 border-t border-neutral-200 p-3 sm:grid-cols-2">
                {ORDER_FIELDS.map(field => (
                  <Field key={field} label={FIELD_LABELS[field]} optional={!REQUIRED_FIELDS.includes(field)}>
                    <Select value={columns[field] ?? ''} onChange={e => setColumns(prev => ({ ...prev, [field]: e.target.value }))} disabled={saving}>
                      <option value="">Tidak ada</option>
                      {titles.map(title => (
                        <option key={title} value={title}>{title}</option>
                      ))}
                    </Select>
                  </Field>
                ))}
              </div>
            )}
          </div>
        )}

        {!found && !error && <Skeleton className="h-24 w-full" />}
        {found && missing.length === 0 && (
          <section aria-label="Pesanan yang ditemukan">
            <h3 className="text-sm font-semibold text-neutral-900">
              {orders.length ? `${orders.length} pesanan belum punya invoice` : 'Belum ada pesanan baru'}
            </h3>
            <p className="mt-0.5 text-xs text-neutral-500">
              {orders.length
                ? 'Yang dicentang langsung dibuatkan draf; yang tidak, dilewati. Pesanan berikutnya otomatis.'
                : 'Pesanan berikutnya otomatis dibuatkan draf.'}
            </p>
            {orders.length > 0 && (
              <ul className="mt-2 max-h-72 divide-y divide-neutral-100 overflow-y-auto rounded-xl border border-neutral-200">
                {orders.map(order => (
                  <li key={order.groupId}>
                    <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-neutral-50">
                      <input
                        type="checkbox"
                        checked={!unticked.has(order.groupId)}
                        onChange={() => toggle(order.groupId)}
                        disabled={saving}
                        className="mt-1 h-4 w-4 shrink-0 rounded border-neutral-300 accent-primary-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-neutral-900">{order.customer.name}</span>
                        <OrderItems items={order.items} />
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-neutral-900">{formatCurrency(orderTotal(order), 'idr')}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {found.problems.length > 0 && (
              <Alert tone="warning" className="mt-3">
                {found.problems.length} pesanan belum bisa dibuatkan draf. Contoh, baris {found.problems[0].row} ({found.problems[0].name}):{' '}
                {found.problems[0].message}
              </Alert>
            )}
          </section>
        )}
      </div>
    </Modal>
  );
};

export default ConnectSheetModal;
