import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BellRing, CheckCircle2, Eye, FilePlus2, HandCoins, Link2, Send, Wallet, XCircle, type LucideIcon } from 'lucide-react';
import { Card } from '../ui';
import { cn } from '../ui/cn';
import { db } from '../../config/firebase';
import { useOrg } from '../../context/OrgContext';
import { subscribePayments } from '../../services/payments';
import { subscribeClaims } from '../../services/claims';
import { buildTimeline, type ActivityKind } from '../../utils/timeline';
import { formatDate, formatDateTime } from '../../utils/format';
import type { Invoice, InvoiceDelivery, InvoicePayment, PaymentClaim } from '../../types/invoice';

const ICONS: Record<ActivityKind, { icon: LucideIcon; tone: string }> = {
  created: { icon: FilePlus2, tone: 'bg-neutral-100 text-neutral-600' },
  sent: { icon: Send, tone: 'bg-primary-50 text-primary-700' },
  reminder: { icon: BellRing, tone: 'bg-primary-50 text-primary-700' },
  link: { icon: Link2, tone: 'bg-neutral-100 text-neutral-600' },
  failed: { icon: XCircle, tone: 'bg-danger-50 text-danger-600' },
  viewed: { icon: Eye, tone: 'bg-primary-50 text-primary-700' },
  claim: { icon: HandCoins, tone: 'bg-warning-50 text-warning-700' },
  rejected: { icon: XCircle, tone: 'bg-danger-50 text-danger-600' },
  payment: { icon: Wallet, tone: 'bg-success-50 text-success-700' },
  paid: { icon: CheckCircle2, tone: 'bg-success-600 text-white' },
  overdue: { icon: AlertTriangle, tone: 'bg-danger-50 text-danger-600' },
  void: { icon: XCircle, tone: 'bg-neutral-100 text-neutral-500' },
};

const COLLAPSED = 6;

interface ActivityCardProps {
  invoice: Invoice;
  /** The sending log, already loaded by the page; null while loading. */
  deliveries: InvoiceDelivery[] | null;
  today: string;
}

/** What happened to the invoice, newest first (F5-08). */
const ActivityCard = ({ invoice, deliveries, today }: ActivityCardProps) => {
  const { orgId } = useOrg();
  const [payments, setPayments] = useState<InvoicePayment[] | null>(null);
  const [claims, setClaims] = useState<PaymentClaim[] | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!orgId) return;
    const fail = (what: string) => (error: Error) => console.error(`Failed to load ${what} for the timeline`, error);
    const stopPayments = subscribePayments(db, orgId, invoice.id, setPayments, fail('payments'));
    const stopClaims = subscribeClaims(db, orgId, invoice.id, setClaims, fail('claims'));
    return () => {
      stopPayments();
      stopClaims();
    };
  }, [orgId, invoice.id]);

  const activities = useMemo(
    () => buildTimeline(invoice, { deliveries, payments, claims }, today),
    [invoice, deliveries, payments, claims, today]
  );
  const shown = expanded ? activities : activities.slice(0, COLLAPSED);

  return (
    <Card padding="sm" className="sm:p-5">
      <h2 className="mb-3 text-sm font-semibold text-neutral-900">Aktivitas</h2>
      <ol className="relative">
        {shown.map((a, i) => {
          const { icon: Icon, tone } = ICONS[a.kind];
          const last = i === shown.length - 1;
          return (
            <li key={a.id} className="relative flex gap-3 pb-4 last:pb-0">
              {!last && <span aria-hidden className="absolute left-[0.8125rem] top-7 h-[calc(100%-1.75rem)] w-px bg-neutral-200" />}
              <span className={cn('flex h-[1.625rem] w-[1.625rem] shrink-0 items-center justify-center rounded-full', tone)}>
                <Icon size={13} aria-hidden />
              </span>
              <div className="min-w-0 pt-0.5">
                <p className="text-sm font-medium leading-snug text-neutral-900">{a.title}</p>
                {a.detail && <p className="break-words text-xs text-neutral-600">{a.detail}</p>}
                <p className="mt-0.5 text-xs text-neutral-500">
                  <time dateTime={a.at}>{a.dateOnly ? formatDate(a.at, 'id') : formatDateTime(a.at)}</time>
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      {activities.length > COLLAPSED && (
        <button
          type="button"
          onClick={() => setExpanded(v => !v)}
          aria-expanded={expanded}
          className="mt-3 text-xs font-medium text-primary-700 hover:underline"
        >
          {expanded ? 'Tampilkan lebih sedikit' : `Tampilkan semua (${activities.length})`}
        </button>
      )}
    </Card>
  );
};

export default ActivityCard;
