"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.recomputeInvoiceTotals = void 0;
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const v2_1 = require("firebase-functions/v2");
const firestore_2 = require("firebase-functions/v2/firestore");
const logger = __importStar(require("firebase-functions/logger"));
const invoiceTotals_1 = require("../../shared/invoiceTotals");
const invoiceStatus_1 = require("../../shared/invoiceStatus");
// Same region as the Firestore database (us-west2): triggers must run where the data lives.
(0, v2_1.setGlobalOptions)({ region: 'us-west2', maxInstances: 10 });
(0, app_1.initializeApp)();
/**
 * What the server corrects in a stored invoice, or null when nothing: totals
 * that do not match the items (F2-07) and a status name from an earlier app
 * version (F2-08).
 */
const serverPatch = (data) => {
    const patch = { ...(0, invoiceTotals_1.totalsPatch)(data) };
    const status = (0, invoiceStatus_1.normalizeStatus)(data.status);
    if (data.status !== status)
        patch.status = status;
    return Object.keys(patch).length ? patch : null;
};
/**
 * Keeps an invoice's totals true to its items (F2-07) and its status a current
 * code (F2-08). The app never writes subtotal, taxTotal, total or balanceDue
 * (firestore.rules refuse them); after every create or update this computes
 * them, and clamps the down payment, with the same code the app uses for its
 * preview. A status from an earlier app version becomes its current code.
 *
 * Writing the result triggers this function once more; that run finds nothing
 * to change and stops.
 */
exports.recomputeInvoiceTotals = (0, firestore_2.onDocumentWritten)('organizations/{orgId}/invoices/{invoiceId}', async (event) => {
    const after = event.data?.after;
    if (!after?.exists || !serverPatch(after.data() ?? {}))
        return;
    // Recompute from the current document, not the event's copy: when edits come
    // quickly one after another, an older event must not store older totals.
    const written = await (0, firestore_1.getFirestore)().runTransaction(async (tx) => {
        const snap = await tx.get(after.ref);
        const patch = snap.exists ? serverPatch(snap.data() ?? {}) : null;
        if (patch)
            tx.update(after.ref, patch);
        return patch;
    });
    if (written)
        logger.debug('Invoice corrected', { path: after.ref.path, ...written });
});
//# sourceMappingURL=index.js.map