import { useMemo, useState } from 'react';
import { Combobox, ComboboxInput, ComboboxOption, ComboboxOptions } from '@headlessui/react';
import { Link } from 'react-router-dom';
import { CheckCircle2, UserRound, X } from 'lucide-react';
import { useFormContext, useWatch } from 'react-hook-form';
import { useCustomers } from '../../context/customers';
import { Field, Input, Textarea } from '../ui';
import { controlClasses, labelClasses } from '../ui/styles';
import { findDuplicate, invoiceCustomerFrom, nameKey } from '../../utils/customers';
import { ROUTES } from '../../config/navigation';
import type { CustomerRecord } from '../../types/customer';
import type { InvoiceFormValues } from './schema';
import type { FormLanguage } from './translations';

const MAX_OPTIONS = 8;

/**
 * Who is billed. Typing the name searches the customer list; picking one fills
 * the contact fields and links the invoice to it. A new name can be saved to
 * the list along with the invoice.
 */
const CustomerSection = ({ language, t }: { language: FormLanguage; t: (key: string) => string }) => {
  const { customers } = useCustomers();
  const {
    control,
    register,
    setValue,
    formState: { errors },
  } = useFormContext<InvoiceFormValues>();
  const name = useWatch({ control, name: 'customer.name' });
  const email = useWatch({ control, name: 'customer.email' });
  const customerId = useWatch({ control, name: 'customerId' });
  const [query, setQuery] = useState('');
  const linked = customerId ? customers.find(c => c.id === customerId) : undefined;
  const e = errors.customer;
  const opt = language === 'id' ? 'opsional' : 'optional';

  const matches = useMemo(() => {
    const q = nameKey(query);
    if (!q) return customers.slice(0, MAX_OPTIONS);
    return customers
      .filter(c => c.nameKey.includes(q) || c.email.toLowerCase().includes(q) || (q.replace(/\D/g, '').length >= 3 && c.phone.replace(/\D/g, '').includes(q.replace(/\D/g, ''))))
      .slice(0, MAX_OPTIONS);
  }, [customers, query]);

  const duplicate = !customerId && name.trim() ? findDuplicate(customers, { name, email }) : undefined;

  const pick = (c: CustomerRecord | null) => {
    if (!c) return;
    setValue('customer', { ...invoiceCustomerFrom(c), phone: c.phone || '' }, { shouldDirty: true, shouldValidate: true });
    setValue('customerId', c.id, { shouldDirty: true });
    setQuery('');
  };

  const unlink = () => setValue('customerId', undefined, { shouldDirty: true });

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="customer-name" className={labelClasses}>{t('customerName')}</label>
        <div className="mt-1">
        <Combobox value={linked ?? null} onChange={pick} onClose={() => setQuery('')} by="id">
          <div className="relative">
            <ComboboxInput
              id="customer-name"
              aria-invalid={e?.name ? true : undefined}
              aria-describedby={e?.name ? 'customer-name-error' : undefined}
              className={controlClasses(!!e?.name, 'pl-9')}
              autoComplete="off"
              displayValue={() => name}
              onChange={ev => {
                setQuery(ev.target.value);
                setValue('customer.name', ev.target.value, { shouldDirty: true, shouldValidate: !!e?.name });
                // A changed name is no longer the linked customer.
                if (customerId) unlink();
              }}
              placeholder={t('customerName')}
            />
            <UserRound size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden />
            {matches.length > 0 && (
              <ComboboxOptions
                anchor="bottom start"
                className="z-50 w-[var(--input-width)] rounded-xl border border-neutral-100 bg-white p-1 shadow-lg [--anchor-gap:4px] empty:invisible"
              >
                {matches.map(c => (
                  <ComboboxOption key={c.id} value={c} className="cursor-pointer rounded-lg px-3 py-2 text-sm data-[focus]:bg-primary-50">
                    <p className="font-medium text-neutral-900">{c.name}</p>
                    {(c.email || c.phone) && <p className="truncate text-xs text-neutral-500">{[c.email, c.phone].filter(Boolean).join(' · ')}</p>}
                  </ComboboxOption>
                ))}
              </ComboboxOptions>
            )}
          </div>
        </Combobox>
        </div>
        {customers.length > 0 && !e?.name && !name.trim() && (
          <p className="mt-1 text-xs text-neutral-500">
            {language === 'id' ? 'Ketik untuk mencari di daftar pelanggan.' : 'Type to search your customers.'}
          </p>
        )}
        {e?.name?.message && <p id="customer-name-error" className="mt-1 text-xs font-medium text-danger-700">{e.name.message}</p>}
      </div>

      {linked ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600">
          <span className="inline-flex items-center gap-1 font-medium text-success-700">
            <CheckCircle2 size={14} aria-hidden /> {language === 'id' ? 'Dari daftar pelanggan' : 'From your customers'}
          </span>
          <Link to={ROUTES.customer(linked.id)} className="text-primary-700 hover:underline">
            {language === 'id' ? 'Lihat pelanggan' : 'View customer'}
          </Link>
          <button type="button" onClick={unlink} className="inline-flex items-center gap-0.5 text-neutral-500 hover:text-neutral-800">
            <X size={12} aria-hidden /> {language === 'id' ? 'Lepas' : 'Unlink'}
          </button>
        </p>
      ) : duplicate ? (
        <p className="text-xs text-neutral-600">
          {language === 'id' ? 'Sudah ada di daftar: ' : 'Already in your customers: '}
          <button type="button" onClick={() => pick(duplicate)} className="font-medium text-primary-700 hover:underline">
            {language === 'id' ? `pakai data ${duplicate.name}` : `use ${duplicate.name}`}
          </button>
        </p>
      ) : (
        name.trim() && (
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input type="checkbox" className="h-4 w-4 rounded border-neutral-300 text-primary-700 focus:ring-primary-600" {...register('saveCustomer')} />
            {language === 'id' ? 'Simpan ke daftar pelanggan' : 'Save to customers'}
          </label>
        )
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`${t('email')} (${opt})`} error={e?.email?.message}>
          <Input type="email" inputMode="email" autoComplete="off" placeholder="customer@example.com" {...register('customer.email')} />
        </Field>
        <Field label={`${t('phone')} (${opt})`} error={e?.phone?.message}>
          <Input type="tel" inputMode="tel" autoComplete="off" placeholder="+62 812 3456 7890" {...register('customer.phone')} />
        </Field>
      </div>
      <Field label={`${t('address')} (${opt})`} error={e?.address?.message}>
        <Textarea rows={3} autoComplete="off" placeholder={t('address')} {...register('customer.address')} />
      </Field>
    </div>
  );
};

export default CustomerSection;
