import { useEffect, useMemo, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { History } from 'lucide-react';
import { useOrg } from '../../context/OrgContext';
import { useCustomers } from '../../context/customers';
import { useToast } from '../../context/ToastContext';
import { newInvoiceDefaults } from '../../utils/organization';
import { findDuplicate } from '../../utils/customers';
import { Alert, Button, Field, SegmentedControl, Textarea } from '../ui';
import type { InvoiceFormData } from '../../types/invoice';
import { initialValues, invoiceSchema, toInvoiceData, type InvoiceFormValues } from './schema';
import { translate, type FormLanguage } from './translations';
import { useDraftAutosave } from './useDraftAutosave';
import FormSection from './FormSection';
import BusinessCard from './BusinessCard';
import CustomerSection from './CustomerSection';
import DetailsSection from './DetailsSection';
import ItemsSection from './ItemsSection';
import PaymentSection from './PaymentSection';
import TotalsBar from './TotalsBar';

/** Rate used when switching an invoice between rupiah and dollars. */
const EXCHANGE_RATE = 16000;

export interface InvoiceFormProps {
  initialData?: Partial<InvoiceFormData>;
  /** Saves the invoice; return false when saving failed, so the draft is kept. */
  onSubmit: (data: InvoiceFormData) => Promise<boolean | void> | boolean | void;
  /** Receives the invoice as typed so far, for the live preview (debounced). */
  onPreviewChange?: (data: InvoiceFormData) => void;
  isLoading?: boolean;
  /**
   * Where unsaved input is kept in this browser: "new", "edit:<id>", … Without
   * it nothing is kept.
   */
  draftKey?: string;
}

const InvoiceForm = ({ initialData, onSubmit, onPreviewChange, isLoading = false, draftKey }: InvoiceFormProps) => {
  const { organization, orgId } = useOrg();
  const { customers, createCustomer } = useCustomers();
  const { showToast } = useToast();
  // Starting values for a new invoice come from the workspace profile (Settings).
  const [defaults] = useState(() => newInvoiceDefaults(organization ?? {}, new Date().toISOString().split('T')[0]));
  const startValues = useMemo(() => initialValues(initialData, defaults), [initialData, defaults]);

  const form = useForm<InvoiceFormValues>({ resolver: zodResolver(invoiceSchema), defaultValues: startValues, mode: 'onTouched' });
  const { control, register, setValue, getValues, handleSubmit, reset, formState } = form;
  const language = useWatch({ control, name: 'language' }) as FormLanguage;
  const status = useWatch({ control, name: 'status' });
  const t = translate(language);
  const [submitting, setSubmitting] = useState(false);

  const draft = useDraftAutosave(form, orgId && draftKey ? `${orgId}:${draftKey}` : null);

  // Live preview: the values as typed, a moment after typing stops.
  const values = useWatch({ control });
  const previewRef = useRef(onPreviewChange);
  previewRef.current = onPreviewChange;
  useEffect(() => {
    if (!previewRef.current) return;
    const timer = setTimeout(() => previewRef.current?.(toInvoiceData(getValues())), 250);
    return () => clearTimeout(timer);
  }, [values, getValues]);

  const switchLanguage = (next: FormLanguage) => {
    if (next === getValues('language')) return;
    const currency = next === 'en' ? 'usd' : 'idr';
    const convert = (price: number) =>
      currency === 'usd' ? Math.round((price / EXCHANGE_RATE) * 100) / 100 : Math.round(price * EXCHANGE_RATE);
    setValue('language', next, { shouldDirty: true });
    setValue('currency', currency, { shouldDirty: true });
    getValues('items').forEach((item, i) => setValue(`items.${i}.price`, convert(Number(item.price) || 0), { shouldDirty: true }));
    if (getValues('downPaymentMode') === 'amount') {
      setValue('downPaymentAmount', convert(getValues('downPaymentAmount') || 0), { shouldDirty: true });
    }
  };

  /** Links the invoice to a customer, adding a new one to the list when asked. */
  const withCustomer = async (values: InvoiceFormValues): Promise<InvoiceFormValues> => {
    if (values.customerId || !values.saveCustomer || !values.customer.name.trim()) return values;
    const existing = findDuplicate(customers, values.customer);
    if (existing) return { ...values, customerId: existing.id };
    try {
      const { name, email, phone, address, taxId } = values.customer;
      const created = await createCustomer({ name, email, phone, address, taxId: taxId ?? '', notes: '' });
      setValue('customerId', created.id);
      return { ...values, customerId: created.id };
    } catch (error) {
      console.error('Failed to save customer', error);
      showToast('Pelanggan tidak tersimpan ke daftar, tapi invoice tetap disimpan.', 'error');
      return values;
    }
  };

  const submit = handleSubmit(async values => {
    setSubmitting(true);
    try {
      const final = await withCustomer(values);
      const ok = await onSubmit(toInvoiceData(final));
      if (ok !== false) {
        draft.clear();
        reset(final);
      }
    } finally {
      setSubmitting(false);
    }
  });

  const saving = submitting || isLoading;
  const savedLabel = draft.pending ? undefined : formState.isDirty ? 'Belum disimpan' : undefined;

  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate className="space-y-6" aria-label={t('saveInvoice')}>
        {draft.pending && (
          <Alert tone="info" icon={<History size={16} />}>
            <p>
              Ada isian yang belum disimpan dari{' '}
              {new Date(draft.pending.savedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}.
            </p>
            <div className="mt-2 flex gap-2">
              <Button size="sm" onClick={draft.restore}>Pulihkan</Button>
              <Button size="sm" variant="ghost" onClick={draft.discard}>Buang</Button>
            </div>
          </Alert>
        )}

        <BusinessCard language={language} existing={!!initialData?.business} />

        <FormSection title={t('customerInfo')}>
          <CustomerSection language={language} t={t} />
        </FormSection>

        <FormSection
          title={language === 'id' ? 'Detail invoice' : 'Invoice details'}
          aside={
            <SegmentedControl
              size="sm"
              label="Bahasa & mata uang invoice"
              value={language}
              onChange={switchLanguage}
              options={[
                { value: 'id', label: 'ID · Rp' },
                { value: 'en', label: 'EN · $' },
              ]}
            />
          }
        >
          <DetailsSection language={language} t={t} />
          {status === 'partially_paid' && <PaymentSection language={language} t={t} />}
        </FormSection>

        <FormSection title={t('invoiceItems')}>
          <ItemsSection language={language} t={t} />
        </FormSection>

        <FormSection title={language === 'id' ? 'Catatan' : 'Notes'}>
          <Field label={t('bankTransfer')} error={formState.errors.notes?.message}>
            <Textarea id="invoice-notes" rows={3} maxLength={5000} placeholder={t('additionalNotes')} {...register('notes')} />
          </Field>
          <Field label={t('termsConditions')} error={formState.errors.terms?.message}>
            <Textarea id="invoice-terms" rows={3} maxLength={5000} placeholder={t('paymentTerms')} {...register('terms')} />
          </Field>
        </FormSection>

        <TotalsBar t={t} saving={saving} status={savedLabel} />
      </form>
    </FormProvider>
  );
};

export default InvoiceForm;
