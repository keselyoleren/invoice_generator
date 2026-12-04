import { useState } from 'react';
import {
  Combobox as HCombobox,
  ComboboxButton,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
} from '@headlessui/react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { controlClasses } from './styles';
import { cn } from './cn';

export interface ComboboxOptionItem<T> {
  value: T;
  label: string;
  /** Second line, e.g. an email. */
  description?: string;
}

interface ComboboxProps<T> {
  options: ComboboxOptionItem<T>[];
  value: T | null;
  onChange: (value: T | null) => void;
  placeholder?: string;
  /** Shown when nothing matches what was typed. */
  emptyText?: string;
  id?: string;
  disabled?: boolean;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

/** Searchable select (Headless UI Combobox): type to filter, arrows to move. */
export const Combobox = <T,>({
  options,
  value,
  onChange,
  placeholder,
  emptyText = 'Tidak ditemukan',
  id,
  disabled,
  ...aria
}: ComboboxProps<T>) => {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const filtered = q
    ? options.filter(o => o.label.toLowerCase().includes(q) || o.description?.toLowerCase().includes(q))
    : options;
  const labelOf = (v: T | null) => options.find(o => o.value === v)?.label ?? '';

  return (
    <HCombobox value={value} onChange={onChange} onClose={() => setQuery('')} disabled={disabled}>
      <div className="relative">
        <ComboboxInput
          id={id}
          className={controlClasses(aria['aria-invalid'], 'pr-9')}
          displayValue={labelOf}
          onChange={e => setQuery(e.target.value)}
          placeholder={placeholder}
          {...aria}
        />
        <ComboboxButton className="absolute inset-y-0 right-0 flex items-center px-3 text-neutral-400" aria-label="Tampilkan pilihan">
          <ChevronsUpDown size={16} aria-hidden="true" />
        </ComboboxButton>
      </div>
      <ComboboxOptions
        anchor="bottom start"
        className="z-50 mt-1 max-h-60 w-[var(--input-width)] overflow-auto rounded-xl border border-neutral-100 bg-white p-1 shadow-lg empty:invisible [--anchor-gap:4px]"
      >
        {filtered.length === 0 ? (
          <div className="px-3 py-2 text-sm text-neutral-500">{emptyText}</div>
        ) : (
          filtered.map(o => (
            <ComboboxOption
              key={String(o.value)}
              value={o.value}
              className="group flex cursor-default items-start gap-2 rounded-lg px-3 py-2 text-sm text-neutral-700 data-[focus]:bg-primary-50"
            >
              <Check size={16} className="mt-0.5 shrink-0 text-primary-700 invisible group-data-[selected]:visible" aria-hidden="true" />
              <span className="min-w-0">
                <span className={cn('block truncate', 'group-data-[selected]:font-semibold')}>{o.label}</span>
                {o.description && <span className="block truncate text-xs text-neutral-500">{o.description}</span>}
              </span>
            </ComboboxOption>
          ))
        )}
      </ComboboxOptions>
    </HCombobox>
  );
};
