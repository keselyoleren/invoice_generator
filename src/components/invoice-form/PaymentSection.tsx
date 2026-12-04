import { Wallet } from 'lucide-react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { CurrencyInput, Field, Input, SegmentedControl } from '../ui';
import { cn } from '../ui/cn';
import type { InvoiceFormValues } from './schema';
import type { FormLanguage } from './translations';

const PRESETS = [25, 50, 75, 100];

/** Down payment of a partially paid (DP) invoice: a percentage or a fixed amount. */
const PaymentSection = ({ language, t }: { language: FormLanguage; t: (key: string) => string }) => {
  const {
    control,
    register,
    setValue,
    formState: { errors },
  } = useFormContext<InvoiceFormValues>();
  const [mode, percentage, currency] = useWatch({ control, name: ['downPaymentMode', 'downPaymentPercentage', 'currency'] });

  return (
    <div className="space-y-4 rounded-2xl border border-info-200 bg-info-50 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-info-600 text-white" aria-hidden="true">
          <Wallet size={18} />
        </div>
        <div>
          <h4 className="text-sm font-semibold text-neutral-900">{t('downPayment')}</h4>
          <p className="text-xs text-neutral-600">
            {language === 'id' ? 'Uang muka yang sudah dibayar, dalam persen atau nominal.' : 'The down payment received, as a percentage or an amount.'}
          </p>
        </div>
      </div>

      <SegmentedControl
        size="sm"
        label={t('downPaymentMode')}
        value={mode}
        onChange={m => setValue('downPaymentMode', m, { shouldDirty: true })}
        options={[
          { value: 'percentage', label: `% ${t('percentage')}` },
          { value: 'amount', label: `${currency === 'usd' ? '$' : 'Rp'} ${t('fixedAmount')}` },
        ]}
        className="bg-white"
      />

      {mode === 'amount' ? (
        <Field label={t('fixedAmount')} error={errors.downPaymentAmount?.message}>
          <Controller
            control={control}
            name="downPaymentAmount"
            render={({ field }) => (
              <CurrencyInput currency={currency} value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} ref={field.ref} />
            )}
          />
        </Field>
      ) : (
        <div>
          <Field label={t('percentage')} error={errors.downPaymentPercentage?.message}>
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step="any"
              trailing={<span className="pr-3 text-sm text-neutral-400">%</span>}
              onFocus={e => e.target.select()}
              onWheel={e => e.currentTarget.blur()}
              {...register('downPaymentPercentage', { setValueAs: v => (v === '' ? 0 : Number(v)) })}
            />
          </Field>
          <div className="mt-2 flex flex-wrap gap-2">
            {PRESETS.map(p => (
              <button
                type="button"
                key={p}
                onClick={() => setValue('downPaymentPercentage', p, { shouldDirty: true, shouldValidate: true })}
                aria-pressed={percentage === p}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
                  percentage === p ? 'bg-primary-700 text-white' : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                )}
              >
                {p}%
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default PaymentSection;
