"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.totalsPatch = exports.calculateTotals = exports.SERVER_TOTAL_FIELDS = void 0;
const invoiceStatus_1 = require("./invoiceStatus");
/** Fields only the server writes. Keep in sync with `invoiceServerKeys()` in firestore.rules. */
exports.SERVER_TOTAL_FIELDS = ['subtotal', 'taxTotal', 'total', 'balanceDue'];
/** Every field the server sets: the totals plus the normalized down payment. */
const COMPUTED_FIELDS = [...exports.SERVER_TOTAL_FIELDS, 'downPaymentPercentage', 'downPaymentAmount'];
/**
 * A finite number, or 0 for anything else (missing, NaN, Infinity, words).
 * Numeric text such as "2" counts as its number, as it always did in the app,
 * so older invoices keep the totals they had.
 */
const num = (v) => {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    return typeof n === 'number' && Number.isFinite(n) ? n : 0;
};
const lineItems = (items) => Array.isArray(items)
    ? items.map(item => {
        const i = item && typeof item === 'object' ? item : {};
        return { quantity: num(i.quantity), price: num(i.price), tax: num(i.tax) };
    })
    : [];
/**
 * Subtotal, tax and total from the line items, plus the down payment and the
 * balance still due. A down payment (the part already paid) only applies to a
 * partially paid invoice (`Dp` in earlier versions);
 * it is clamped to 0–100% of the total. Values that are not numbers count as 0.
 */
const calculateTotals = (data) => {
    const items = lineItems(data.items);
    const subtotal = items.reduce((sum, item) => sum + item.quantity * item.price, 0);
    const taxTotal = items.reduce((sum, item) => sum + (item.quantity * item.price * item.tax) / 100, 0);
    const total = subtotal + taxTotal;
    let downPaymentPercentage = num(data.downPaymentPercentage);
    let downPaymentAmount = num(data.downPaymentAmount);
    if ((0, invoiceStatus_1.normalizeStatus)(data.status) === 'partially_paid') {
        if (data.downPaymentMode === 'amount') {
            downPaymentAmount = Math.min(Math.max(downPaymentAmount, 0), total);
            downPaymentPercentage = total > 0 ? (downPaymentAmount / total) * 100 : 0;
        }
        else {
            downPaymentPercentage = Math.min(Math.max(downPaymentPercentage, 0), 100);
            downPaymentAmount = (total * downPaymentPercentage) / 100;
        }
    }
    else {
        downPaymentPercentage = 0;
        downPaymentAmount = 0;
    }
    const balanceDue = Math.max(total - downPaymentAmount, 0);
    return { subtotal, taxTotal, total, downPaymentPercentage, downPaymentAmount, balanceDue };
};
exports.calculateTotals = calculateTotals;
/**
 * The fields of a stored invoice that differ from what its items and down
 * payment add up to, or null when everything already matches. Computing again
 * from the result gives the same numbers, so writing the patch back to the
 * document settles after one round.
 */
const totalsPatch = (doc) => {
    const totals = (0, exports.calculateTotals)(doc);
    const patch = {};
    for (const key of COMPUTED_FIELDS) {
        if (doc[key] !== totals[key])
            patch[key] = totals[key];
    }
    return Object.keys(patch).length ? patch : null;
};
exports.totalsPatch = totalsPatch;
//# sourceMappingURL=invoiceTotals.js.map