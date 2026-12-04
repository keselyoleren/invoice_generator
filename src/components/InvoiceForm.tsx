import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { v4 as uuidv4 } from 'uuid';
import { InvoiceFormData, InvoiceItem } from '../types/invoice';
import { Plus, Trash2, Save, Tag, Hash, Percent, Wallet, Info, Settings as SettingsIcon, RefreshCw } from 'lucide-react';
import { useOrg } from '../context/OrgContext';
import { businessFromOrganization, newInvoiceDefaults } from '../utils/organization';
import { calculateTotals } from '../../shared/invoiceTotals';
import { INVOICE_STATUSES, normalizeStatus } from '../../shared/invoiceStatus';
import { statusLabel, statusStyle } from '../utils/invoiceStatus';
import TemplateSelector, { InvoiceTemplate } from './TemplateSelector';
import { formatCurrency } from '../utils/format';
import { useImageSrc } from '../hooks/useImageSrc';
import { db } from '../config/firebase';
import { peekNextInvoiceNumber } from '../services/invoiceNumber';

interface InvoiceFormProps {
  initialData?: Partial<InvoiceFormData>;
  onSubmit: (data: InvoiceFormData) => void;
  selectedTemplate: InvoiceTemplate;
  onTemplateChange: (template: InvoiceTemplate) => void;
  isLoading?: boolean;
}

interface Translations {
  [key: string]: {
    en: string;
    id: string;
  };
}

const translations: Translations = {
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

const InvoiceForm: React.FC<InvoiceFormProps> = ({
  initialData,
  onSubmit,
  selectedTemplate,
  onTemplateChange,
  isLoading = false
}) => {
  const { organization, orgId } = useOrg();
  // Starting values for a new invoice come from the workspace profile (Settings).
  const [defaults] = useState(() => newInvoiceDefaults(organization ?? {}, new Date().toISOString().split('T')[0]));
  const [language, setLanguage] = useState<'en' | 'id'>(initialData?.language || defaults.language);

  const t = (key: string) => translations[key]?.[language] || key;

  const [formData, setFormData] = useState<InvoiceFormData>({
    // Empty means "next number from the workspace sequence", assigned when the invoice is saved.
    invoiceNumber: initialData?.invoiceNumber || '',
    date: initialData?.date || defaults.date,
    dueDate: initialData?.dueDate || defaults.dueDate,
    customer: initialData?.customer || {
      name: '',
      email: '',
      address: '',
      phone: ''
    },
    business: initialData?.business || defaults.business,
    items: initialData?.items || [
      {
        id: uuidv4(),
        description: '',
        quantity: 1,
        price: 0,
        tax: 0
      }
    ],
    notes: initialData?.notes ?? defaults.notes,
    terms: initialData?.terms ?? defaults.terms,
    // New invoices start as sent (billed, awaiting payment); a draft is chosen explicitly.
    status: initialData?.status ? normalizeStatus(initialData.status) : 'sent',
    downPaymentMode: initialData?.downPaymentMode || 'percentage',
    downPaymentPercentage: initialData?.downPaymentPercentage ?? 0,
    downPaymentAmount: initialData?.downPaymentAmount ?? 0,
    invoiceType: initialData?.invoiceType || 'full',
    parentInvoiceId: initialData?.parentInvoiceId || '',
    parentInvoiceNumber: initialData?.parentInvoiceNumber || '',
    currency: initialData?.currency || defaults.currency,
    language: initialData?.language || defaults.language
  });

  // Shows which number an empty field will get (the real one is reserved on save).
  const [nextNumber, setNextNumber] = useState('');
  const numberIsAuto = !formData.invoiceNumber.trim();
  useEffect(() => {
    if (!numberIsAuto || !orgId || !formData.date) return;
    let active = true;
    peekNextInvoiceNumber(db, orgId, organization?.numbering, formData.date)
      .then(n => active && setNextNumber(n))
      .catch(() => active && setNextNumber(''));
    return () => {
      active = false;
    };
  }, [numberIsAuto, orgId, organization?.numbering, formData.date]);

  const totals = useMemo(() => {
    const r = calculateTotals(formData);
    return { ...r, dpPercentage: r.downPaymentPercentage, dpAmount: r.downPaymentAmount };
  }, [formData]);

  const handleCustomerChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      customer: {
        ...formData.customer,
        [name]: value
      }
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value
    });
  };

  const handleStatusChange = (nextStatus: InvoiceFormData['status']) => {
    setFormData({
      ...formData,
      status: nextStatus,
      downPaymentPercentage: nextStatus === 'partially_paid' ? (formData.downPaymentPercentage || 0) : 0,
      downPaymentAmount: nextStatus === 'partially_paid' ? (formData.downPaymentAmount || 0) : 0
    });
  };

  const handleDpModeChange = (mode: 'percentage' | 'amount') => {
    setFormData({
      ...formData,
      downPaymentMode: mode
    });
  };

  const handleItemChange = (id: string, field: keyof InvoiceItem, value: string | number) => {
    setFormData({
      ...formData,
      items: formData.items.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      )
    });
  };

  const addItem = () => {
    setFormData({
      ...formData,
      items: [
        ...formData.items,
        {
          id: uuidv4(),
          description: '',
          quantity: 1,
          price: 0,
          tax: 0
        }
      ]
    });
  };

  const removeItem = (id: string) => {
    if (formData.items.length > 1) {
      setFormData({
        ...formData,
        items: formData.items.filter((item) => item.id !== id)
      });
    }
  };

  // Replace the business snapshot of this invoice with the current workspace profile.
  const refreshBusiness = () => {
    if (!organization) return;
    setFormData({ ...formData, business: businessFromOrganization(organization) });
  };

  const businessLogoSrc = useImageSrc(formData.business.logo);

  const businessOutdated = (() => {
    if (!organization) return false;
    const latest = businessFromOrganization(organization);
    const current = formData.business;
    return (['name', 'email', 'phone', 'address', 'logo'] as const).some(k => (current[k] ?? '') !== (latest[k] ?? ''));
  })();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
  };

  const handleLanguageChange = (newLang: 'id' | 'en') => {
    if (newLang === language) return;

    const newCurrency = newLang === 'en' ? 'usd' : 'idr';
    const exchangeRate = 16000;

    const convertPrice = (price: number, toCurrency: 'idr' | 'usd') => {
      if (toCurrency === 'usd') {
        return Math.round((price / exchangeRate) * 100) / 100;
      } else {
        return Math.round(price * exchangeRate);
      }
    };

    const newItems = formData.items.map(item => ({
      ...item,
      price: convertPrice(item.price, newCurrency)
    }));

    setLanguage(newLang);
    setFormData({
      ...formData,
      language: newLang,
      currency: newCurrency,
      items: newItems
    });
  };

  // Select the whole value on focus so users can overwrite a "0" without clearing it first.
  const selectOnFocus = (e: React.FocusEvent<HTMLInputElement>) => e.target.select();
  // Prevent the mouse wheel from silently changing a focused number field while scrolling.
  const blurOnWheel = (e: React.WheelEvent<HTMLInputElement>) => e.currentTarget.blur();

  // Shared style for item-row inputs: large, dark, medium-weight text so entered values are clearly readable.
  const itemInputClass =
    'pl-10 block w-full rounded-lg border border-neutral-300 shadow-sm p-2.5 text-base text-neutral-900 font-medium focus:ring-2 focus:ring-primary-600 focus:border-primary-600 outline-none transition';

  return (
    <form onSubmit={handleSubmit} className="space-y-6 bg-white rounded-lg p-6 shadow-md">
      <div className="flex justify-end mb-4">
        <div className="inline-flex rounded-xl bg-neutral-100 p-1 shadow-sm">
          <button
            type="button"
            onClick={() => handleLanguageChange('id')}
            className={`px-4 py-2 text-sm font-semibold rounded-lg transition active:scale-95 ${language === 'id' ? 'bg-primary-700 text-white shadow' : 'text-neutral-600 hover:text-neutral-900'}`}
          >
            ID (Rp)
          </button>
          <button
            type="button"
            onClick={() => handleLanguageChange('en')}
            className={`px-4 py-2 text-sm font-semibold rounded-lg transition active:scale-95 ${language === 'en' ? 'bg-primary-700 text-white shadow' : 'text-neutral-600 hover:text-neutral-900'}`}
          >
            EN ($)
          </button>
        </div>
      </div>

      <TemplateSelector
        selectedTemplate={selectedTemplate}
        onTemplateChange={onTemplateChange}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <h3 className="text-lg font-medium text-neutral-700">{t('businessInfo')}</h3>
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
            <div className="flex items-start gap-3">
              {businessLogoSrc && (
                <img src={businessLogoSrc} alt="" className="h-12 w-12 shrink-0 rounded-lg object-contain bg-white border border-neutral-100" />
              )}
              <div className="min-w-0 text-sm text-neutral-600 leading-relaxed">
                <p className="font-semibold text-neutral-900 truncate">{formData.business.name || '—'}</p>
                {formData.business.email && <p className="truncate">{formData.business.email}</p>}
                {formData.business.phone && <p>{formData.business.phone}</p>}
                {formData.business.address && <p className="whitespace-pre-line">{formData.business.address}</p>}
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-neutral-200 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <Link to="/settings" className="inline-flex items-center gap-1.5 font-medium text-primary-700 hover:text-primary-900">
                <SettingsIcon size={14} aria-hidden /> {language === 'id' ? 'Ubah di Pengaturan' : 'Edit in Settings'}
              </Link>
              {initialData?.business && businessOutdated && (
                <button type="button" onClick={refreshBusiness} className="inline-flex items-center gap-1.5 font-medium text-neutral-700 hover:text-neutral-900">
                  <RefreshCw size={14} aria-hidden /> {language === 'id' ? 'Pakai profil bisnis terbaru' : 'Use latest business profile'}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="text-lg font-medium text-neutral-700">{t('customerInfo')}</h3>
          <div>
            <label htmlFor="customer-name" className="block text-sm font-medium text-neutral-700">{t('customerName')}</label>
            <input
              id="customer-name"
              type="text"
              name="name"
              value={formData.customer.name}
              onChange={handleCustomerChange}
              autoComplete="off"
              required
              className="mt-1 block w-full rounded-lg border border-neutral-300 shadow-sm p-2.5 text-base focus:ring-2 focus:ring-primary-600 focus:border-primary-600 outline-none transition"
              placeholder={t('customerName')}
            />
          </div>
          <div>
            <label htmlFor="customer-email" className="block text-sm font-medium text-neutral-700">{t('email')}</label>
            <input
              id="customer-email"
              type="email"
              name="email"
              value={formData.customer.email}
              onChange={handleCustomerChange}
              autoComplete="off"
              required
              className="mt-1 block w-full rounded-lg border border-neutral-300 shadow-sm p-2.5 text-base focus:ring-2 focus:ring-primary-600 focus:border-primary-600 outline-none transition"
              placeholder="customer@example.com"
            />
          </div>
          <div>
            <label htmlFor="customer-address" className="block text-sm font-medium text-neutral-700">{t('address')}</label>
            <textarea
              id="customer-address"
              name="address"
              value={formData.customer.address}
              onChange={handleCustomerChange}
              autoComplete="off"
              required
              className="mt-1 block w-full rounded-lg border border-neutral-300 shadow-sm p-2.5 text-base focus:ring-2 focus:ring-primary-600 focus:border-primary-600 outline-none transition"
              placeholder={t('address')}
              rows={3}
            />
          </div>
          <div>
            <label htmlFor="customer-phone" className="block text-sm font-medium text-neutral-700">{t('phone')} <span className="text-neutral-400 font-normal">({language === 'id' ? 'opsional' : 'optional'})</span></label>
            <input
              id="customer-phone"
              type="tel"
              inputMode="tel"
              name="phone"
              value={formData.customer.phone || ''}
              onChange={handleCustomerChange}
              autoComplete="off"
              className="mt-1 block w-full rounded-lg border border-neutral-300 shadow-sm p-2.5 text-base focus:ring-2 focus:ring-primary-600 focus:border-primary-600 outline-none transition"
              placeholder="+62 812 3456 7890"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label htmlFor="invoice-number" className="block text-sm font-medium text-neutral-700">{t('invoiceNumber')}</label>
          <input
            id="invoice-number"
            maxLength={60}
            type="text"
            name="invoiceNumber"
            value={formData.invoiceNumber}
            onChange={handleChange}
            placeholder="Otomatis"
            aria-describedby="invoice-number-hint"
            className="mt-1 block w-full rounded-lg border border-neutral-300 shadow-sm p-2.5 text-base focus:ring-2 focus:ring-primary-600 focus:border-primary-600 outline-none transition placeholder:text-neutral-400"
          />
          <p id="invoice-number-hint" className="mt-1 text-xs text-neutral-500">
            {numberIsAuto ? (
              nextNumber ? (
                <>Berikutnya: <span className="inline-block whitespace-nowrap font-mono font-semibold text-neutral-700">{nextNumber}</span></>
              ) : (
                'Nomor berikutnya dipakai saat disimpan.'
              )
            ) : (
              'Kosongkan untuk nomor otomatis.'
            )}
          </p>
        </div>
        <div>
          <label htmlFor="invoice-date" className="block text-sm font-medium text-neutral-700">{t('date')}</label>
          <input
            id="invoice-date"
            type="date"
            name="date"
            value={formData.date}
            onChange={handleChange}
            required
            className="mt-1 block w-full rounded-lg border border-neutral-300 shadow-sm p-2.5 text-base focus:ring-2 focus:ring-primary-600 focus:border-primary-600 outline-none transition"
          />
        </div>
        <div>
          <label htmlFor="invoice-due-date" className="block text-sm font-medium text-neutral-700">{t('dueDate')}</label>
          <input
            id="invoice-due-date"
            type="date"
            name="dueDate"
            value={formData.dueDate}
            onChange={handleChange}
            required
            className="mt-1 block w-full rounded-lg border border-neutral-300 shadow-sm p-2.5 text-base focus:ring-2 focus:ring-primary-600 focus:border-primary-600 outline-none transition"
          />
        </div>
      </div>

      {formData.invoiceType === 'pelunasan' && formData.parentInvoiceNumber && (
        <div className="flex items-start gap-3 bg-success-50 border border-success-200 rounded-xl p-4">
          <div className="flex-shrink-0 w-9 h-9 rounded-full bg-success-600 text-white flex items-center justify-center">
            <Info size={18} />
          </div>
          <div>
            <p className="text-sm font-semibold text-success-900">{t('pelunasanNote')}</p>
            <p className="text-xs text-success-800 mt-0.5">
              {t('pelunasanDescription')} (<span className="font-mono">#{formData.parentInvoiceNumber}</span>)
            </p>
          </div>
        </div>
      )}

      <div>
        <p id="invoice-status-label" className="block text-sm font-medium text-neutral-700 mb-2">{t('status')}</p>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2" role="group" aria-labelledby="invoice-status-label">
          {INVOICE_STATUSES.map(value => {
            const active = formData.status === value;
            return (
              <button
                type="button"
                key={value}
                onClick={() => handleStatusChange(value)}
                aria-pressed={active}
                className={`px-3 py-2.5 rounded-xl border text-sm font-medium transition-all ${active ? `${statusStyle(value).badge} shadow-sm` : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-300'}`}
              >
                {statusLabel(value, language)}
              </button>
            );
          })}
        </div>
      </div>

      {formData.status === 'partially_paid' && (
        <div className="rounded-2xl border border-primary-200 bg-primary-50 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-full bg-primary-700 text-white flex items-center justify-center">
              <Wallet size={18} />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-primary-950">{t('downPayment')}</h4>
              <p className="text-xs text-primary-800/80">
                {language === 'id' ? 'Atur uang muka berdasarkan persentase atau nominal tetap.' : 'Set the down payment by percentage or a fixed amount.'}
              </p>
            </div>
          </div>

          <div>
            <p id="dp-mode-label" className="block text-xs font-medium text-primary-950 mb-1.5">{t('downPaymentMode')}</p>
            <div className="inline-flex rounded-lg bg-white p-1 shadow-sm border border-primary-100" role="group" aria-labelledby="dp-mode-label">
              <button
                type="button"
                onClick={() => handleDpModeChange('percentage')}
                aria-pressed={formData.downPaymentMode !== 'amount'}
                className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all ${formData.downPaymentMode !== 'amount' ? 'bg-primary-700 text-white shadow' : 'text-primary-800 hover:text-primary-950'}`}
              >
                % {t('percentage')}
              </button>
              <button
                type="button"
                onClick={() => handleDpModeChange('amount')}
                aria-pressed={formData.downPaymentMode === 'amount'}
                className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all ${formData.downPaymentMode === 'amount' ? 'bg-primary-700 text-white shadow' : 'text-primary-800 hover:text-primary-950'}`}
              >
                {formData.currency === 'usd' ? '$' : 'Rp'} {t('fixedAmount')}
              </button>
            </div>
          </div>

          {formData.downPaymentMode === 'amount' ? (
            <div>
              <label htmlFor="dp-amount" className="block text-xs font-medium text-primary-950 mb-1">{t('fixedAmount')}</label>
              <div className="relative rounded-lg shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <span className="text-neutral-500 text-sm font-medium">
                    {formData.currency === 'usd' ? '$' : 'Rp'}
                  </span>
                </div>
                <input
                  id="dp-amount"
                  type="number"
                  inputMode="decimal"
                  name="downPaymentAmount"
                  value={formData.downPaymentAmount || 0}
                  onChange={(e) => setFormData({ ...formData, downPaymentAmount: parseFloat(e.target.value) || 0 })}
                  onFocus={selectOnFocus}
                  onWheel={blurOnWheel}
                  aria-label={t('fixedAmount')}
                  min="0"
                  max={totals.total}
                  className="pl-10 block w-full rounded-lg border border-primary-200 shadow-sm p-2.5 text-base text-neutral-900 font-medium focus:ring-2 focus:ring-primary-600 focus:border-primary-600 outline-none transition"
                  placeholder="0"
                />
              </div>
            </div>
          ) : (
            <div>
              <label htmlFor="dp-percentage" className="block text-xs font-medium text-primary-950 mb-1">{t('percentage')}</label>
              <div className="relative rounded-lg shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Percent className="h-4 w-4 text-neutral-400" />
                </div>
                <input
                  id="dp-percentage"
                  type="number"
                  inputMode="numeric"
                  name="downPaymentPercentage"
                  value={formData.downPaymentPercentage || 0}
                  onChange={(e) => setFormData({ ...formData, downPaymentPercentage: parseFloat(e.target.value) || 0 })}
                  onFocus={selectOnFocus}
                  onWheel={blurOnWheel}
                  aria-label={t('percentage')}
                  min="0"
                  max="100"
                  step="1"
                  className="pl-10 block w-full rounded-lg border border-primary-200 shadow-sm p-2.5 text-base text-neutral-900 font-medium focus:ring-2 focus:ring-primary-600 focus:border-primary-600 outline-none transition"
                  placeholder="0"
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {[25, 50, 75, 100].map(p => (
                  <button
                    type="button"
                    key={p}
                    onClick={() => setFormData({ ...formData, downPaymentPercentage: p })}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition ${formData.downPaymentPercentage === p ? 'bg-primary-700 text-white' : 'bg-white text-primary-800 border border-primary-200 hover:bg-primary-100'}`}
                  >
                    {p}%
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-primary-200">
            <div className="bg-white rounded-lg p-3 shadow-sm">
              <p className="text-[10px] font-semibold text-primary-800/70 uppercase tracking-wider">{t('dpPreview')}</p>
              <p className="text-base font-bold text-primary-950 mt-0.5">
                {formatCurrency(totals.dpAmount, formData.currency)}
              </p>
              <p className="text-[10px] text-primary-800/70">{totals.dpPercentage.toFixed(1)}% {language === 'id' ? 'dari total' : 'of total'}</p>
            </div>
            <div className="bg-white rounded-lg p-3 shadow-sm">
              <p className="text-[10px] font-semibold text-warning-700/70 uppercase tracking-wider">{t('balanceDue')}</p>
              <p className="text-base font-bold text-warning-600 mt-0.5">
                {formatCurrency(totals.balanceDue, formData.currency)}
              </p>
              <p className="text-[10px] text-warning-700/70">
                {language === 'id' ? 'Total' : 'Total'} {formatCurrency(totals.total, formData.currency)}
              </p>
            </div>
          </div>
        </div>
      )}

      <div>
        <h3 className="text-lg font-medium text-neutral-700 mb-4 flex items-center">
          {t('invoiceItems')}
          <span className="ml-2 text-xs font-normal text-neutral-500 bg-neutral-100 px-2 py-0.5 rounded-full">
            {formData.items.length} {formData.items.length === 1 ? 'Item' : 'Items'}
          </span>
        </h3>

        {/* Column headers (desktop only) — labels the icon-only fields below */}
        <div className="hidden md:grid md:grid-cols-12 gap-4 px-4 mb-2 text-xs font-semibold text-neutral-500 uppercase tracking-wide">
          <div className="md:col-span-4">{t('description')}</div>
          <div className="md:col-span-2">{t('quantity')}</div>
          <div className="md:col-span-3">{t('price')}</div>
          <div className="md:col-span-2">{t('tax')}</div>
          <div className="md:col-span-1 text-center">{t('action')}</div>
        </div>

        <div className="space-y-4">
          {formData.items.map((item, index) => (
            <div
              key={item.id}
              className="bg-neutral-50 rounded-xl p-4 border border-neutral-200 transition-all hover:shadow-md hover:border-primary-200 group"
            >
              <div className="flex justify-between items-start mb-4 md:hidden">
                <span className="text-sm font-medium text-neutral-500">Item #{index + 1}</span>
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  className="text-danger-500 hover:text-danger-700 p-1"
                  title={language === 'id' ? 'Hapus item' : 'Delete item'}
                  aria-label={language === 'id' ? 'Hapus item' : 'Delete item'}
                >
                  <Trash2 size={18} aria-hidden />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                {/* Description */}
                <div className="md:col-span-4">
                  <label htmlFor={`item-${item.id}-description`} className="block text-xs font-medium text-neutral-500 mb-1 md:hidden">{t('description')}</label>
                  <div className="relative rounded-md shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Tag className="h-4 w-4 text-neutral-400" />
                    </div>
                    <input
                      id={`item-${item.id}-description`}
                      type="text"
                      value={item.description}
                      aria-label={t('description')}
                      onChange={(e) => handleItemChange(item.id, 'description', e.target.value)}
                      required
                      className={itemInputClass}
                      placeholder={t('description')}
                    />
                  </div>
                </div>

                {/* Quantity */}
                <div className="md:col-span-2">
                  <label htmlFor={`item-${item.id}-quantity`} className="block text-xs font-medium text-neutral-500 mb-1 md:hidden">{t('quantity')}</label>
                  <div className="relative rounded-md shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Hash className="h-4 w-4 text-neutral-400" />
                    </div>
                    <input
                      id={`item-${item.id}-quantity`}
                      type="number"
                      inputMode="numeric"
                      value={item.quantity}
                      onChange={(e) => handleItemChange(item.id, 'quantity', parseInt(e.target.value) || 0)}
                      onFocus={selectOnFocus}
                      onWheel={blurOnWheel}
                      aria-label={t('quantity')}
                      required
                      min="1"
                      className={itemInputClass}
                      placeholder="Qty"
                    />
                  </div>
                </div>

                {/* Price */}
                <div className="md:col-span-3">
                  <label htmlFor={`item-${item.id}-price`} className="block text-xs font-medium text-neutral-500 mb-1 md:hidden">{t('price')}</label>
                  <div className="relative rounded-md shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <span className="text-neutral-500 sm:text-sm font-medium">
                        {formData.currency === 'usd' ? '$' : 'Rp'}
                      </span>
                    </div>
                    <input
                      id={`item-${item.id}-price`}
                      type="number"
                      inputMode="decimal"
                      value={item.price}
                      onChange={(e) => handleItemChange(item.id, 'price', parseFloat(e.target.value) || 0)}
                      onFocus={selectOnFocus}
                      onWheel={blurOnWheel}
                      aria-label={t('price')}
                      required
                      min="0"
                      className={itemInputClass}
                      placeholder="0.00"
                    />
                  </div>
                </div>

                {/* Tax */}
                <div className="md:col-span-2">
                  <label htmlFor={`item-${item.id}-tax`} className="block text-xs font-medium text-neutral-500 mb-1 md:hidden">{t('tax')}</label>
                  <div className="relative rounded-md shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Percent className="h-4 w-4 text-neutral-400" />
                    </div>
                    <input
                      id={`item-${item.id}-tax`}
                      type="number"
                      inputMode="decimal"
                      value={item.tax || 0}
                      onChange={(e) => handleItemChange(item.id, 'tax', parseFloat(e.target.value) || 0)}
                      onFocus={selectOnFocus}
                      onWheel={blurOnWheel}
                      aria-label={t('tax')}
                      min="0"
                      step="0.1"
                      className={itemInputClass}
                      placeholder="0"
                    />
                  </div>
                </div>

                {/* Actions & Total */}
                <div className="md:col-span-1 flex items-center justify-between md:justify-center h-full pt-1">
                  <div className="md:hidden font-medium text-neutral-700">
                    {t('total')}: {formatCurrency(item.quantity * item.price, formData.currency)}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="hidden md:flex items-center justify-center w-8 h-8 text-neutral-400 hover:text-danger-600 hover:bg-danger-50 rounded-full transition-colors"
                    title={language === 'id' ? 'Hapus item' : 'Delete item'}
                    aria-label={language === 'id' ? 'Hapus item' : 'Delete item'}
                  >
                    <Trash2 size={18} aria-hidden />
                  </button>
                </div>
              </div>

              {/* Line total (desktop) */}
              <div className="hidden md:flex justify-end items-center gap-2 mt-3 pt-3 border-t border-neutral-200">
                <span className="text-xs text-neutral-500 uppercase tracking-wide">{t('total')}</span>
                <span className="text-sm font-semibold text-neutral-800">{formatCurrency(item.quantity * item.price, formData.currency)}</span>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={addItem}
          className="mt-4 w-full md:w-auto inline-flex items-center justify-center px-6 py-3 border border-dashed border-neutral-300 rounded-xl shadow-sm text-sm font-medium text-neutral-600 bg-white hover:bg-neutral-50 hover:border-primary-500 hover:text-primary-700 transition-all duration-200"
        >
          <Plus size={18} className="mr-2" /> {t('addItem')}
        </button>
      </div>

      <div>
        <label htmlFor="invoice-notes" className="block text-sm font-medium text-neutral-700">{t('bankTransfer')}</label>
        <textarea
          id="invoice-notes"
            maxLength={5000}
          name="notes"
          value={formData.notes}
          onChange={handleChange}
          className="mt-1 block w-full rounded-lg border border-neutral-300 shadow-sm p-2.5 text-base focus:ring-2 focus:ring-primary-600 focus:border-primary-600 outline-none transition"
          rows={3}
          placeholder={t('additionalNotes')}
        />
      </div>

      <div>
        <label htmlFor="invoice-terms" className="block text-sm font-medium text-neutral-700">{t('termsConditions')}</label>
        <textarea
          id="invoice-terms"
            maxLength={5000}
          name="terms"
          value={formData.terms}
          onChange={handleChange}
          className="mt-1 block w-full rounded-lg border border-neutral-300 shadow-sm p-2.5 text-base focus:ring-2 focus:ring-primary-600 focus:border-primary-600 outline-none transition"
          rows={3}
          placeholder={t('paymentTerms')}
        />
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isLoading}
          className={`w-full sm:w-auto inline-flex items-center justify-center px-6 py-3 border border-transparent rounded-xl shadow-md text-sm font-semibold text-white transition active:scale-[0.98] ${isLoading ? 'bg-primary-500 cursor-not-allowed' : 'bg-primary-700 hover:bg-primary-800'} focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-600`}
        >
          {isLoading ? (
            <>
              <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              Saving...
            </>
          ) : (
            <>
              <Save size={16} className="mr-2" /> {t('saveInvoice')}
            </>
          )}
        </button>
      </div>
    </form>
  );
};

export default InvoiceForm;