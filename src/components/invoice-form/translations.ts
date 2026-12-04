/** Labels of the invoice form in the invoice's language (Indonesian or English). */

interface Translations {
  [key: string]: {
    en: string;
    id: string;
  };
}

export const translations: Translations = {
  businessInfo: {
    en: 'Business Information',
    id: 'Informasi Bisnis'
  },
  customerInfo: {
    en: 'Customer Information',
    id: 'Informasi Pelanggan'
  },
  logoUrl: {
    en: 'Logo URL',
    id: 'URL Logo'
  },
  businessName: {
    en: 'Business Name',
    id: 'Nama Bisnis'
  },
  email: {
    en: 'Email',
    id: 'Email'
  },
  address: {
    en: 'Address',
    id: 'Alamat'
  },
  phone: {
    en: 'Phone',
    id: 'Telepon'
  },
  customerName: {
    en: 'Customer Name',
    id: 'Nama Pelanggan'
  },
  invoiceNumber: {
    en: 'Invoice Number',
    id: 'Nomor Invoice'
  },
  date: {
    en: 'Date',
    id: 'Tanggal'
  },
  dueDate: {
    en: 'Due Date',
    id: 'Jatuh Tempo'
  },
  status: {
    en: 'Status',
    id: 'Status'
  },
  invoiceItems: {
    en: 'Invoice Items',
    id: 'Item Invoice'
  },
  description: {
    en: 'Description',
    id: 'Deskripsi'
  },
  quantity: {
    en: 'Quantity',
    id: 'Jumlah'
  },
  price: {
    en: 'Price',
    id: 'Harga'
  },
  taxTotal: {
    en: 'Tax',
    id: 'Pajak'
  },
  tax: {
    en: 'Tax %',
    id: 'PPN %'
  },
  total: {
    en: 'Total',
    id: 'Total'
  },
  action: {
    en: 'Action',
    id: 'Aksi'
  },
  addItem: {
    en: 'Add Item',
    id: 'Tambah Item'
  },
  bankTransfer: {
    en: 'Bank Transfer',
    id: 'Transfer Bank'
  },
  termsConditions: {
    en: 'Terms & Conditions',
    id: 'Syarat & Ketentuan'
  },
  saveInvoice: {
    en: 'Save Invoice',
    id: 'Simpan Invoice'
  },
  additionalNotes: {
    en: 'Additional notes...',
    id: 'Catatan tambahan...'
  },
  paymentTerms: {
    en: 'Payment terms and conditions...',
    id: 'Syarat dan ketentuan pembayaran...'
  },
  downPayment: {
    en: 'Down Payment',
    id: 'Uang Muka'
  },
  downPaymentMode: {
    en: 'DP Input Mode',
    id: 'Mode Input DP'
  },
  percentage: {
    en: 'Percentage',
    id: 'Persentase'
  },
  fixedAmount: {
    en: 'Fixed Amount',
    id: 'Nominal'
  },
  dpPreview: {
    en: 'DP Amount',
    id: 'Nilai DP'
  },
  balanceDue: {
    en: 'Balance Due',
    id: 'Sisa Tagihan'
  },
  subtotal: {
    en: 'Subtotal',
    id: 'Subtotal'
  },
  grandTotal: {
    en: 'Grand Total',
    id: 'Total'
  },
  pelunasanNote: {
    en: 'Settlement Invoice',
    id: 'Invoice Pelunasan'
  },
  pelunasanDescription: {
    en: 'This invoice is the settlement for an existing DP invoice.',
    id: 'Invoice ini adalah pelunasan dari invoice DP sebelumnya.'
  }
};

export type FormLanguage = 'id' | 'en';

export const translate = (language: FormLanguage) => (key: string) => translations[key]?.[language] || key;
