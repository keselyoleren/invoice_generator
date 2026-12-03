import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, FileText } from 'lucide-react';
import { db } from '../config/firebase';
import { useOrg } from '../context/OrgContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { saveOrganizationProfile, skipOnboarding } from '../services/organization';
import { profileFromOrganization, ProfileErrors, validateProfile } from '../utils/organization';
import { BankAccountsSection, BusinessProfileSection, InvoiceDefaultsSection } from '../components/settings/ProfileSections';
import type { OrganizationProfile } from '../types/organization';

const STEPS = [
  { title: 'Profil bisnis', description: 'Nama dan kontak yang tampil di invoice Anda.', fields: ['name', 'email'] },
  { title: 'Rekening pembayaran', description: 'Ke mana pelanggan mentransfer pembayaran. Bisa diisi nanti.', fields: ['bank.'] },
  { title: 'Default invoice', description: 'Bahasa, jatuh tempo, dan catatan untuk invoice baru.', fields: ['dueDays'] },
] as const;

const errorsForStep = (errors: ProfileErrors, step: number): ProfileErrors =>
  Object.fromEntries(
    Object.entries(errors).filter(([key]) => STEPS[step].fields.some(f => (f.endsWith('.') ? key.startsWith(f) : key === f)))
  );

const Onboarding: React.FC = () => {
  const navigate = useNavigate();
  const { orgId, organization } = useOrg();
  const { showToast } = useToast();
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState<OrganizationProfile>(() => profileFromOrganization(organization));
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  const prefilled = !!organization?.name && !!organization?.createdAt && organization.name !== 'Workspace Saya';
  const last = step === STEPS.length - 1;

  const next = async () => {
    const stepErrors = errorsForStep(validateProfile(profile), step);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length) return;
    if (!last) {
      setStep(s => s + 1);
      return;
    }
    if (!orgId || !user) return;
    setBusy(true);
    try {
      await saveOrganizationProfile(db, orgId, user.uid, profile, { completeOnboarding: true });
      showToast('Workspace siap dipakai!', 'success');
      navigate('/', { replace: true });
    } catch (error) {
      console.error('Failed to finish onboarding', error);
      showToast('Gagal menyimpan. Coba lagi.', 'error');
      setBusy(false);
    }
  };

  const skip = async () => {
    if (!orgId) return;
    setBusy(true);
    try {
      await skipOnboarding(db, orgId);
      navigate('/', { replace: true });
    } catch (error) {
      console.error('Failed to skip onboarding', error);
      showToast('Gagal melewati. Coba lagi.', 'error');
      setBusy(false);
    }
  };

  const sectionProps = { profile, onChange: setProfile, errors };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 px-3 py-6 sm:py-12">
      <div className="mx-auto max-w-xl">
        <div className="flex items-center gap-2 text-blue-700 font-semibold">
          <FileText size={20} aria-hidden /> Invoice Generator
        </div>

        <ol className="mt-6 flex items-center gap-2" aria-label="Langkah">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex-1" aria-current={i === step ? 'step' : undefined}>
              <div className={`h-1.5 rounded-full ${i <= step ? 'bg-blue-600' : 'bg-gray-200'}`} />
              <span className="sr-only">{`Langkah ${i + 1}: ${s.title}${i < step ? ' (selesai)' : ''}`}</span>
            </li>
          ))}
        </ol>

        <div className="mt-6 bg-white rounded-2xl border border-gray-100 shadow-sm p-5 sm:p-7">
          <p className="text-xs font-semibold text-blue-600 uppercase tracking-wider">Langkah {step + 1} dari {STEPS.length}</p>
          <h1 ref={headingRef} tabIndex={-1} className="mt-1 text-xl sm:text-2xl font-bold text-gray-900 outline-none">
            {STEPS[step].title}
          </h1>
          <p className="mt-1 text-sm text-gray-500">{STEPS[step].description}</p>
          {step === 0 && prefilled && (
            <p className="mt-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2">
              Kami sudah mengisi data dari invoice terakhir Anda. Periksa dan sesuaikan bila perlu.
            </p>
          )}

          <div className="mt-6">
            {step === 0 && <BusinessProfileSection {...sectionProps} />}
            {step === 1 && <BankAccountsSection {...sectionProps} />}
            {step === 2 && <InvoiceDefaultsSection {...sectionProps} />}
          </div>

          <div className="mt-8 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
            <button type="button" onClick={skip} disabled={busy} className="text-sm font-medium text-gray-500 hover:text-gray-800 disabled:opacity-50">
              Lewati, atur nanti
            </button>
            <div className="flex gap-2">
              {step > 0 && (
                <button type="button" onClick={() => { setErrors({}); setStep(s => s - 1); }} disabled={busy} className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition">
                  Kembali
                </button>
              )}
              <button type="button" onClick={next} disabled={busy} className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 transition">
                {last ? (<><Check size={16} aria-hidden /> {busy ? 'Menyimpan…' : 'Selesai'}</>) : 'Lanjut'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Onboarding;
