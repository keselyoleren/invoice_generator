import { useState } from 'react';
import { db } from '../config/firebase';
import { useInvoices } from '../context/InvoiceContext';
import { useCustomers } from '../context/customers';
import { useProducts } from '../context/products';
import { useOrg } from '../context/OrgContext';
import { useToast } from '../context/ToastContext';
import { downloadBlob } from '../pdf';
import { loadPayments } from '../services/export';
import { todayIn } from '../../shared/invoiceStatus';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Downloads all of the workspace's data as an Excel workbook: invoices,
 * their items, payments, customers and products. The writer is loaded only when used.
 */
export const useWorkspaceExport = () => {
  const { orgId, organization } = useOrg();
  const { invoices } = useInvoices();
  const { customers } = useCustomers();
  const { products } = useProducts();
  const { showToast } = useToast();
  const [exporting, setExporting] = useState(false);

  const exportWorkbook = async () => {
    if (!orgId || exporting) return;
    setExporting(true);
    try {
      const [{ buildXlsx }, { workspaceSheets, exportFilename }, payments] = await Promise.all([
        import('../utils/xlsx'),
        import('../utils/workspaceExport'),
        loadPayments(db, orgId, invoices.map(inv => inv.id)),
      ]);
      const today = todayIn();
      const bytes = buildXlsx(workspaceSheets({ invoices, payments, customers, products, today }));
      downloadBlob(new Blob([bytes], { type: XLSX_TYPE }), exportFilename(organization?.name ?? '', today));
      showToast(`${invoices.length} invoice diekspor ke Excel`, 'success');
    } catch (error) {
      console.error('Export failed', error);
      showToast('Ekspor gagal. Coba lagi.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return { exportWorkbook, exporting };
};
