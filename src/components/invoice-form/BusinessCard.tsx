import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useFormContext, useWatch } from 'react-hook-form';
import { useOrg } from '../../context/OrgContext';
import { useImageSrc } from '../../hooks/useImageSrc';
import { businessFromOrganization } from '../../utils/organization';
import { ROUTES } from '../../config/navigation';
import type { InvoiceFormValues } from './schema';
import type { FormLanguage } from './translations';

/**
 * The business on this invoice, as one line: a snapshot of the workspace
 * profile. An existing invoice keeps its snapshot; it can be refreshed when
 * the profile changed.
 */
const BusinessCard = ({ language, existing }: { language: FormLanguage; existing: boolean }) => {
  const { organization } = useOrg();
  const { control, setValue } = useFormContext<InvoiceFormValues>();
  const business = useWatch({ control, name: 'business' });
  const logoSrc = useImageSrc(business.logo);
  const id = language === 'id';

  const latest = organization ? businessFromOrganization(organization) : null;
  const outdated =
    !!latest && (['name', 'email', 'phone', 'address', 'logo'] as const).some(k => (business[k] ?? '') !== (latest[k] ?? ''));
  const contact = [business.email, business.phone].filter(Boolean).join(' · ');

  return (
    <div className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2.5">
      {logoSrc ? (
        <img src={logoSrc} alt="" className="h-9 w-9 shrink-0 rounded-lg border border-neutral-100 bg-white object-contain" />
      ) : (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-100 text-sm font-bold text-primary-800" aria-hidden>
          {(business.name || '?').charAt(0).toUpperCase()}
        </span>
      )}
      <div className="min-w-0 flex-1 text-sm">
        <p className="truncate">
          <span className="text-neutral-500">{id ? 'Dari ' : 'From '}</span>
          <span className="font-semibold text-neutral-900">{business.name || '—'}</span>
        </p>
        {contact && <p className="truncate text-xs text-neutral-500">{contact}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5 text-xs font-medium">
        <Link to={ROUTES.settings} className="text-primary-700 hover:text-primary-900">
          {id ? 'Ubah profil' : 'Edit profile'}
        </Link>
        {existing && outdated && latest && (
          <button
            type="button"
            onClick={() => setValue('business', latest, { shouldDirty: true })}
            className="inline-flex items-center gap-1 text-neutral-600 hover:text-neutral-900"
          >
            <RefreshCw size={12} aria-hidden /> {id ? 'Pakai profil bisnis terbaru' : 'Use latest business profile'}
          </button>
        )}
      </div>
    </div>
  );
};

export default BusinessCard;
