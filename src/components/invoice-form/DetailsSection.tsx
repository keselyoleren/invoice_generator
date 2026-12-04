import { useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import { useFormContext, useWatch } from 'react-hook-form';
import { useOrg } from '../../context/OrgContext';
import { db } from '../../config/firebase';
import { peekNextInvoiceNumber } from '../../services/invoiceNumber';
import { Field, Input } from '../ui';
import { cn } from '../ui/cn';
import { labelClasses } from '../ui/styles';
import { INVOICE_STATUSES } from '../../../shared/invoiceStatus';
import { statusLabel, statusStyle } from '../../utils/invoiceStatus';
import type { InvoiceFormValues } from './schema';
import type { FormLanguage } from './translations';

/** Number, dates and status. */
const DetailsSection = ({ language, t }: { language: FormLanguage; t: (key: string) => string }) => {
  const { orgId, organization } = useOrg();
  const {
    control,
    register,
    setValue,
    getValues,
    formState: { errors },
  } = useFormContext<InvoiceFormValues>();
  const [invoiceNumber, date, status, invoiceType, parentInvoiceNumber] = useWatch({
    control,
    name: ['invoiceNumber', 'date', 'status', 'invoiceType', 'parentInvoiceNumber'],
  });

  // Shows which number an empty field will get (the real one is reserved on save).
  const [nextNumber, setNextNumber] = useState('');
  const numberIsAuto = !invoiceNumber.trim();
  useEffect(() => {
    if (!numberIsAuto || !orgId || !date) return;
    let active = true;
    peekNextInvoiceNumber(db, orgId, organization?.numbering, date)
      .then(n => active && setNextNumber(n))
      .catch(() => active && setNextNumber(''));
    return () => {
      active = false;
    };
  }, [numberIsAuto, orgId, organization?.numbering, date]);

  const setStatus = (next: InvoiceFormValues['status']) => {
    setValue('status', next, { shouldDirty: true });
    if (next !== 'partially_paid') {
      setValue('downPaymentPercentage', 0, { shouldDirty: true });
      setValue('downPaymentAmount', 0, { shouldDirty: true });
    } else if (!getValues('downPaymentPercentage') && !getValues('downPaymentAmount')) {
      setValue('downPaymentPercentage', 50, { shouldDirty: true });
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Field
          label={t('invoiceNumber')}
          error={errors.invoiceNumber?.message}
          hint={
            numberIsAuto ? (
              nextNumber ? (
                <>Berikutnya: <span className="inline-block whitespace-nowrap font-mono font-semibold text-neutral-700">{nextNumber}</span></>
              ) : (
                'Nomor berikutnya dipakai saat disimpan.'
              )
            ) : (
              'Kosongkan untuk nomor otomatis.'
            )
          }
        >
          <Input maxLength={60} placeholder="Otomatis" {...register('invoiceNumber')} />
        </Field>
        <Field label={t('date')} error={errors.date?.message}>
          <Input type="date" {...register('date')} />
        </Field>
        <Field label={t('dueDate')} error={errors.dueDate?.message}>
          <Input type="date" {...register('dueDate')} />
        </Field>
      </div>

      {invoiceType === 'pelunasan' && parentInvoiceNumber && (
        <div className="flex items-start gap-3 rounded-xl border border-success-200 bg-success-50 p-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-success-600 text-white" aria-hidden="true">
            <Info size={18} />
          </div>
          <div>
            <p className="text-sm font-semibold text-success-900">{t('pelunasanNote')}</p>
            <p className="mt-0.5 text-xs text-success-800">
              {t('pelunasanDescription')} (<span className="font-mono">#{parentInvoiceNumber}</span>)
            </p>
          </div>
        </div>
      )}

      <div>
        <p id="invoice-status-label" className={cn(labelClasses, 'mb-2')}>{t('status')}</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="group" aria-labelledby="invoice-status-label">
          {INVOICE_STATUSES.map(value => {
            const active = status === value;
            return (
              <button
                type="button"
                key={value}
                onClick={() => setStatus(value)}
                aria-pressed={active}
                className={cn(
                  'rounded-xl border px-3 py-2.5 text-sm font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
                  active ? `${statusStyle(value).badge} shadow-sm` : 'border-neutral-200 bg-white text-neutral-600 hover:border-neutral-300'
                )}
              >
                {statusLabel(value, language)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default DetailsSection;
