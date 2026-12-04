import React, { useEffect, useRef, useState } from "react";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { ArrowLeft, Download, MoreHorizontal, Pencil } from "lucide-react";
import InvoicePreview from "../components/InvoicePreview";
import PreviewScaler from "../components/PreviewScaler";
import TemplateSelector, {
  InvoiceTemplate,
} from "../components/TemplateSelector";
import {
  Button,
  ButtonLink,
  Card,
  Dropdown,
  PageSpinner,
  StatusBadge,
} from "../components/ui";
import { useInvoices } from "../context/InvoiceContext";
import { usePdfExport } from "../hooks/usePdfExport";
import { useInvoiceActions } from "../hooks/useInvoiceActions";
import { displayStatus, todayIn } from "../../shared/invoiceStatus";
import { formatCurrency, formatDate } from "../utils/format";
import { ROUTES } from "../config/navigation";

const Row = ({
  label,
  strong,
  children,
}: {
  label: string;
  strong?: boolean;
  children: React.ReactNode;
}) => (
  <div className="flex justify-between gap-3">
    <dt className="shrink-0 text-neutral-500">{label}</dt>
    <dd
      className={`min-w-0 truncate text-right tabular-nums ${strong ? "font-semibold text-neutral-900" : "text-neutral-800"}`}
    >
      {children}
    </dd>
  </div>
);

/** One invoice: the document, its key facts and what can be done with it. */
const InvoiceView: React.FC = () => {
  const { id = "" } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { getInvoice, loading } = useInvoices();
  const actions = useInvoiceActions();
  const [template, setTemplate] = useState<InvoiceTemplate>("modern");
  const [today] = useState(() => todayIn());
  const invoice = getInvoice(id) ?? null;
  const { exportPdf, isExporting, captureArea } = usePdfExport(
    invoice,
    template,
  );

  // "Download PDF" from the list opens this page and downloads once.
  const wantsDownload = useRef(
    !!(location.state as { download?: boolean } | null)?.download,
  );
  useEffect(() => {
    if (!invoice || !wantsDownload.current) return;
    wantsDownload.current = false;
    navigate(location.pathname, { replace: true, state: null });
    const timer = setTimeout(exportPdf, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoice]);

  if (loading) return <PageSpinner />;
  if (!invoice) return <Navigate to={ROUTES.invoices} replace />;

  const status = displayStatus(invoice, today);
  const money = (n = 0) => formatCurrency(n, invoice.currency);
  const paid = status === "paid";
  const left = paid ? 0 : (invoice.balanceDue ?? invoice.total);

  return (
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
      <ButtonLink
        to={ROUTES.invoices}
        variant="ghost"
        size="sm"
        icon={<ArrowLeft size={16} />}
        className="-ml-2 mb-3"
      >
        Semua invoice
      </ButtonLink>

      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="break-all text-2xl font-bold tracking-tight text-neutral-900 sm:text-3xl">
              {invoice.invoiceNumber}
            </h1>
            <StatusBadge status={status} />
          </div>
          <p className="mt-1 truncate text-sm text-neutral-600">
            {invoice.customerId ? (
              <Link
                to={ROUTES.customer(invoice.customerId)}
                className="font-medium text-primary-700 hover:underline"
              >
                {invoice.customer.name}
              </Link>
            ) : (
              <span className="font-medium text-neutral-800">
                {invoice.customer.name}
              </span>
            )}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            onClick={exportPdf}
            loading={isExporting}
            icon={<Download size={16} />}
            className="flex-1 sm:flex-none"
          >
            {isExporting ? "Membuat PDF…" : "Download PDF"}
          </Button>
          <ButtonLink
            to={ROUTES.editInvoice(invoice.id)}
            variant="secondary"
            icon={<Pencil size={16} />}
          >
            Edit
          </ButtonLink>
          <Dropdown
            label="Aksi lain"
            triggerClassName="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50"
            trigger={<MoreHorizontal size={18} aria-hidden />}
            items={actions.menuItems(invoice, {
              omit: ["view", "edit", "download"],
              afterDelete: () => navigate(ROUTES.invoices, { replace: true }),
            })}
          />
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr] lg:gap-6">
        <div className="min-w-0 rounded-2xl bg-neutral-100 p-3 sm:p-4 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:p-6">
          <PreviewScaler className="rounded-lg bg-white shadow-md">
            <InvoicePreview invoice={invoice} template={template} />
          </PreviewScaler>
        </div>

        <Card
          padding="sm"
          className="order-first sm:p-5 lg:order-none lg:col-start-2 lg:row-start-1"
        >
          <h2 className="mb-3 text-sm font-semibold text-neutral-900">
            Ringkasan
          </h2>
          <dl className="space-y-2 text-sm">
            <Row label="Tanggal">
              {formatDate(invoice.date, invoice.language)}
            </Row>
            <Row label="Jatuh tempo">
              <span
                className={
                  status === "overdue"
                    ? "font-medium text-danger-700"
                    : undefined
                }
              >
                {formatDate(invoice.dueDate, invoice.language)}
              </span>
            </Row>
            {invoice.customer.email && (
              <Row label="Email">{invoice.customer.email}</Row>
            )}
            {invoice.customer.phone && (
              <Row label="Telepon">{invoice.customer.phone}</Row>
            )}
          </dl>
          <dl className="mt-3 space-y-2 border-t border-neutral-100 pt-3 text-sm">
            <Row label="Subtotal">{money(invoice.subtotal)}</Row>
            {invoice.taxTotal ? (
              <Row label="Pajak">{money(invoice.taxTotal)}</Row>
            ) : null}
            <Row label="Total" strong>
              {money(invoice.total)}
            </Row>
            {invoice.downPaymentAmount ? (
              <Row label="DP dibayar">{money(invoice.downPaymentAmount)}</Row>
            ) : null}
          </dl>
          <div className="mt-3 flex items-baseline justify-between gap-3 rounded-xl bg-neutral-50 px-3 py-2.5">
            <span className="text-sm text-neutral-600">
              {left > 0 ? "Sisa tagihan" : "Status"}
            </span>
            <span
              className={`text-base font-bold tabular-nums ${left > 0 ? "text-neutral-900" : "text-success-700"}`}
            >
              {left > 0 ? money(left) : "Lunas"}
            </span>
          </div>
        </Card>
        <Card padding="sm" className="sm:p-5 lg:col-start-2 lg:row-start-2">
          <h2 className="mb-3 text-sm font-semibold text-neutral-900">
            Template
          </h2>
          <TemplateSelector
            compact
            selectedTemplate={template}
            onTemplateChange={setTemplate}
          />
        </Card>
      </div>

      {captureArea}
      {actions.dialog}
    </div>
  );
};

export default InvoiceView;
