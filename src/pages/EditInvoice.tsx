import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import InvoiceForm from '../components/invoice-form/InvoiceForm';
import InvoiceEditorLayout from '../components/InvoiceEditorLayout';
import { PageSpinner } from '../components/ui';
import { ROUTES } from '../config/navigation';
import { useInvoices } from '../context/InvoiceContext';
import { useToast } from '../context/ToastContext';
import { Invoice, InvoiceFormData } from '../types/invoice';
import { InvoiceNumberTakenError } from '../services/invoiceNumber';

const EditInvoice: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { getInvoice, updateInvoice, loading } = useInvoices();
  const { showToast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);

  useEffect(() => {
    // Wait for the invoices to load, so opening an edit link directly works.
    if (!id || loading) return;
    const invoice = getInvoice(id);
    if (invoice) {
      setPreviewInvoice(invoice);
    } else {
      navigate(ROUTES.invoices, { replace: true });
    }
  }, [id, loading, getInvoice, navigate]);

  const handleSubmit = async (data: InvoiceFormData) => {
    if (!id) return false;
    setIsSaving(true);
    try {
      setPreviewInvoice(await updateInvoice(id, data));
      showToast('Invoice berhasil diperbarui!', 'success');
      return true;
    } catch (error) {
      console.error("Failed to update invoice", error);
      const message = error instanceof InvoiceNumberTakenError
        ? `${error.message} Ganti nomornya atau kosongkan untuk nomor otomatis.`
        : "Gagal memperbarui invoice. Silakan coba lagi.";
      showToast(message, 'error');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  if (!previewInvoice) {
    return (
      <PageSpinner />
    );
  }

  return (
    <InvoiceEditorLayout
      title={`Edit ${previewInvoice.invoiceNumber}`}
      subtitle="Perubahan baru tersimpan setelah Anda menekan Simpan."
      invoice={previewInvoice}
      fallbackName="edit"
      initialTab={(location.state as { created?: boolean } | null)?.created ? 'preview' : 'form'}
    >
      {onPreviewChange => (
        <InvoiceForm
          initialData={previewInvoice}
          onSubmit={handleSubmit}
          onPreviewChange={onPreviewChange}
          isLoading={isSaving}
          draftKey={`edit:${id}`}
        />
      )}
    </InvoiceEditorLayout>
  );
};

export default EditInvoice;
