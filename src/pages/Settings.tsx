import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Building2, Landmark, FileText, Lock, Hash } from 'lucide-react';
import { db } from '../config/firebase';
import { useOrg } from '../context/OrgContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { saveOrganizationProfile } from '../services/organization';
import { normalizeProfile, profileFromOrganization, ProfileErrors, validateProfile } from '../utils/organization';
import { BankAccountsSection, BusinessProfileSection, InvoiceDefaultsSection, InvoiceNumberingSection } from '../components/settings/ProfileSections';
import type { OrganizationProfile } from '../types/organization';

const Card: React.FC<{ icon: React.ReactNode; title: string; description: string; children: React.ReactNode }> = ({
  icon,
  title,
  description,
  children,
}) => (
  <section className="bg-white rounded-2xl border border-neutral-100 shadow-sm p-4 sm:p-6" aria-labelledby={`${title}-h`}>
    <div className="flex items-start gap-3 mb-5">
      <div className="shrink-0 w-10 h-10 rounded-xl bg-primary-50 text-primary-700 flex items-center justify-center">{icon}</div>
      <div>
        <h2 id={`${title}-h`} className="text-base font-semibold text-neutral-900">{title}</h2>
        <p className="text-sm text-neutral-500">{description}</p>
      </div>
    </div>
    {children}
  </section>
);

const Settings: React.FC = () => {
  const { orgId, organization, role } = useOrg();
  const { showToast } = useToast();
  const { user } = useAuth();
  const canEdit = role === 'owner' || role === 'admin';

  const saved = useMemo(() => profileFromOrganization(organization), [organization]);
  const [draft, setDraft] = useState<OrganizationProfile>(saved);
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [saving, setSaving] = useState(false);

  const dirty = JSON.stringify(normalizeProfile(draft)) !== JSON.stringify(normalizeProfile(saved));

  // Follow remote changes while the user has nothing unsaved, and adopt the stored
  // version right after saving (e.g. an uploaded logo becomes an asset reference).
  const adoptNextSave = useRef(false);
  useEffect(() => {
    if (!dirty || adoptNextSave.current) {
      adoptNextSave.current = false;
      setDraft(saved);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved]);

  const change = (next: OrganizationProfile) => {
    setDraft(next);
    if (Object.keys(errors).length) setErrors(validateProfile(next));
  };

  const save = async () => {
    const found = validateProfile(draft);
    setErrors(found);
    if (Object.keys(found).length) {
      showToast('Periksa kembali isian yang ditandai.', 'error');
      return;
    }
    if (!orgId || !user) return;
    setSaving(true);
    try {
      adoptNextSave.current = true;
      await saveOrganizationProfile(db, orgId, user.uid, draft);
      showToast('Pengaturan tersimpan.', 'success');
    } catch (error) {
      adoptNextSave.current = false;
      console.error('Failed to save settings', error);
      showToast('Gagal menyimpan pengaturan. Coba lagi.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const sectionProps = { profile: draft, onChange: change, errors, readOnly: !canEdit };

  return (
    <div className="min-h-screen bg-neutral-50 pb-28">
      <div className="container mx-auto px-3 sm:px-4 py-5 sm:py-8 max-w-3xl">
        <Link to="/" className="inline-flex items-center px-3 py-2 -ml-3 text-sm font-medium text-neutral-700 hover:text-primary-700 rounded-lg hover:bg-white transition">
          <ArrowLeft size={16} className="mr-1.5" aria-hidden /> Kembali ke daftar invoice
        </Link>
        <h1 className="mt-3 text-2xl sm:text-3xl font-bold text-neutral-900">Pengaturan</h1>
        <p className="mt-1 text-sm text-neutral-500">Profil bisnis dan nilai default untuk invoice baru. Invoice yang sudah dibuat tidak berubah.</p>

        {!canEdit && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-warning-50 border border-warning-200 px-4 py-3 text-sm text-warning-800" role="note">
            <Lock size={16} aria-hidden /> Hanya owner atau admin yang dapat mengubah pengaturan.
          </div>
        )}

        <div className="mt-6 space-y-4 sm:space-y-6">
          <Card icon={<Building2 size={20} aria-hidden />} title="Profil bisnis" description="Tampil di bagian atas setiap invoice.">
            <BusinessProfileSection {...sectionProps} />
          </Card>
          <Card icon={<Landmark size={20} aria-hidden />} title="Rekening pembayaran" description="Dicantumkan otomatis di catatan pembayaran invoice baru.">
            <BankAccountsSection {...sectionProps} />
          </Card>
          <Card icon={<FileText size={20} aria-hidden />} title="Default invoice" description="Nilai awal saat membuat invoice baru.">
            <InvoiceDefaultsSection {...sectionProps} />
          </Card>
          <Card icon={<Hash size={20} aria-hidden />} title="Penomoran invoice" description="Nomor otomatis yang berurutan untuk invoice baru.">
            <InvoiceNumberingSection {...sectionProps} />
          </Card>
        </div>
      </div>

      {canEdit && (
        <div className="fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur border-t border-neutral-200 px-3 pt-3 pb-safe sm:pb-3 z-20">
          <div className="container mx-auto max-w-3xl flex items-center justify-between gap-3">
            <p className="text-sm text-neutral-500" aria-live="polite">{dirty ? 'Ada perubahan yang belum disimpan.' : 'Semua perubahan tersimpan.'}</p>
            <div className="flex gap-2">
              {dirty && (
                <button type="button" onClick={() => { setDraft(saved); setErrors({}); }} disabled={saving} className="px-4 py-2.5 rounded-xl border border-neutral-200 text-sm font-medium text-neutral-700 hover:bg-neutral-50 transition">
                  Batalkan
                </button>
              )}
              <button type="button" onClick={save} disabled={!dirty || saving} className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-primary-700 hover:bg-primary-800 disabled:opacity-50 disabled:cursor-not-allowed transition">
                {saving ? 'Menyimpan…' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Settings;
