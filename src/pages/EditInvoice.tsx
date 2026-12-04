import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import InvoiceForm from '../components/InvoiceForm';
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
    if (!id) return;
    setIsSaving(true);
    try {
      setPreviewInvoice(await updateInvoice(id, data));
      showToast('Invoice berhasil diperbarui!', 'success');
    } catch (error) {
      console.error("Failed to update invoice", error);
      const message = error instanceof InvoiceNumberTakenError
        ? `${error.message} Ganti nomornya atau kosongkan untuk nomor otomatis.`
        : "Gagal memperbarui invoice. Silakan coba lagi.";
      showToast(message, 'error');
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
      title="Edit Invoice"
      subtitle="Perbarui detail di bawah untuk mengubah invoice Anda."
      invoice={previewInvoice}
      fallbackName="edit"
    >
      {(template, setTemplate) => (
        <InvoiceForm
          initialData={previewInvoice}
          onSubmit={handleSubmit}
          selectedTemplate={template}
          onTemplateChange={setTemplate}
          isLoading={isSaving}
        />
      )}
    </InvoiceEditorLayout>
  );
};

export default EditInvoice;
