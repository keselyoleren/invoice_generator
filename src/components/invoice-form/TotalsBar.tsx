import { Save } from 'lucide-react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Button } from '../ui';
import { formatCurrency } from '../../utils/format';
import { calculateTotals } from '../../../shared/invoiceTotals';
import type { InvoiceFormValues } from './schema';

interface TotalsBarProps {
  t: (key: string) => string;
  saving: boolean;
  /** "Tersimpan otomatis" and the like, next to the button. */
  status?: string;
}

/** Totals and the save button, stuck to the bottom of the form while scrolling. */
const TotalsBar = ({ t, saving, status }: TotalsBarProps) => {
  const { control } = useFormContext<InvoiceFormValues>();
  const [items, invoiceStatus, mode, percentage, amount, currency] = useWatch({
    control,
    name: ['items', 'status', 'downPaymentMode', 'downPaymentPercentage', 'downPaymentAmount', 'currency'],
  });
  const totals = calculateTotals({
    items,
    status: invoiceStatus,
    downPaymentMode: mode,
    downPaymentPercentage: percentage,
    downPaymentAmount: amount,
  });
  const money = (n: number) => formatCurrency(n, currency);
  const isDp = invoiceStatus === 'partially_paid';

  return (
    <div className="sticky bottom-0 z-10 -mx-4 -mb-4 rounded-b-2xl border-t border-neutral-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:-mb-6 sm:px-6" data-testid="totals-bar">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <dl className="grid grid-cols-3 gap-x-4 gap-y-0.5 text-xs sm:flex sm:gap-5">
          <div>
            <dt className="text-neutral-500">{t('subtotal')}</dt>
            <dd className="font-medium text-neutral-800">{money(totals.subtotal)}</dd>
          </div>
          <div>
            <dt className="text-neutral-500">{t('tax')}</dt>
            <dd className="font-medium text-neutral-800">{money(totals.taxTotal)}</dd>
          </div>
          <div>
            <dt className="text-neutral-500">{t('grandTotal')}</dt>
            <dd className="text-sm font-bold text-neutral-900">{money(totals.total)}</dd>
          </div>
          {isDp && (
            <>
              <div>
                <dt className="text-neutral-500">DP ({Math.round(totals.downPaymentPercentage * 10) / 10}%)</dt>
                <dd className="font-medium text-neutral-800">{money(totals.downPaymentAmount)}</dd>
              </div>
              <div>
                <dt className="text-neutral-500">{t('balanceDue')}</dt>
                <dd className="text-sm font-bold text-warning-700">{money(totals.balanceDue)}</dd>
              </div>
            </>
          )}
        </dl>
        <div className="flex items-center justify-end gap-3">
          {status && <span className="text-xs text-neutral-500" aria-live="polite">{status}</span>}
          <Button type="submit" loading={saving} icon={<Save size={16} />} className="w-full sm:w-auto">
            {saving ? 'Menyimpan…' : t('saveInvoice')}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default TotalsBar;
