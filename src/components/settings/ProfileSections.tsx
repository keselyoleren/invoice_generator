import React, { useId } from 'react';
import { Button, Field, Input, Select, Textarea } from '../ui';
import { Plus, Trash2 } from 'lucide-react';
import LogoUpload from '../LogoUpload';
import { emptyBankAccount, MAX_BANK_ACCOUNTS, ProfileErrors } from '../../utils/organization';
import type { BankAccount, InvoiceNumbering, OrganizationProfile } from '../../types/organization';
import { formatInvoiceNumber, validateNumbering } from '../../../shared/invoiceNumber';
import { useImageSrc } from '../../hooks/useImageSrc';
import { SIGNATURE_MAX_BYTES, SIGNATURE_MAX_SIZE } from '../../utils/image';

export interface SectionProps {
  profile: OrganizationProfile;
  onChange: (profile: OrganizationProfile) => void;
  errors?: ProfileErrors;
  readOnly?: boolean;
}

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
        <Input type="text" value={profile.name} onChange={set('name')} disabled={readOnly} maxLength={120} autoComplete="organization" placeholder="mis. Toko Sinar Jaya" />
      </Field>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Email" error={errors.email} optional>
          <Input type="email" value={profile.email} onChange={set('email')} disabled={readOnly} maxLength={320} autoComplete="email" placeholder="bisnis@contoh.com" />
        </Field>
        <Field label="Telepon / WhatsApp" optional>
          <Input type="tel" value={profile.phone} onChange={set('phone')} disabled={readOnly} maxLength={60} autoComplete="tel" placeholder="08xxxxxxxxxx" />
        </Field>
      </div>
      <Field label="Alamat" optional>
        <Textarea rows={3} value={profile.address} onChange={set('address')} disabled={readOnly} maxLength={1000} autoComplete="street-address" />
      </Field>
    </div>
  );
};

const QRIS_TEXTS = {
  label: 'QRIS (opsional)',
  noun: 'QRIS',
  note: 'Unggah gambar kode QRIS dari bank atau e-wallet Anda. Kode ini tercetak di invoice agar pelanggan bisa scan untuk membayar.',
};

export const BankAccountsSection: React.FC<SectionProps> = ({ profile, onChange, errors = {}, readOnly }) => {
  const accounts = profile.bankAccounts;
  const readOnlyQris = useImageSrc(readOnly ? profile.qris : '');
  const update = (i: number, field: keyof BankAccount, value: string) =>
    onChange({ ...profile, bankAccounts: accounts.map((a, j) => (j === i ? { ...a, [field]: value } : a)) });
  const remove = (i: number) => onChange({ ...profile, bankAccounts: accounts.filter((_, j) => j !== i) });
  const add = () => onChange({ ...profile, bankAccounts: [...accounts, emptyBankAccount()] });

  return (
    <div className="space-y-3">
      {accounts.length === 0 && (
        <p className="text-sm text-neutral-500 bg-neutral-50 border border-dashed border-neutral-200 rounded-xl p-4 text-center">
          Belum ada rekening. Rekening akan tercantum di bagian Pembayaran pada invoice.
        </p>
      )}
      {accounts.map((account, i) => (
        <fieldset key={i} className="rounded-xl border border-neutral-200 p-3 sm:p-4" aria-invalid={!!errors[`bank.${i}`]}>
          <legend className="px-1 text-xs font-semibold text-neutral-500 uppercase tracking-wider">Rekening {i + 1}</legend>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_1.4fr_auto] gap-3 items-end">
            <Field label="Bank">
              <Input value={account.bank} onChange={e => update(i, 'bank', e.target.value)} disabled={readOnly} placeholder="BCA" />
            </Field>
            <Field label="Nomor rekening">
              <Input inputMode="numeric" value={account.accountNumber} onChange={e => update(i, 'accountNumber', e.target.value)} disabled={readOnly} placeholder="1234567890" />
            </Field>
            <Field label="Atas nama">
              <Input value={account.accountName} onChange={e => update(i, 'accountName', e.target.value)} disabled={readOnly} />
            </Field>
            {!readOnly && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => remove(i)}
                aria-label={`Hapus rekening ${i + 1}`}
                title="Hapus rekening"
                className="justify-self-end p-2.5 text-neutral-400 hover:bg-danger-50 hover:text-danger-600 sm:mb-1"
              >
                <Trash2 size={18} aria-hidden />
              </Button>
            )}
          </div>
          {errors[`bank.${i}`] && <p className="mt-2 text-xs text-danger-600">{errors[`bank.${i}`]}</p>}
        </fieldset>
      ))}
      {!readOnly && accounts.length < MAX_BANK_ACCOUNTS && (
        <Button variant="secondary" onClick={add} icon={<Plus size={16} />} className="border-dashed border-neutral-300 hover:border-primary-500 hover:text-primary-800">
          Tambah rekening
        </Button>
      )}
      <div className="border-t border-neutral-100 pt-4">
        {readOnly ? (
          readOnlyQris && <img src={readOnlyQris} alt="QRIS" className="h-32 w-32 object-contain" />
        ) : (
          <LogoUpload
            currentLogo={profile.qris}
            onLogoChange={qris => onChange({ ...profile, qris })}
            onLogoRemove={() => onChange({ ...profile, qris: '' })}
            texts={QRIS_TEXTS}
          />
        )}
      </div>
    </div>
  );
};

const SIGNATURE_TEXTS = {
  label: 'Tanda tangan (opsional)',
  noun: 'tanda tangan',
  note: 'Foto atau scan tanda tangan di kertas putih. Paling rapi dengan latar transparan (PNG).',
};

const STAMP_TEXTS = {
  label: 'Cap / stempel perusahaan (opsional)',
  noun: 'cap',
  note: 'Gambar cap perusahaan, sebaiknya PNG berlatar transparan. Dicetak menimpa tanda tangan.',
};

/**
 * Who signs invoices (F4-03): the signature and company stamp images and the
 * signer's name and position, printed at the bottom of new invoices.
 */
export const SignatureSection: React.FC<SectionProps> = ({ profile, onChange, readOnly }) => {
  const readOnlySignature = useImageSrc(readOnly ? profile.signature : '');
  const readOnlyStamp = useImageSrc(readOnly ? profile.stamp : '');
  const set = (field: 'signerName' | 'signerTitle') => (e: React.ChangeEvent<HTMLInputElement>) =>
    onChange({ ...profile, [field]: e.target.value });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {readOnly ? (
          <>
            {readOnlySignature && <img src={readOnlySignature} alt="Tanda tangan" className="h-20 w-auto object-contain" />}
            {readOnlyStamp && <img src={readOnlyStamp} alt="Cap" className="h-20 w-20 object-contain" />}
          </>
        ) : (
          <>
            <LogoUpload
              currentLogo={profile.signature}
              onLogoChange={signature => onChange({ ...profile, signature })}
              onLogoRemove={() => onChange({ ...profile, signature: '' })}
              texts={SIGNATURE_TEXTS}
              maxSize={SIGNATURE_MAX_SIZE}
              maxBytes={SIGNATURE_MAX_BYTES}
            />
            <LogoUpload
              currentLogo={profile.stamp}
              onLogoChange={stamp => onChange({ ...profile, stamp })}
              onLogoRemove={() => onChange({ ...profile, stamp: '' })}
              texts={STAMP_TEXTS}
              maxSize={SIGNATURE_MAX_SIZE}
              maxBytes={SIGNATURE_MAX_BYTES}
            />
          </>
        )}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Nama penanda tangan" optional hint="Kosongkan untuk memakai nama bisnis.">
          <Input value={profile.signerName} onChange={set('signerName')} disabled={readOnly} maxLength={120} placeholder="mis. Rina Wijaya" />
        </Field>
        <Field label="Jabatan" optional>
          <Input value={profile.signerTitle} onChange={set('signerTitle')} disabled={readOnly} maxLength={80} placeholder="mis. Direktur" />
        </Field>
      </div>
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
        <Input
          type="number"
          min={0}
          max={365}
          value={Number.isFinite(d.dueDays) ? d.dueDays : ''}
          onChange={e => setDefaults({ dueDays: e.target.value === '' ? NaN : Number(e.target.value) })}
          disabled={readOnly}
          className="max-w-[10rem]"
        />
      </Field>
      <Field label="Catatan pembayaran default" optional hint="Kosongkan untuk memakai daftar rekening di atas secara otomatis.">
        <Textarea rows={3} value={d.notes} onChange={e => setDefaults({ notes: e.target.value })} disabled={readOnly} maxLength={5000} />
      </Field>
      <Field label="Syarat & ketentuan default" optional>
        <Textarea rows={3} value={d.terms} onChange={e => setDefaults({ terms: e.target.value })} disabled={readOnly} maxLength={5000} />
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
        <Input value={n.format} onChange={e => set({ format: e.target.value })} disabled={readOnly} maxLength={40} spellCheck={false} className="font-mono" />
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
        <Select value={n.reset} onChange={e => set({ reset: e.target.value as InvoiceNumbering['reset'] })} disabled={readOnly} className="max-w-[14rem]">
            {RESET_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
      </Field>
      {example && (
        <p className="text-sm text-neutral-600" data-testid="numbering-example">
          Contoh: <span className="font-mono font-semibold text-neutral-900">{example}</span>
        </p>
      )}
    </div>
  );
};
