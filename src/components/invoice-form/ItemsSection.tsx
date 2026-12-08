import { useMemo, useState } from 'react';
import { Combobox, ComboboxInput, ComboboxOption, ComboboxOptions } from '@headlessui/react';
import { BookmarkPlus, Plus, Trash2 } from 'lucide-react';
import { Controller, useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { Button, CurrencyInput, Input } from '../ui';
import { controlClasses } from '../ui/styles';
import ProductFormModal from '../products/ProductFormModal';
import { useProducts } from '../../context/products';
import { formatCurrency } from '../../utils/format';
import { nameKey } from '../../utils/customers';
import { findProduct, itemFromProduct, searchProducts } from '../../utils/products';
import type { ProductInput, ProductRecord } from '../../types/product';
import { newItem, type InvoiceFormValues } from './schema';
import type { FormLanguage } from './translations';

const selectOnFocus = (e: React.FocusEvent<HTMLInputElement>) => e.target.select();
// Keep the mouse wheel from changing a focused number while scrolling the page.
const blurOnWheel = (e: React.WheelEvent<HTMLInputElement>) => e.currentTarget.blur();

const ErrorText = ({ id, message }: { id: string; message?: string }) =>
  message ? <p id={id} className="mt-1 text-xs font-medium text-danger-700">{message}</p> : null;

interface DescriptionProps {
  index: number;
  id: string;
  placeholder: string;
  invalid: boolean;
  describedBy?: string;
  products: ProductRecord[];
  onPick: (product: ProductRecord) => void;
}

/**
 * The item description. Typing searches the saved products and services;
 * picking one fills the description, price and tax. Anything else typed stays
 * a free-text description.
 */
const ItemDescription = ({ index, id, placeholder, invalid, describedBy, products, onPick }: DescriptionProps) => {
  const { control, register, setValue } = useFormContext<InvoiceFormValues>();
  // Registered for its ref, so a failed save focuses the field.
  const { ref, onBlur } = register(`items.${index}.description`);
  const value = useWatch({ control, name: `items.${index}.description` }) ?? '';
  const [query, setQuery] = useState('');
  const matches = useMemo(() => {
    const key = nameKey(query);
    // The product already in the field is not offered again.
    return searchProducts(products, query).filter(p => !key || p.nameKey !== nameKey(value));
  }, [products, query, value]);

  return (
    <Combobox<ProductRecord | null>
      value={null}
      onChange={p => {
        if (!p) return;
        onPick(p);
        setQuery('');
      }}
      onClose={() => setQuery('')}
    >
      <div className="relative">
        <ComboboxInput
          ref={ref}
          onBlur={onBlur}
          id={id}
          className={controlClasses(invalid)}
          autoComplete="off"
          placeholder={placeholder}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          displayValue={() => value}
          onChange={ev => {
            setQuery(ev.target.value);
            setValue(`items.${index}.description`, ev.target.value, { shouldDirty: true, shouldValidate: invalid });
          }}
        />
        {products.length > 0 && query.trim() !== '' && matches.length > 0 && (
          <ComboboxOptions
            anchor="bottom start"
            className="z-50 w-[var(--input-width)] min-w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-neutral-100 bg-white p-1 shadow-lg [--anchor-gap:4px] empty:invisible"
          >
            {matches.map(p => (
              <ComboboxOption
                key={p.id}
                value={p}
                className="flex cursor-pointer items-baseline justify-between gap-3 rounded-lg px-3 py-2 text-sm data-[focus]:bg-primary-50"
              >
                <span className="min-w-0 truncate font-medium text-neutral-900">{p.name}</span>
                <span className="shrink-0 text-xs tabular-nums text-neutral-500">{formatCurrency(p.price, p.currency)}</span>
              </ComboboxOption>
            ))}
          </ComboboxOptions>
        )}
      </div>
    </Combobox>
  );
};

/** Line items: description (or a saved product), quantity, price (with thousand separators) and tax. */
const ItemsSection = ({ language, t }: { language: FormLanguage; t: (key: string) => string }) => {
  const {
    control,
    register,
    setValue,
    formState: { errors },
  } = useFormContext<InvoiceFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });
  const items = useWatch({ control, name: 'items' });
  const currency = useWatch({ control, name: 'currency' });
  const { products } = useProducts();
  const [saving, setSaving] = useState<Partial<ProductInput> | null>(null);
  const deleteLabel = language === 'id' ? 'Hapus item' : 'Delete item';
  const saveLabel = language === 'id' ? 'Simpan ke Produk' : 'Save to products';

  const pick = (index: number, product: ProductRecord) => {
    const filled = itemFromProduct(product, currency);
    const opts = { shouldDirty: true, shouldValidate: true };
    setValue(`items.${index}.description`, filled.description, opts);
    if (filled.price !== undefined) setValue(`items.${index}.price`, filled.price, opts);
    setValue(`items.${index}.tax`, filled.tax, opts);
  };

  return (
    <div>
      <div className="mb-2 hidden gap-3 px-1 text-xs font-semibold uppercase tracking-wide text-neutral-500 md:grid md:grid-cols-[minmax(0,1fr)_5rem_9.5rem_5rem_2.5rem]" aria-hidden="true">
        <span>{t('description')}</span>
        <span>{t('quantity')}</span>
        <span>{t('price')}</span>
        <span>{t('tax')}</span>
        <span />
      </div>

      <ol className="space-y-3">
        {fields.map((field, index) => {
          const err = errors.items?.[index];
          const item = items?.[index];
          const lineTotal = (Number(item?.quantity) || 0) * (Number(item?.price) || 0);
          const id = (name: string) => `item-${field.id}-${name}`;
          const description = (item?.description ?? '').trim();
          // A typed item that is not a saved product yet can become one.
          const canSave = description !== '' && !findProduct(products, description);
          const describe = (name: string, has: unknown) => (has ? `${id(name)}-error` : undefined);
          return (
            <li key={field.id} className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 md:border-0 md:bg-transparent md:p-0">
              <div className="mb-2 flex items-center justify-between md:hidden">
                <span className="text-sm font-medium text-neutral-500">Item {index + 1}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-[minmax(0,1fr)_5rem_9.5rem_5rem_2.5rem] md:items-start">
                <div className="col-span-2 md:col-span-1">
                  <label htmlFor={id('description')} className="mb-1 block text-xs font-medium text-neutral-500 md:sr-only">{t('description')}</label>
                  <ItemDescription
                    index={index}
                    id={id('description')}
                    placeholder={t('description')}
                    invalid={!!err?.description}
                    describedBy={describe('description', err?.description)}
                    products={products}
                    onPick={p => pick(index, p)}
                  />
                  <ErrorText id={`${id('description')}-error`} message={err?.description?.message} />
                </div>
                <div>
                  <label htmlFor={id('quantity')} className="mb-1 block text-xs font-medium text-neutral-500 md:sr-only">{t('quantity')}</label>
                  <Input
                    id={id('quantity')}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    onFocus={selectOnFocus}
                    onWheel={blurOnWheel}
                    aria-invalid={err?.quantity ? true : undefined}
                    aria-describedby={describe('quantity', err?.quantity)}
                    {...register(`items.${index}.quantity`, { valueAsNumber: true })}
                  />
                  <ErrorText id={`${id('quantity')}-error`} message={err?.quantity?.message} />
                </div>
                <div className="col-span-2 row-start-3 md:col-span-1 md:row-start-auto">
                  <label htmlFor={id('price')} className="mb-1 block text-xs font-medium text-neutral-500 md:sr-only">{t('price')}</label>
                  <Controller
                    control={control}
                    name={`items.${index}.price`}
                    render={({ field: f }) => (
                      <CurrencyInput
                        id={id('price')}
                        currency={currency}
                        value={f.value}
                        onValueChange={f.onChange}
                        onBlur={f.onBlur}
                        ref={f.ref}
                        aria-invalid={err?.price ? true : undefined}
                        aria-describedby={describe('price', err?.price)}
                      />
                    )}
                  />
                  <ErrorText id={`${id('price')}-error`} message={err?.price?.message} />
                </div>
                <div>
                  <label htmlFor={id('tax')} className="mb-1 block text-xs font-medium text-neutral-500 md:sr-only">{t('tax')}</label>
                  <Input
                    id={id('tax')}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    step="any"
                    trailing={<span className="pr-3 text-sm text-neutral-400">%</span>}
                    onFocus={selectOnFocus}
                    onWheel={blurOnWheel}
                    aria-invalid={err?.tax ? true : undefined}
                    aria-describedby={describe('tax', err?.tax)}
                    {...register(`items.${index}.tax`, { valueAsNumber: true })}
                  />
                  <ErrorText id={`${id('tax')}-error`} message={err?.tax?.message} />
                </div>
                <div className="col-span-2 row-start-4 flex items-center justify-between md:col-span-1 md:row-start-auto md:justify-center md:pt-1">
                  <span className="text-sm text-neutral-600 md:hidden">
                    {t('total')}: <span className="font-semibold text-neutral-900">{formatCurrency(lineTotal, currency)}</span>
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => remove(index)}
                    disabled={fields.length === 1}
                    aria-label={`${deleteLabel} ${index + 1}`}
                    title={deleteLabel}
                    className="text-neutral-400 hover:bg-danger-50 hover:text-danger-600"
                  >
                    <Trash2 size={18} aria-hidden />
                  </Button>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3 md:mt-1">
                {canSave ? (
                  <button
                    type="button"
                    onClick={() => setSaving({ name: description, price: Number(item?.price) || 0, currency, tax: Number(item?.tax) || 0 })}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline"
                  >
                    <BookmarkPlus size={13} aria-hidden /> {saveLabel}
                  </button>
                ) : (
                  <span />
                )}
                <p className="hidden text-right text-xs text-neutral-500 md:block">
                  {t('total')} <span className="font-semibold text-neutral-800">{formatCurrency(lineTotal, currency)}</span>
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      {errors.items?.message && <p className="mt-2 text-xs font-medium text-danger-700">{errors.items.message}</p>}

      <Button
        variant="secondary"
        icon={<Plus size={16} />}
        onClick={() => append(newItem())}
        className="mt-3 w-full border-dashed hover:border-primary-500 hover:text-primary-700 md:w-auto"
      >
        {t('addItem')}
      </Button>

      <ProductFormModal open={saving !== null} initial={saving ?? undefined} onClose={() => setSaving(null)} />
    </div>
  );
};

export default ItemsSection;
