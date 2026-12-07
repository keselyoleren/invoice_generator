import { RotateCcw } from 'lucide-react';
import { Field, Input, Textarea } from '../ui';
import { DEFAULT_MESSAGES, MESSAGE_PLACEHOLDERS } from '../../utils/messages';
import type { MessageTemplates } from '../../types/organization';
import type { SectionProps } from './ProfileSections';

const FIELDS: { key: keyof MessageTemplates; label: string; rows?: number; max: number }[] = [
  { key: 'whatsapp', label: 'Pesan WhatsApp', rows: 7, max: 2000 },
  { key: 'emailSubject', label: 'Subjek email', max: 200 },
  { key: 'emailBody', label: 'Isi email', rows: 9, max: 5000 },
  { key: 'reminder', label: 'Pengingat pembayaran (WhatsApp)', rows: 7, max: 2000 },
];

/**
 * Texts used when sending an invoice (F5-04) and when reminding a customer
 * to pay what is still owed. Empty means the default, which
 * follows the invoice's language; a written text is used for every invoice.
 */
export const MessagesSection = ({ profile, onChange, readOnly }: SectionProps) => {
  const value = (key: keyof MessageTemplates) => profile.messages[key] || DEFAULT_MESSAGES.id[key];
  const set = (key: keyof MessageTemplates, text: string) => onChange({ ...profile, messages: { ...profile.messages, [key]: text } });

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-neutral-50 p-3 text-xs text-neutral-600">
        <p className="mb-2 font-medium text-neutral-700">Kata dalam kurung kurawal diganti otomatis:</p>
        <ul className="flex flex-wrap gap-1.5">
          {MESSAGE_PLACEHOLDERS.map(p => (
            <li key={p.key} className="rounded-lg border border-neutral-200 bg-white px-2 py-1" title={p.label}>
              <code className="font-mono text-primary-800">{`{${p.key}}`}</code> <span className="text-neutral-500">{p.label}</span>
            </li>
          ))}
        </ul>
      </div>

      {FIELDS.map(f => {
        const custom = !!profile.messages[f.key] && profile.messages[f.key].trim() !== DEFAULT_MESSAGES.id[f.key];
        const reset = custom && !readOnly && (
          <button
            type="button"
            onClick={() => set(f.key, '')}
            className="inline-flex items-center gap-1 text-xs font-medium text-neutral-600 hover:text-neutral-900"
          >
            <RotateCcw size={12} aria-hidden /> Kembalikan ke bawaan
          </button>
        );
        return (
          <Field key={f.key} label={f.label} labelAside={reset || undefined}>
            {f.rows ? (
              <Textarea rows={f.rows} maxLength={f.max} value={value(f.key)} onChange={e => set(f.key, e.target.value)} disabled={readOnly} />
            ) : (
              <Input maxLength={f.max} value={value(f.key)} onChange={e => set(f.key, e.target.value)} disabled={readOnly} />
            )}
          </Field>
        );
      })}
      <p className="text-xs text-neutral-500">Teks bawaan otomatis berbahasa Inggris untuk invoice berbahasa Inggris. Pesan masih bisa diubah sebelum dikirim.</p>
    </div>
  );
};
