import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Button, Card, CardHeader, PageHeader } from '../components/ui';
import { Building2, Landmark, FileText, Lock, Hash, MessageSquareText, PenLine } from 'lucide-react';
import { db } from '../config/firebase';
import { useOrg } from '../context/OrgContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { saveOrganizationProfile } from '../services/organization';
import { normalizeProfile, profileFromOrganization, ProfileErrors, validateProfile } from '../utils/organization';
import {
  BankAccountsSection,
  BusinessProfileSection,
  InvoiceDefaultsSection,
  InvoiceNumberingSection,
  SignatureSection,
} from '../components/settings/ProfileSections';
import { MessagesSection } from '../components/settings/MessagesSection';
import { useWorkspaceExport } from '../hooks/useWorkspaceExport';
import { Database, Download } from 'lucide-react';
import type { OrganizationProfile } from '../types/organization';

const Section: React.FC<{ icon: React.ReactNode; title: string; description: string; children: React.ReactNode }> = ({
  icon,
  title,
  description,
  children,
}) => {
  const titleId = useId();
  return (
    <Card role="region" aria-labelledby={titleId}>
      <CardHeader icon={icon} title={title} titleId={titleId} description={description} className="mb-5" />
      {children}
    </Card>
  );
};

const Settings: React.FC = () => {
  const { orgId, organization, role } = useOrg();
  const { showToast } = useToast();
  const { user } = useAuth();
  const canEdit = role === 'owner' || role === 'admin';
  const { exportWorkbook, exporting } = useWorkspaceExport();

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
    <div className={canEdit ? 'pb-24' : undefined}>
      <div className="mx-auto max-w-3xl px-3 py-5 sm:px-6 sm:py-8">
        <PageHeader
          title="Pengaturan"
          description="Profil bisnis dan nilai default untuk invoice baru. Invoice yang sudah dibuat tidak berubah."
          className="mb-0 sm:mb-0"
        />

        {!canEdit && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-warning-50 border border-warning-200 px-4 py-3 text-sm text-warning-800" role="note">
            <Lock size={16} aria-hidden /> Hanya owner atau admin yang dapat mengubah pengaturan.
          </div>
        )}

        <div className="mt-6 space-y-4 sm:space-y-6">
          <Section icon={<Building2 size={20} aria-hidden />} title="Profil bisnis" description="Tampil di bagian atas setiap invoice.">
            <BusinessProfileSection {...sectionProps} />
          </Section>
          <Section icon={<Landmark size={20} aria-hidden />} title="Pembayaran" description="Rekening dan QRIS ini tercantum di bagian Pembayaran pada invoice baru.">
            <BankAccountsSection {...sectionProps} />
          </Section>
          <Section
            icon={<PenLine size={20} aria-hidden />}
            title="Tanda tangan & cap"
            description="Tercetak di bagian bawah invoice baru, dengan stempel LUNAS atau DP otomatis."
          >
            <SignatureSection {...sectionProps} />
          </Section>
          <Section icon={<FileText size={20} aria-hidden />} title="Default invoice" description="Nilai awal saat membuat invoice baru.">
            <InvoiceDefaultsSection {...sectionProps} />
          </Section>
          <Section icon={<Hash size={20} aria-hidden />} title="Penomoran invoice" description="Nomor otomatis yang berurutan untuk invoice baru.">
            <InvoiceNumberingSection {...sectionProps} />
          </Section>
          <Section icon={<MessageSquareText size={20} aria-hidden />} title="Pesan pengiriman" description="Teks awal saat mengirim invoice lewat WhatsApp atau email.">
            <MessagesSection {...sectionProps} />
          </Section>
          <Section
            icon={<Database size={20} aria-hidden />}
            title="Data Anda"
            description="Data bisnis Anda tetap milik Anda. Unduh semuanya kapan saja."
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-neutral-600">
                Satu file Excel berisi semua invoice, item, pembayaran, dan pelanggan.
              </p>
              <Button variant="secondary" icon={<Download size={16} />} loading={exporting} onClick={exportWorkbook} className="shrink-0">
                Unduh Excel
              </Button>
            </div>
          </Section>
        </div>
      </div>

      {canEdit && (
        <div className="fixed inset-x-0 bottom-[var(--app-bottom)] z-20 border-t border-neutral-200 bg-white/95 px-3 py-3 backdrop-blur lg:left-64">
          <div className="container mx-auto max-w-3xl flex items-center justify-between gap-3">
            <p className="text-sm text-neutral-500" aria-live="polite">{dirty ? 'Ada perubahan yang belum disimpan.' : 'Semua perubahan tersimpan.'}</p>
            <div className="flex gap-2">
              {dirty && (
                <Button variant="secondary" onClick={() => { setDraft(saved); setErrors({}); }} disabled={saving}>
                  Batalkan
                </Button>
              )}
              <Button onClick={save} disabled={!dirty} loading={saving}>
                {saving ? 'Menyimpan…' : 'Simpan'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Settings;
