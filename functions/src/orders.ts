import { createHash, timingSafeEqual } from 'node:crypto';
import { getFirestore } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { nameKey, whatsappNumber } from '../../shared/contact';
import { formatInvoiceNumber, invoiceNumberKey, normalizeNumbering, numberingPeriod } from '../../shared/invoiceNumber';
import { invoiceFromOrder, parseOrder, type Order } from '../../shared/orderInvoice';

/** Shared with the Apps Script of the order sheet. Set with `firebase functions:secrets:set ORDER_WEBHOOK_KEY`. */
const ORDER_WEBHOOK_KEY = defineSecret('ORDER_WEBHOOK_KEY');
/** Workspace that gets the invoices, from functions/.env. The caller cannot choose it. */
const orderOrgId = () => (process.env.ORDER_ORG_ID ?? '').trim();

const MIN_KEY_LENGTH = 32;
const MAX_NUMBER_ATTEMPTS = 50;

const webhookKey = () => {
  try {
    return ORDER_WEBHOOK_KEY.value().trim();
  } catch {
    return '';
  }
};

const sha256 = (value: string) => createHash('sha256').update(value).digest();
/** Compares hashes, so neither the content nor the length of the key shows in the timing. */
const sameKey = (given: string, expected: string) => timingSafeEqual(sha256(given), sha256(expected));

/** The same order always maps to the same document: sending it again finds the invoice already made. */
const invoiceIdOf = (orderId: string) => `order${sha256(orderId).toString('hex').slice(0, 32)}`;

/** Something in the workspace to put right first; the message is shown in the sheet. */
class OrderRefused extends Error {}

const createDraft = async (orgId: string, order: Order) => {
  const db = getFirestore();
  const orgRef = db.doc(`organizations/${orgId}`);
  const invoices = orgRef.collection('invoices');
  const customers = orgRef.collection('customers');
  const invoiceRef = invoices.doc(invoiceIdOf(order.orderId));

  // Number, customer and invoice in one transaction: no gaps in the numbers and
  // no half-made orders. All reads come before the writes.
  return db.runTransaction(async tx => {
    const [existing, orgSnap] = await Promise.all([tx.get(invoiceRef), tx.get(orgRef)]);
    if (existing.exists) {
      return { created: false, invoiceId: invoiceRef.id, invoiceNumber: String(existing.get('invoiceNumber') ?? '') };
    }
    const org = orgSnap.data();
    if (!org) throw new OrderRefused('Workspace tujuan tidak ditemukan. Periksa ORDER_ORG_ID.');

    // Same sequence as the app (src/services/invoiceNumber.ts).
    const numbering = normalizeNumbering(org.numbering);
    const counterRef = orgRef.collection('counters').doc(`invoice-${numberingPeriod(numbering.reset, order.date)}`);
    let seq = Number((await tx.get(counterRef)).get('seq') ?? 0);
    let invoiceNumber = '';
    for (let attempt = 0; attempt < MAX_NUMBER_ATTEMPTS && !invoiceNumber; attempt++) {
      const candidate = formatInvoiceNumber(numbering.format, order.date, ++seq);
      const [byKey, byExact] = await Promise.all([
        tx.get(invoices.where('invoiceNumberKey', '==', invoiceNumberKey(candidate)).limit(1)),
        // Invoices saved before invoiceNumberKey existed only have the number itself.
        tx.get(invoices.where('invoiceNumber', '==', candidate).limit(1)),
      ]);
      if (byKey.empty && byExact.empty) invoiceNumber = candidate;
    }
    if (!invoiceNumber) throw new OrderRefused('Tidak bisa membuat nomor invoice baru. Periksa format penomoran di Pengaturan.');

    // The same name is the same customer unless both have a phone number and those differ.
    const key = nameKey(order.customer.name);
    const phone = whatsappNumber(order.customer.phone);
    const sameName = await tx.get(customers.where('nameKey', '==', key).limit(20));
    const known =
      sameName.docs.find(d => phone && whatsappNumber(d.get('phone')) === phone) ??
      sameName.docs.find(d => !phone || !whatsappNumber(d.get('phone')));

    const now = new Date().toISOString();
    const createdBy = String(org.ownerId ?? '');
    const customerRef = known?.ref ?? customers.doc();
    if (!known) {
      tx.create(customerRef, { ...order.customer, email: '', nameKey: key, createdAt: now, updatedAt: now, createdBy });
    }
    tx.set(counterRef, { seq, updatedAt: now });
    tx.create(
      invoiceRef,
      invoiceFromOrder(order, org, {
        invoiceNumber,
        invoiceNumberKey: invoiceNumberKey(invoiceNumber),
        customerId: customerRef.id,
        createdBy,
        now,
      })
    );
    return { created: true, invoiceId: invoiceRef.id, invoiceNumber };
  });
};

/**
 * Makes a draft invoice of an order from the Google Sheet. Called by the
 * sheet's Apps Script (integrations/google-sheet/Tagihin.gs), which has no user
 * to sign in with, so it proves itself with a shared key. Sending an order
 * again returns the invoice already made for it.
 */
export const createOrderInvoice = onRequest({ secrets: [ORDER_WEBHOOK_KEY], invoker: 'public', maxInstances: 3 }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Gunakan POST.' });
    return;
  }
  const expected = webhookKey();
  const orgId = orderOrgId();
  if (expected.length < MIN_KEY_LENGTH || !/^[A-Za-z0-9_-]{1,128}$/.test(orgId)) {
    logger.error('createOrderInvoice is not set up: ORDER_WEBHOOK_KEY (32+ characters) and ORDER_ORG_ID are required');
    res.status(503).json({ error: 'Integrasi pesanan belum dikonfigurasi di server.' });
    return;
  }
  if (!sameKey(req.get('x-tagihin-key') ?? '', expected)) {
    res.status(401).json({ error: 'Kunci tidak cocok.' });
    return;
  }

  const parsed = parseOrder(req.body);
  if ('problem' in parsed) {
    res.status(400).json({ error: parsed.problem });
    return;
  }
  try {
    const result = await createDraft(orgId, parsed.order);
    logger.info('Order invoice', { orgId, ...result });
    res.status(result.created ? 201 : 200).json(result);
  } catch (error) {
    if (error instanceof OrderRefused) {
      res.status(409).json({ error: error.message });
      return;
    }
    logger.error('Creating an order invoice failed', { orgId, error: String(error) });
    res.status(500).json({ error: 'Server gagal membuat invoice. Akan dicoba lagi.' });
  }
});
