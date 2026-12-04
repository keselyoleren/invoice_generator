/** Wording of the invoice document, shared by the on-screen preview and the PDF. */
export const INVOICE_LABELS = {
  en: {
    invoice: 'INVOICE',
    settlementInvoice: 'SETTLEMENT INVOICE',
    from: 'From',
    billTo: 'Bill To',
    dates: 'Dates',
    invoiceDate: 'Invoice Date',
    dueDate: 'Due Date',
    description: 'Description',
    qty: 'Qty',
    price: 'Price',
    tax: 'Tax',
    amount: 'Amount',
    paymentInfo: 'Payment Info / Notes',
    terms: 'Terms & Conditions',
    subtotal: 'Subtotal',
    taxTotal: 'Tax Total',
    total: 'Total',
    downPayment: 'Down Payment',
    balanceDue: 'Balance Due',
    settlementFor: 'Settlement for',
    paid: 'Paid',
    thankYou: 'Thank you for your business!',
  },
  id: {
    invoice: 'INVOICE',
    settlementInvoice: 'INVOICE PELUNASAN',
    from: 'Dari',
    billTo: 'Tagihan Kepada',
    dates: 'Tanggal',
    invoiceDate: 'Tanggal Invoice',
    dueDate: 'Jatuh Tempo',
    description: 'Deskripsi',
    qty: 'Jml',
    price: 'Harga',
    tax: 'Pajak',
    amount: 'Jumlah',
    paymentInfo: 'Info Pembayaran / Catatan',
    terms: 'Syarat & Ketentuan',
    subtotal: 'Subtotal',
    taxTotal: 'Total Pajak',
    total: 'Total',
    downPayment: 'Uang Muka',
    balanceDue: 'Sisa Tagihan',
    settlementFor: 'Pelunasan untuk',
    paid: 'Telah Dibayar',
    thankYou: 'Terima kasih atas kepercayaan Anda!',
  },
} as const;

export type InvoiceLabels = (typeof INVOICE_LABELS)[keyof typeof INVOICE_LABELS];

/** Labels in the invoice's language (Indonesian for anything else). */
export const invoiceLabels = (language: string | undefined): InvoiceLabels =>
  INVOICE_LABELS[language === 'en' ? 'en' : 'id'];
