import { Link } from 'react-router-dom';
import { RefreshCw, Settings as SettingsIcon } from 'lucide-react';
import { useFormContext, useWatch } from 'react-hook-form';
import { useOrg } from '../../context/OrgContext';
import { useImageSrc } from '../../hooks/useImageSrc';
import { businessFromOrganization } from '../../utils/organization';
import { ROUTES } from '../../config/navigation';
import type { InvoiceFormValues } from './schema';
import type { FormLanguage } from './translations';

/**
 * The business on this invoice: a snapshot of the workspace profile. An
 * existing invoice keeps its snapshot; it can be refreshed when the profile changed.
 */
const BusinessCard = ({ language, existing }: { language: FormLanguage; existing: boolean }) => {
  const { organization } = useOrg();
  const { control, setValue } = useFormContext<InvoiceFormValues>();
  const business = useWatch({ control, name: 'business' });
  const logoSrc = useImageSrc(business.logo);

  const latest = organization ? businessFromOrganization(organization) : null;
  const outdated =
    !!latest && (['name', 'email', 'phone', 'address', 'logo'] as const).some(k => (business[k] ?? '') !== (latest[k] ?? ''));

  return (
    <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
      <div className="flex items-start gap-3">
        {logoSrc && <img src={logoSrc} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-neutral-100 bg-white object-contain" />}
        <div className="min-w-0 text-sm leading-relaxed text-neutral-600">
          <p className="truncate font-semibold text-neutral-900">{business.name || '—'}</p>
          {business.email && <p className="truncate">{business.email}</p>}
          {business.phone && <p>{business.phone}</p>}
          {business.address && <p className="whitespace-pre-line">{business.address}</p>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-neutral-200 pt-3 text-sm">
        <Link to={ROUTES.settings} className="inline-flex items-center gap-1.5 font-medium text-primary-700 hover:text-primary-900">
          <SettingsIcon size={14} aria-hidden /> {language === 'id' ? 'Ubah di Pengaturan' : 'Edit in Settings'}
        </Link>
        {existing && outdated && latest && (
          <button
            type="button"
            onClick={() => setValue('business', latest, { shouldDirty: true })}
            className="inline-flex items-center gap-1.5 font-medium text-neutral-700 hover:text-neutral-900"
          >
            <RefreshCw size={14} aria-hidden /> {language === 'id' ? 'Pakai profil bisnis terbaru' : 'Use latest business profile'}
          </button>
        )}
      </div>
    </div>
  );
};

export default BusinessCard;
