import React, { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import InvoiceForm from '../components/InvoiceForm';
import InvoiceEditorLayout from '../components/InvoiceEditorLayout';
import { useInvoices } from '../context/InvoiceContext';
import { useToast } from '../context/ToastContext';
import { Invoice, InvoiceFormData } from '../types/invoice';
import { formatCurrency } from '../utils/format';
import { InvoiceNumberTakenError } from '../services/invoiceNumber';

const CreateInvoice: React.FC = () => {
  const location = useLocation();
  const { createInvoice } = useInvoices();
  const { showToast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);

  const parentInvoice: Invoice | undefined = (location.state as { parentInvoice?: Invoice } | null)?.parentInvoice;

  const initialData: Partial<InvoiceFormData> | undefined = useMemo(() => {
    if (!parentInvoice) return undefined;

    const settlementNote = parentInvoice.language === 'en'
      ? `Settlement for invoice #${parentInvoice.invoiceNumber}. DP already paid: ${formatCurrency(parentInvoice.downPaymentAmount || 0, parentInvoice.currency)}.`
      : `Pelunasan untuk invoice #${parentInvoice.invoiceNumber}. DP yang sudah dibayar: ${formatCurrency(parentInvoice.downPaymentAmount || 0, parentInvoice.currency)}.`;

    return {
      invoiceNumber: `${parentInvoice.invoiceNumber}-PL`,
      customer: parentInvoice.customer,
      business: parentInvoice.business,
      items: parentInvoice.items.map(it => ({ ...it })),
      notes: `${settlementNote}\n\n${parentInvoice.notes || ''}`.trim(),
      terms: parentInvoice.terms || '',
      status: 'paid',
      currency: parentInvoice.currency,
      language: parentInvoice.language,
      invoiceType: 'pelunasan',
      parentInvoiceId: parentInvoice.id,
      parentInvoiceNumber: parentInvoice.invoiceNumber,
      downPaymentMode: 'percentage',
      downPaymentPercentage: 0,
      downPaymentAmount: 0
    };
  }, [parentInvoice]);

  const handleSubmit = async (data: InvoiceFormData) => {
    setIsSaving(true);
    try {
      setPreviewInvoice(await createInvoice(data));
      showToast('Invoice berhasil disimpan!', 'success');
    } catch (error) {
      console.error("Failed to create invoice", error);
      const message = error instanceof InvoiceNumberTakenError
        ? `${error.message} Ganti nomornya atau kosongkan untuk nomor otomatis.`
        : "Gagal membuat invoice. Silakan coba lagi.";
      showToast(message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const banner = parentInvoice && (
    <div className="mb-4 flex items-start gap-3 rounded-2xl border border-success-200 bg-success-50 p-4 sm:mb-6 sm:gap-4 sm:p-5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-success-600 text-white sm:h-10 sm:w-10" aria-hidden="true">
        <CheckCircle2 size={18} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-success-900">Mode Pelunasan Aktif</p>
        <p className="mt-0.5 text-xs leading-relaxed text-success-800">
          Invoice ini otomatis terisi berdasarkan <span className="font-mono font-semibold">#{parentInvoice.invoiceNumber}</span>.
          DP sudah dibayar sebesar <span className="font-bold">{formatCurrency(parentInvoice.downPaymentAmount || 0, parentInvoice.currency)}</span>,
          sisa <span className="font-bold">{formatCurrency(parentInvoice.balanceDue ?? parentInvoice.total, parentInvoice.currency)}</span>.
        </p>
      </div>
    </div>
  );

  return (
    <InvoiceEditorLayout
      title={parentInvoice ? 'Buat Invoice Pelunasan' : 'Buat Invoice Baru'}
      subtitle={parentInvoice
        ? `Pelunasan otomatis terisi dari invoice #${parentInvoice.invoiceNumber}.`
        : 'Isi detail di bawah untuk menghasilkan invoice Anda.'}
      banner={banner}
      invoice={previewInvoice}
      fallbackName="new"
    >
      {(template, setTemplate) => (
        <InvoiceForm
          initialData={initialData}
          onSubmit={handleSubmit}
          selectedTemplate={template}
          onTemplateChange={setTemplate}
          isLoading={isSaving}
        />
      )}
    </InvoiceEditorLayout>
  );
};

export default CreateInvoice;
