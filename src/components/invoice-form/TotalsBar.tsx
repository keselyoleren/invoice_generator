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
      <div className="flex items-center justify-between gap-3">
        <dl className="flex min-w-0 gap-4 whitespace-nowrap text-xs sm:gap-5">
          <div className="hidden sm:block">
            <dt className="text-neutral-500">{t('subtotal')}</dt>
            <dd className="font-medium tabular-nums text-neutral-800">{money(totals.subtotal)}</dd>
          </div>
          {totals.taxTotal > 0 && (
            <div className="hidden sm:block">
              <dt className="text-neutral-500">{t('taxTotal')}</dt>
              <dd className="font-medium tabular-nums text-neutral-800">{money(totals.taxTotal)}</dd>
            </div>
          )}
          <div>
            <dt className="text-neutral-500">{t('grandTotal')}</dt>
            <dd className="text-base font-bold tabular-nums text-neutral-900">{money(totals.total)}</dd>
          </div>
          {isDp && (
            <>
              <div className="hidden sm:block">
                <dt className="text-neutral-500">DP ({Math.round(totals.downPaymentPercentage * 10) / 10}%)</dt>
                <dd className="font-medium text-neutral-800">{money(totals.downPaymentAmount)}</dd>
              </div>
              <div>
                <dt className="text-neutral-500">{t('balanceDue')}</dt>
                <dd className="text-base font-bold tabular-nums text-warning-700">{money(totals.balanceDue)}</dd>
              </div>
            </>
          )}
        </dl>
        <div className="flex shrink-0 items-center gap-3">
          {status && <span className="hidden text-right text-xs text-neutral-500 md:block" aria-live="polite">{status}</span>}
          <Button type="submit" loading={saving} icon={<Save size={16} />}>
            {saving ? 'Menyimpan…' : t('saveInvoice')}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default TotalsBar;
