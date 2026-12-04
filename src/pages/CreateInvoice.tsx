import React, { useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import InvoiceForm from '../components/invoice-form/InvoiceForm';
import InvoiceEditorLayout from '../components/InvoiceEditorLayout';
import { useInvoices } from '../context/InvoiceContext';
import { useToast } from '../context/ToastContext';
import { useCustomers } from '../context/customers';
import { ROUTES } from '../config/navigation';
import { draftKeyFor, duplicateOf, forCustomer, NewInvoiceState, settlementOf } from '../utils/invoicePrefill';
import { Invoice, InvoiceFormData, InvoiceTemplate } from '../types/invoice';
import { formatCurrency } from '../utils/format';
import { InvoiceNumberTakenError } from '../services/invoiceNumber';

const CreateInvoice: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { getCustomer } = useCustomers();
  const { createInvoice } = useInvoices();
  const { showToast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const templateRef = useRef<InvoiceTemplate>('modern');

  const state = location.state as NewInvoiceState | null;
  const parentInvoice = state?.parentInvoice;
  const customer = state?.customerId ? getCustomer(state.customerId) : undefined;

  const initialData: Partial<InvoiceFormData> | undefined = useMemo(() => {
    if (state?.parentInvoice) return settlementOf(state.parentInvoice);
    if (state?.duplicateOf) return duplicateOf(state.duplicateOf);
    if (customer) return forCustomer(customer);
    return undefined;
    // The customer is looked up once; later edits to it don't reset the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, !!customer]);

  const handleSubmit = async (data: InvoiceFormData) => {
    setIsSaving(true);
    try {
      const created = await createInvoice({ ...data, template: templateRef.current });
      setPreviewInvoice(created);
      showToast('Invoice berhasil disimpan!', 'success');
      // Continue on the saved invoice, so saving again updates it instead of adding another.
      navigate(ROUTES.editInvoice(created.id), { replace: true, state: { created: true } });
      return true;
    } catch (error) {
      console.error('Failed to create invoice', error);
      const message =
        error instanceof InvoiceNumberTakenError
          ? `${error.message} Ganti nomornya atau kosongkan untuk nomor otomatis.`
          : 'Gagal membuat invoice. Silakan coba lagi.';
      showToast(message, 'error');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const banner = parentInvoice && (
    <div className="mb-4 flex items-start gap-3 rounded-2xl border border-success-200 bg-success-50 p-4 sm:mb-6 sm:gap-4 sm:p-5">
      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-success-600 text-white sm:h-10 sm:w-10"
        aria-hidden="true"
      >
        <CheckCircle2 size={18} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-success-900">Mode Pelunasan Aktif</p>
        <p className="mt-0.5 text-xs leading-relaxed text-success-800">
          Invoice ini otomatis terisi berdasarkan <span className="font-mono font-semibold">#{parentInvoice.invoiceNumber}</span>. DP sudah
          dibayar sebesar <span className="font-bold">{formatCurrency(parentInvoice.downPaymentAmount || 0, parentInvoice.currency)}</span>,
          sisa <span className="font-bold">{formatCurrency(parentInvoice.balanceDue ?? parentInvoice.total, parentInvoice.currency)}</span>.
        </p>
      </div>
    </div>
  );

  return (
    <InvoiceEditorLayout
      title={parentInvoice ? 'Buat Invoice Pelunasan' : 'Buat Invoice Baru'}
      subtitle={
        parentInvoice
          ? `Pelunasan otomatis terisi dari invoice #${parentInvoice.invoiceNumber}.`
          : 'Isi data pelanggan dan item; preview ikut berubah sambil Anda mengetik.'
      }
      banner={banner}
      invoice={previewInvoice}
      fallbackName="new"
    >
      {(onPreviewChange, template) => {
        templateRef.current = template;
        return (
          <InvoiceForm
            key={initialData ? 'prefilled' : 'blank'}
            initialData={initialData}
            onSubmit={handleSubmit}
            onPreviewChange={onPreviewChange}
            isLoading={isSaving}
            draftKey={draftKeyFor(state)}
          />
        );
      }}
    </InvoiceEditorLayout>
  );
};

export default CreateInvoice;
