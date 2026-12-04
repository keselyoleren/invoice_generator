import { normalizeStatus } from './invoiceStatus';

/**
 * Invoice totals. Shared by the app (live preview) and Cloud Functions (the
 * stored values), so both compute exactly the same numbers.
 *
 * Self-contained on purpose: functions/ compiles shared/ on its own, so it
 * must not import anything from src/.
 */

export interface InvoiceTotals {
  subtotal: number;
  taxTotal: number;
  total: number;
  downPaymentPercentage: number;
  downPaymentAmount: number;
  balanceDue: number;
}

/**
 * The fields totals are computed from. Typed loosely because on the server
 * they come straight from a document any member could have written.
 */
export interface TotalsInput {
  items?: unknown;
  status?: unknown;
  downPaymentMode?: unknown;
  downPaymentPercentage?: unknown;
  downPaymentAmount?: unknown;
  /** Sum of the recorded payments (F5-05), written by the server. */
  amountPaid?: unknown;
}

/** Fields only the server writes. Keep in sync with `invoiceServerKeys()` in firestore.rules. */
export const SERVER_TOTAL_FIELDS = ['subtotal', 'taxTotal', 'total', 'balanceDue'] as const;

/** Every field the server sets: the totals plus the normalized down payment. */
const COMPUTED_FIELDS = [...SERVER_TOTAL_FIELDS, 'downPaymentPercentage', 'downPaymentAmount'] as const;

/**
 * A finite number, or 0 for anything else (missing, NaN, Infinity, words).
 * Numeric text such as "2" counts as its number, as it always did in the app,
 * so older invoices keep the totals they had.
 */
const num = (v: unknown): number => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
};

const lineItems = (items: unknown): { quantity: number; price: number; tax: number }[] =>
  Array.isArray(items)
    ? items.map(item => {
        const i = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        return { quantity: num(i.quantity), price: num(i.price), tax: num(i.tax) };
      })
    : [];

/**
 * Subtotal, tax and total from the line items, plus the down payment and the
 * balance still due: the total less what was paid (recorded payments and a
 * down payment of an earlier version). A down payment only applies to a
 * partially paid invoice (`Dp` in earlier versions); it is clamped to 0–100%
 * of the total. Values that are not numbers count as 0.
 */
export const calculateTotals = (data: TotalsInput): InvoiceTotals => {
  const items = lineItems(data.items);
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.price, 0);
  const taxTotal = items.reduce((sum, item) => sum + (item.quantity * item.price * item.tax) / 100, 0);
  const total = subtotal + taxTotal;

  let downPaymentPercentage = num(data.downPaymentPercentage);
  let downPaymentAmount = num(data.downPaymentAmount);

  if (normalizeStatus(data.status) === 'partially_paid') {
    if (data.downPaymentMode === 'amount') {
      downPaymentAmount = Math.min(Math.max(downPaymentAmount, 0), total);
      downPaymentPercentage = total > 0 ? (downPaymentAmount / total) * 100 : 0;
    } else {
      downPaymentPercentage = Math.min(Math.max(downPaymentPercentage, 0), 100);
      downPaymentAmount = (total * downPaymentPercentage) / 100;
    }
  } else {
    downPaymentPercentage = 0;
    downPaymentAmount = 0;
  }

  const amountPaid = Math.max(num(data.amountPaid), 0);
  const balanceDue = Math.max(total - downPaymentAmount - amountPaid, 0);

  return { subtotal, taxTotal, total, downPaymentPercentage, downPaymentAmount, balanceDue };
};

/**
 * The fields of a stored invoice that differ from what its items and down
 * payment add up to, or null when everything already matches. Computing again
 * from the result gives the same numbers, so writing the patch back to the
 * document settles after one round.
 */
export const totalsPatch = (doc: Record<string, unknown>): Partial<InvoiceTotals> | null => {
  const totals = calculateTotals(doc);
  const patch: Partial<InvoiceTotals> = {};
  for (const key of COMPUTED_FIELDS) {
    if (doc[key] !== totals[key]) patch[key] = totals[key];
  }
  return Object.keys(patch).length ? patch : null;
};
