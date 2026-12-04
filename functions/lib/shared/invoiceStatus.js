"use strict";
/**
 * Invoice status lifecycle (F2-08). Shared by the app and Cloud Functions.
 *
 * Stored as language-neutral codes; the app translates them for display.
 * `overdue` is never stored: it is derived from the due date (see displayStatus).
 *
 * Self-contained on purpose: functions/ compiles this file on its own.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.displayStatus = exports.todayIn = exports.isOpenStatus = exports.normalizeStatus = exports.isInvoiceStatus = exports.INVOICE_STATUSES = void 0;
exports.INVOICE_STATUSES = ['draft', 'sent', 'partially_paid', 'paid', 'void'];
/**
 * Status names of earlier app versions. The first version already stored
 * draft/sent/paid, which are current codes.
 */
const LEGACY_STATUSES = {
    Dp: 'partially_paid',
    'Belum Terbayar': 'sent',
    Lunas: 'paid',
};
const isInvoiceStatus = (value) => typeof value === 'string' && exports.INVOICE_STATUSES.includes(value);
exports.isInvoiceStatus = isInvoiceStatus;
/** The current code for a stored status; anything unknown counts as sent (billed, unpaid). */
const normalizeStatus = (value) => {
    if ((0, exports.isInvoiceStatus)(value))
        return value;
    if (typeof value === 'string') {
        if (value in LEGACY_STATUSES)
            return LEGACY_STATUSES[value];
        const lower = value.trim().toLowerCase();
        if ((0, exports.isInvoiceStatus)(lower))
            return lower;
    }
    return 'sent';
};
exports.normalizeStatus = normalizeStatus;
/** Statuses that still expect a payment, so can become overdue. */
const isOpenStatus = (status) => status === 'sent' || status === 'partially_paid';
exports.isOpenStatus = isOpenStatus;
/**
 * Today as YYYY-MM-DD, the format invoices store their dates in. Without a time
 * zone it is the local date of the device (the browser); the server passes one.
 */
const todayIn = (timeZone, now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
exports.todayIn = todayIn;
/**
 * The status to show: `overdue` for a sent or partially paid invoice whose due
 * date has passed (an invoice due today is not overdue yet), else the stored one.
 */
const displayStatus = (invoice, today) => {
    const status = (0, exports.normalizeStatus)(invoice.status);
    const due = typeof invoice.dueDate === 'string' ? invoice.dueDate : '';
    return (0, exports.isOpenStatus)(status) && /^\d{4}-\d{2}-\d{2}$/.test(due) && due < today ? 'overdue' : status;
};
exports.displayStatus = displayStatus;
//# sourceMappingURL=invoiceStatus.js.map