// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseOrder, type Order } from '../../shared/orderInvoice';

// Runs integrations/google-sheet/Tagihin.gs against a stand-in for the sheet
// and for createOrderInvoice (with the real order check).

const CODE = readFileSync('integrations/google-sheet/Tagihin.gs', 'utf8');
const HEADER = ['Waktu', 'Nama', 'WhatsApp', 'Alamat', 'Produk & Varian', 'Qty', 'Status', 'Keterangan', 'Invoice'];
const INVOICE = HEADER.indexOf('Invoice');

type Cell = string | number | Date;
const row = (waktu: Cell, nama: string, produk: string, extra: { qty?: number; status?: string; wa?: string; invoice?: string } = {}): Cell[] => [
  waktu, nama, extra.wa ?? '08110000001', 'Jl. Contoh 1', produk, extra.qty ?? 1, extra.status ?? 'DITERIMA', '', extra.invoice ?? '',
];

let rows: Cell[][];
let made: Map<string, { number: string; order: Order }>;
let respond: ((order: Order) => { status: number; body: string } | null) | null;
let onSleep: () => void;
let triggers: { handler: string }[];
let props: Record<string, string>;

const show = (v: Cell) => (v instanceof Date ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta' }).format(v) : String(v));

const script = () => {
  const context: Record<string, unknown> = {
    console: { error: () => {}, log: () => {} },
    SpreadsheetApp: {
      flush: () => {},
      getActive: () => ({
        getSpreadsheetTimeZone: () => 'Asia/Jakarta',
        getSheetByName: (name: string) =>
          name !== 'Pesanan'
            ? null
            : {
                getDataRange: () => ({
                  getValues: () => rows.map(r => [...r]),
                  getDisplayValues: () => rows.map(r => r.map(show)),
                }),
                getRange: (r: number, c: number) => ({
                  // A leading apostrophe makes a cell text and is not part of its value.
                  setValue: (v: string) => { rows[r - 1][c - 1] = v.replace(/^'/, ''); },
                }),
              },
      }),
    },
    LockService: { getUserLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props[k] ?? null }) },
    ScriptApp: {
      getProjectTriggers: () => triggers.map(t => ({ ...t, getHandlerFunction: () => t.handler })),
      deleteTrigger: (t: { handler: string }) => { triggers = triggers.filter(x => x.handler !== t.handler); },
      newTrigger: (handler: string) => ({ timeBased: () => ({ everyMinutes: () => ({ create: () => { triggers.push({ handler }); } }) }) }),
    },
    Utilities: {
      Charset: { UTF_8: 'utf8' },
      DigestAlgorithm: { SHA_256: 'sha256' },
      // Apps Script gives signed bytes.
      computeDigest: (_: string, text: string) => [...createHash('sha256').update(text).digest()].map(b => (b > 127 ? b - 256 : b)),
      formatDate: (d: Date, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(d),
      sleep: () => onSleep(),
    },
    UrlFetchApp: {
      fetch: (_: string, options: { payload: string; headers: Record<string, string> }) => {
        const reply = (status: number, body: string) => ({ getResponseCode: () => status, getContentText: () => body });
        if (options.headers['X-Tagihin-Key'] !== 'kunci') return reply(401, '{"error":"Kunci tidak cocok."}');
        const parsed = parseOrder(JSON.parse(options.payload));
        if ('problem' in parsed) return reply(400, JSON.stringify({ error: parsed.problem }));
        const custom = respond?.(parsed.order);
        if (custom) return reply(custom.status, custom.body);
        const known = made.get(parsed.order.orderId);
        if (known) return reply(200, JSON.stringify({ created: false, invoiceNumber: known.number }));
        const number = `INV/${made.size + 1}`;
        made.set(parsed.order.orderId, { number, order: parsed.order });
        return reply(201, JSON.stringify({ created: true, invoiceNumber: number }));
      },
    },
  };
  runInNewContext(CODE, context);
  return context as unknown as { tagihinPasang: () => void; tagihinBuatInvoice: () => void };
};

const run = () => script().tagihinBuatInvoice();
const invoices = () => rows.slice(1).map(r => r[INVOICE]);
const orders = () => [...made.values()].map(m => m.order);

beforeEach(() => {
  rows = [HEADER];
  made = new Map();
  respond = null;
  onSleep = () => {};
  triggers = [];
  props = { TAGIHIN_URL: 'https://example.test/createOrderInvoice', TAGIHIN_KEY: 'kunci' };
});

describe('Tagihin.gs', () => {
  it('makes one invoice per form submission and leaves out tests and refused items', () => {
    const sinta = new Date('2026-12-31T00:48:02+07:00');
    const rina = new Date('2026-12-31T06:10:37+07:00');
    rows.push(
      row('30/12/2026', 'TES - Budi Dummy', 'Keychain Lightstick - Armybomb (60k)'),
      row(sinta, 'Sinta', 'Phone Strap Bigbang - Gdragon (50k)', { wa: '08780000002' }),
      row(rina, 'Rina Sari', 'Keychain Bigbang - Daesung (80k)'),
      row(rina, 'Rina Sari', 'Keychain Daessong (60k)', { qty: 2 }),
      row(rina, 'Rina Sari', 'Hippers Zoa (50k)', { status: 'DITOLAK' }),
      ['', '', '', '', '', '', '', '', '']
    );
    run();
    expect(invoices()).toEqual(['', 'INV/1', 'INV/2', 'INV/2', '', '']);
    expect(orders()[0]).toMatchObject({ date: '2026-12-31', customer: { name: 'Sinta', phone: '08780000002', address: 'Jl. Contoh 1' } });
    expect(orders()[1].items).toEqual([
      { description: 'Keychain Bigbang - Daesung', quantity: 1, price: 80_000 },
      { description: 'Keychain Daessong', quantity: 2, price: 60_000 },
    ]);
    run();
    expect(made.size).toBe(2);
  });

  it('reads dates written as text', () => {
    rows.push(row('5/1/2027 0:48:02', 'Sinta', 'Keychain Zoa (60k)'));
    run();
    expect(orders()[0].date).toBe('2027-01-05');
  });

  it('marks what cannot be billed and picks it up once corrected', () => {
    rows.push(row('31/12/2026', 'Sinta', 'Keychain Zoa'));
    run();
    expect(invoices()[0]).toMatch(/^GAGAL: Harga tidak terbaca/);
    rows[1][4] = 'Keychain Zoa (60k)';
    run();
    expect(invoices()).toEqual(['INV/1']);
  });

  it('tries again after an outage without billing twice', () => {
    rows.push(row('31/12/2026', 'Sinta', 'Keychain Zoa (60k)'));
    respond = order => {
      made.set(order.orderId, { number: 'INV/9', order });
      return { status: 502, body: '<html>Bad gateway</html>' };
    };
    run();
    expect(invoices()[0]).toMatch(/^GAGAL: server tidak bisa dihubungi/);
    respond = null;
    run();
    expect(invoices()).toEqual(['INV/9']);
    expect(made.size).toBe(1);
  });

  it('waits for an order whose rows are still being written', () => {
    rows.push(row('31/12/2026', 'Sinta', 'Keychain Zoa (60k)'));
    onSleep = () => {
      onSleep = () => {};
      rows.push(row('31/12/2026', 'Sinta', 'Hippers Zoa (50k)'));
    };
    run();
    expect(invoices()).toEqual(['', '']);
    run();
    expect(invoices()).toEqual(['INV/1', 'INV/1']);
  });

  it('bills a second, identical order of the same day separately', () => {
    rows.push(row('31/12/2026', 'Sinta', 'Keychain Zoa (60k)'));
    run();
    rows.push(row('31/12/2026', 'Sinta', 'Keychain Zoa (60k)'));
    run();
    expect(invoices()).toEqual(['INV/1', 'INV/2']);
  });

  it('marks the right rows when the table is sorted while sending', () => {
    rows.push(row('30/12/2026', 'Sinta', 'Keychain Zoa (60k)'), row('31/12/2026', 'Rina', 'Hippers Zoa (50k)'));
    respond = () => {
      respond = null;
      rows = [rows[0], rows[2], rows[1]];
      return null;
    };
    run();
    expect(rows.slice(1).map(r => [r[1], r[INVOICE]])).toEqual([['Rina', 'INV/2'], ['Sinta', 'INV/1']]);
  });

  it('sets up one schedule and says what is missing', () => {
    rows.push(row('31/12/2026', 'Sinta', 'Keychain Zoa (60k)'));
    script().tagihinPasang();
    script().tagihinPasang();
    expect(triggers).toEqual([{ handler: 'tagihinBuatInvoice' }]);
    expect(invoices()).toEqual(['INV/1']);

    rows = [HEADER.slice(0, INVOICE)];
    expect(() => script().tagihinPasang()).toThrow(/Kolom "Invoice" tidak ada/);
    props = {};
    expect(() => script().tagihinPasang()).toThrow(/TAGIHIN_URL/);
  });
});
