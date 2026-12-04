import React, { useId } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import LogoUpload from '../LogoUpload';
import { emptyBankAccount, MAX_BANK_ACCOUNTS, ProfileErrors } from '../../utils/organization';
import type { BankAccount, InvoiceNumbering, OrganizationProfile } from '../../types/organization';
import { formatInvoiceNumber, validateNumbering } from '../../utils/invoiceNumber';
import { useImageSrc } from '../../hooks/useImageSrc';

export interface SectionProps {
  profile: OrganizationProfile;
  onChange: (profile: OrganizationProfile) => void;
  errors?: ProfileErrors;
  readOnly?: boolean;
}

const inputClass =
  'mt-1 block w-full rounded-lg border border-neutral-300 shadow-sm p-2.5 text-base text-neutral-900 focus:ring-2 focus:ring-primary-600 focus:border-primary-600 outline-none transition disabled:bg-neutral-50 disabled:text-neutral-500 aria-[invalid=true]:border-danger-400';

interface FieldProps {
  label: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => React.ReactNode;
}

export const Field: React.FC<FieldProps> = ({ label, error, hint, optional, children }) => {
  const id = useId();
  const msgId = `${id}-msg`;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-neutral-700">
        {label} {optional && <span className="text-neutral-400 font-normal">(opsional)</span>}
      </label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': error || hint ? msgId : undefined })}
      {(error || hint) && (
        <p id={msgId} className={`mt-1 text-xs ${error ? 'text-danger-600' : 'text-neutral-500'}`}>
          {error || hint}
        </p>
      )}
    </div>
  );
};

export const BusinessProfileSection: React.FC<SectionProps> = ({ profile, onChange, errors = {}, readOnly }) => {
  const set = (field: 'name' | 'email' | 'phone' | 'address') => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => onChange({ ...profile, [field]: e.target.value });
  const readOnlyLogo = useImageSrc(readOnly ? profile.logo : '');

  return (
    <div className="space-y-4">
      {readOnly ? (
        readOnlyLogo && <img src={readOnlyLogo} alt="Logo bisnis" className="h-16 w-auto object-contain" />
      ) : (
        <LogoUpload
          currentLogo={profile.logo}
          onLogoChange={logo => onChange({ ...profile, logo })}
          onLogoRemove={() => onChange({ ...profile, logo: '' })}
        />
      )}
      <Field label="Nama bisnis" error={errors.name}>
        {p => (
          <input {...p} type="text" value={profile.name} onChange={set('name')} disabled={readOnly} maxLength={120} autoComplete="organization" className={inputClass} placeholder="mis. Toko Sinar Jaya" />
        )}
      </Field>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Email" error={errors.email} optional>
          {p => (
            <input {...p} type="email" value={profile.email} onChange={set('email')} disabled={readOnly} maxLength={320} autoComplete="email" className={inputClass} placeholder="bisnis@contoh.com" />
          )}
        </Field>
        <Field label="Telepon / WhatsApp" optional>
          {p => (
            <input {...p} type="tel" value={profile.phone} onChange={set('phone')} disabled={readOnly} maxLength={60} autoComplete="tel" className={inputClass} placeholder="08xxxxxxxxxx" />
          )}
        </Field>
      </div>
      <Field label="Alamat" optional>
        {p => (
          <textarea {...p} rows={3} value={profile.address} onChange={set('address')} disabled={readOnly} maxLength={1000} autoComplete="street-address" className={inputClass} />
        )}
      </Field>
    </div>
  );
};

export const BankAccountsSection: React.FC<SectionProps> = ({ profile, onChange, errors = {}, readOnly }) => {
  const accounts = profile.bankAccounts;
  const update = (i: number, field: keyof BankAccount, value: string) =>
    onChange({ ...profile, bankAccounts: accounts.map((a, j) => (j === i ? { ...a, [field]: value } : a)) });
  const remove = (i: number) => onChange({ ...profile, bankAccounts: accounts.filter((_, j) => j !== i) });
  const add = () => onChange({ ...profile, bankAccounts: [...accounts, emptyBankAccount()] });

  return (
    <div className="space-y-3">
      {accounts.length === 0 && (
        <p className="text-sm text-neutral-500 bg-neutral-50 border border-dashed border-neutral-200 rounded-xl p-4 text-center">
          Belum ada rekening. Rekening akan otomatis tercantum di catatan pembayaran invoice.
        </p>
      )}
      {accounts.map((account, i) => (
        <fieldset key={i} className="rounded-xl border border-neutral-200 p-3 sm:p-4" aria-invalid={!!errors[`bank.${i}`]}>
          <legend className="px-1 text-xs font-semibold text-neutral-500 uppercase tracking-wider">Rekening {i + 1}</legend>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_1.4fr_auto] gap-3 items-end">
            <Field label="Bank">
              {p => <input {...p} value={account.bank} onChange={e => update(i, 'bank', e.target.value)} disabled={readOnly} className={inputClass} placeholder="BCA" />}
            </Field>
            <Field label="Nomor rekening">
              {p => (
                <input {...p} inputMode="numeric" value={account.accountNumber} onChange={e => update(i, 'accountNumber', e.target.value)} disabled={readOnly} className={inputClass} placeholder="1234567890" />
              )}
            </Field>
            <Field label="Atas nama">
              {p => <input {...p} value={account.accountName} onChange={e => update(i, 'accountName', e.target.value)} disabled={readOnly} className={inputClass} />}
            </Field>
            {!readOnly && (
              <button
                type="button"
                onClick={() => remove(i)}
                aria-label={`Hapus rekening ${i + 1}`}
                title="Hapus rekening"
                className="justify-self-end sm:mb-1 p-2.5 rounded-lg text-neutral-400 hover:text-danger-600 hover:bg-danger-50 transition"
              >
                <Trash2 size={18} aria-hidden />
              </button>
            )}
          </div>
          {errors[`bank.${i}`] && <p className="mt-2 text-xs text-danger-600">{errors[`bank.${i}`]}</p>}
        </fieldset>
      ))}
      {!readOnly && accounts.length < MAX_BANK_ACCOUNTS && (
        <button
          type="button"
          onClick={add}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-neutral-300 text-sm font-medium text-neutral-700 hover:border-primary-500 hover:text-primary-800 transition"
        >
          <Plus size={16} aria-hidden /> Tambah rekening
        </button>
      )}
    </div>
  );
};

export const InvoiceDefaultsSection: React.FC<SectionProps> = ({ profile, onChange, errors = {}, readOnly }) => {
  const d = profile.defaults;
  const setDefaults = (patch: Partial<OrganizationProfile['defaults']>) =>
    onChange({ ...profile, defaults: { ...d, ...patch } });
  const langId = useId();

  return (
    <div className="space-y-4">
      <div>
        <p id={langId} className="block text-sm font-medium text-neutral-700">Bahasa &amp; mata uang</p>
        <div className="mt-1 inline-flex rounded-xl bg-neutral-100 p-1" role="group" aria-labelledby={langId}>
          {([
            { language: 'id', currency: 'idr', label: 'Indonesia (Rp)' },
            { language: 'en', currency: 'usd', label: 'English ($)' },
          ] as const).map(opt => {
            const active = d.language === opt.language;
            return (
              <button
                key={opt.language}
                type="button"
                disabled={readOnly}
                aria-pressed={active}
                onClick={() => setDefaults({ language: opt.language, currency: opt.currency })}
                className={`px-4 py-2 text-sm font-semibold rounded-lg transition ${active ? 'bg-primary-700 text-white shadow' : 'text-neutral-600 hover:text-neutral-900'} disabled:cursor-not-allowed`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
      <Field label="Jatuh tempo (hari setelah tanggal invoice)" error={errors.dueDays}>
        {p => (
          <input
            {...p}
            type="number"
            min={0}
            max={365}
            value={Number.isFinite(d.dueDays) ? d.dueDays : ''}
            onChange={e => setDefaults({ dueDays: e.target.value === '' ? NaN : Number(e.target.value) })}
            disabled={readOnly}
            className={`${inputClass} max-w-[10rem]`}
          />
        )}
      </Field>
      <Field label="Catatan pembayaran default" optional hint="Kosongkan untuk memakai daftar rekening di atas secara otomatis.">
        {p => <textarea {...p} rows={3} value={d.notes} onChange={e => setDefaults({ notes: e.target.value })} disabled={readOnly} maxLength={5000} className={inputClass} />}
      </Field>
      <Field label="Syarat & ketentuan default" optional>
        {p => <textarea {...p} rows={3} value={d.terms} onChange={e => setDefaults({ terms: e.target.value })} disabled={readOnly} maxLength={5000} className={inputClass} />}
      </Field>
    </div>
  );
};

const RESET_OPTIONS: { value: InvoiceNumbering['reset']; label: string }[] = [
  { value: 'monthly', label: 'Setiap bulan' },
  { value: 'yearly', label: 'Setiap tahun' },
  { value: 'never', label: 'Tidak pernah' },
];

const FORMAT_PRESETS: InvoiceNumbering[] = [
  { format: 'INV/{YYYY}/{MM}/{SEQ:4}', reset: 'monthly' },
  { format: 'INV-{YYYY}-{SEQ:4}', reset: 'yearly' },
  { format: 'INV-{SEQ:5}', reset: 'never' },
];

export const InvoiceNumberingSection: React.FC<SectionProps> = ({ profile, onChange, errors = {}, readOnly }) => {
  const n = profile.numbering;
  const set = (patch: Partial<InvoiceNumbering>) => onChange({ ...profile, numbering: { ...n, ...patch } });
  const today = new Date().toISOString().split('T')[0];
  // Checked while typing: a bad format would only surface when numbers start to clash.
  const error = readOnly ? undefined : errors.numbering ?? validateNumbering(n) ?? undefined;
  const example = error ? '' : [1, 2].map(seq => formatInvoiceNumber(n.format.trim(), today, seq)).join(', ');

  return (
    <div className="space-y-4">
      <Field
        label="Format nomor"
        error={error}
        hint="Token: {YYYY} tahun, {YY} tahun 2 digit, {MM} bulan, {DD} tanggal, {SEQ:4} nomor urut 4 digit."
      >
        {p => (
          <input {...p} value={n.format} onChange={e => set({ format: e.target.value })} disabled={readOnly} maxLength={40} spellCheck={false} className={`${inputClass} font-mono`} />
        )}
      </Field>
      {!readOnly && (
        <div className="flex flex-wrap gap-2" aria-label="Contoh format">
          {FORMAT_PRESETS.map(preset => (
            <button
              key={preset.format}
              type="button"
              onClick={() => set(preset)}
              className={`px-2.5 py-1 rounded-lg border text-xs font-mono transition ${n.format === preset.format ? 'border-primary-600 bg-primary-50 text-primary-800' : 'border-neutral-200 text-neutral-600 hover:border-neutral-300'}`}
            >
              {preset.format}
            </button>
          ))}
        </div>
      )}
      <Field label="Nomor urut mulai dari 1 lagi">
        {p => (
          <select {...p} value={n.reset} onChange={e => set({ reset: e.target.value as InvoiceNumbering['reset'] })} disabled={readOnly} className={`${inputClass} max-w-[14rem]`}>
            {RESET_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        )}
      </Field>
      {example && (
        <p className="text-sm text-neutral-600" data-testid="numbering-example">
          Contoh: <span className="font-mono font-semibold text-neutral-900">{example}</span>
        </p>
      )}
    </div>
  );
};
