import { Document, Image, Page, StyleSheet, Text, View, type Styles } from '@react-pdf/renderer';
import type { Invoice, InvoiceTemplate } from '../types/invoice';
import { formatCurrency, formatDate } from '../utils/format';
import { invoiceLabels } from '../utils/invoiceLabels';
import { statusLabel } from '../utils/invoiceStatus';
import { documentSummary } from '../utils/invoiceDocument';
import { todayIn, type DisplayStatus } from '../../shared/invoiceStatus';

/*
 * The invoice as a PDF with real text (F4-01). It mirrors the on-screen
 * InvoicePreview and its four templates: the amount due and due date first,
 * then the items, where to pay and the totals (F4-02). Kept free of browser and
 * Firebase code so it can be rendered on a server too: images come in ready to embed.
 *
 * Sizes are in points (A4 is 595 x 842). The preview is 794px wide, so 1px of
 * the preview is 0.75pt here.
 */

type Style = Styles[string];

const PAGE_PAD_X = 30;
/** Space above the content on continuation pages; page one starts with the header band. */
const PAGE_PAD_TOP = 28;
const PAGE_PAD_BOTTOM = 40;

const C = {
  white: '#ffffff',
  gray50: '#f9fafb',
  gray100: '#f3f4f6',
  gray200: '#e5e7eb',
  gray400: '#9ca3af',
  gray500: '#6b7280',
  gray600: '#4b5563',
  gray700: '#374151',
  gray900: '#111827',
  slate50: '#f8fafc',
  slate100: '#f1f5f9',
  slate200: '#e2e8f0',
  slate900: '#0f172a',
  blue50: '#eff6ff',
  blue100: '#dbeafe',
  blue200: '#bfdbfe',
  blue800: '#1e40af',
  blue900: '#1e3a8a',
  orange600: '#ea580c',
  orange700: '#c2410c',
  emerald50: '#ecfdf5',
  emerald200: '#a7f3d0',
  emerald700: '#047857',
  emerald800: '#065f46',
  red600: '#dc2626',
  red700: '#b91c1c',
};

interface Theme {
  font: 'Helvetica' | 'Times-Roman';
  /** Header band; text on it is white when `dark`. */
  header: Style;
  dark: boolean;
  /** Name and logo on the right, title on the left (classic). */
  reverse: boolean;
  subHeader: Style;
  accent: string;
  tableHeader: Style;
  tableHeaderText: string;
  rowBorder: string;
  totalBox: string;
  /** The amount-due card next to the customer. */
  card: Style;
  footer: Style;
  footerText: string;
}

const THEMES: Record<InvoiceTemplate, Theme> = {
  modern: {
    font: 'Helvetica',
    header: { backgroundColor: C.slate900 },
    dark: true,
    reverse: false,
    subHeader: { backgroundColor: C.slate50, borderBottomWidth: 0.75, borderBottomColor: C.slate100 },
    accent: C.slate900,
    tableHeader: { backgroundColor: C.slate900, borderRadius: 6 },
    tableHeaderText: C.white,
    rowBorder: C.slate100,
    totalBox: C.slate50,
    card: { backgroundColor: C.white, borderWidth: 0.75, borderColor: C.slate200 },
    footer: { backgroundColor: C.slate900 },
    footerText: C.white,
  },
  professional: {
    font: 'Helvetica',
    header: { backgroundColor: C.blue800 },
    dark: true,
    reverse: false,
    subHeader: { backgroundColor: C.blue50, borderBottomWidth: 0.75, borderBottomColor: C.blue100 },
    accent: C.blue800,
    tableHeader: { backgroundColor: C.blue800, borderRadius: 6 },
    tableHeaderText: C.white,
    rowBorder: C.blue50,
    totalBox: C.blue50,
    card: { backgroundColor: C.white, borderWidth: 0.75, borderColor: C.blue200 },
    footer: { backgroundColor: C.blue800 },
    footerText: C.white,
  },
  classic: {
    font: 'Times-Roman',
    header: { borderBottomWidth: 1.5, borderBottomColor: C.gray900 },
    dark: false,
    reverse: true,
    subHeader: { borderBottomWidth: 0.75, borderBottomColor: C.gray200 },
    accent: C.gray900,
    tableHeader: { backgroundColor: C.gray100, borderTopWidth: 1.5, borderBottomWidth: 1.5, borderColor: C.gray900 },
    tableHeaderText: C.gray900,
    rowBorder: C.gray200,
    totalBox: C.white,
    card: { borderWidth: 1.5, borderColor: C.gray900 },
    footer: { borderTopWidth: 0.75, borderTopColor: C.gray200 },
    footerText: C.gray600,
  },
  minimal: {
    font: 'Helvetica',
    header: {},
    dark: false,
    reverse: false,
    subHeader: {},
    accent: '#000000',
    tableHeader: { borderBottomWidth: 1.5, borderBottomColor: '#000000' },
    tableHeaderText: '#000000',
    rowBorder: C.gray100,
    totalBox: C.white,
    card: { backgroundColor: C.gray50 },
    footer: {},
    footerText: C.gray500,
  },
};

/** Status pill colors, the design tokens of the app (src/index.css). */
const STATUS_COLORS: Record<DisplayStatus, { bg: string; fg: string; border: string }> = {
  draft: { bg: 'rgb(241,245,249)', fg: 'rgb(30,41,59)', border: 'rgb(226,232,240)' },
  sent: { bg: 'rgb(254,243,199)', fg: 'rgb(146,64,14)', border: 'rgb(253,230,138)' },
  partially_paid: { bg: 'rgb(219,234,254)', fg: 'rgb(30,64,175)', border: 'rgb(191,219,254)' },
  paid: { bg: 'rgb(209,250,229)', fg: 'rgb(6,95,70)', border: 'rgb(167,243,208)' },
  overdue: { bg: 'rgb(254,226,226)', fg: 'rgb(153,27,27)', border: 'rgb(254,202,202)' },
  void: { bg: 'rgb(241,245,249)', fg: 'rgb(100,116,139)', border: 'rgb(226,232,240)' },
};

const s = StyleSheet.create({
  page: {
    paddingTop: PAGE_PAD_TOP,
    paddingBottom: PAGE_PAD_BOTTOM,
    fontSize: 9,
    color: C.gray700,
    backgroundColor: C.white,
  },
  band: { paddingHorizontal: PAGE_PAD_X, paddingVertical: 18 },
  // Page one starts flush with the top edge, like the preview.
  first: { marginTop: -PAGE_PAD_TOP },
  row: { flexDirection: 'row' },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  logo: { height: 36, maxWidth: 135, objectFit: 'contain', marginBottom: 9 },
  logoFramed: { backgroundColor: C.white, borderRadius: 6, padding: 4 },
  businessName: { fontSize: 15, fontWeight: 'bold' },
  title: { fontSize: 27, fontWeight: 'bold', lineHeight: 1.15 },
  number: { marginTop: 3, fontSize: 12 },
  small: { marginTop: 3, fontSize: 7.5 },
  badge: {
    marginTop: 9,
    alignSelf: 'flex-end',
    borderWidth: 0.75,
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 3,
    fontSize: 7.5,
    fontWeight: 'bold',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  caption: {
    fontSize: 7.5,
    fontWeight: 'bold',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: C.gray500,
    marginBottom: 6,
  },
  parties: { flex: 1, flexDirection: 'row', paddingRight: 15 },
  party: { flex: 1, paddingRight: 12 },
  partyName: { fontSize: 10.5, fontWeight: 'bold', color: C.gray900, marginBottom: 1.5 },
  // react-pdf resolves a unitless lineHeight against the fontSize of the same style, so set both.
  partyLine: { fontSize: 9, lineHeight: 1.45 },
  card: { width: 205, borderRadius: 8, padding: 12 },
  cardAmount: { fontSize: 20, fontWeight: 'bold', marginTop: -2 },
  cardRule: { marginVertical: 9, borderTopWidth: 0.75, borderTopColor: C.gray200 },
  cardLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 3 },
  cardLabel: { fontSize: 8, color: C.gray500 },
  content: { paddingHorizontal: PAGE_PAD_X, paddingTop: 18, paddingBottom: 12 },
  th: { paddingVertical: 7.5, paddingHorizontal: 9, fontSize: 7.5, fontWeight: 'bold', letterSpacing: 0.7, textTransform: 'uppercase' },
  td: { paddingVertical: 7.5, paddingHorizontal: 9, fontSize: 10.5, color: C.gray600 },
  colDesc: { flex: 1 },
  colQty: { width: 50, textAlign: 'right' },
  colPrice: { width: 92, textAlign: 'right' },
  colTax: { width: 50, textAlign: 'right' },
  colAmount: { width: 98, textAlign: 'right' },
  bottom: { flexDirection: 'row', marginTop: 18 },
  left: { flex: 7, paddingRight: 18 },
  payBox: { flexDirection: 'row', borderWidth: 0.75, borderColor: C.gray200, borderRadius: 6, padding: 9, marginBottom: 12 },
  account: { marginBottom: 7 },
  accountBank: { fontSize: 7.5, fontWeight: 'bold', color: C.gray500, letterSpacing: 0.5, textTransform: 'uppercase' },
  accountNumber: { fontSize: 12, fontWeight: 'bold', color: C.gray900, letterSpacing: 0.6, marginTop: 1 },
  accountName: { fontSize: 8, color: C.gray600, marginTop: 1 },
  qris: { width: 84, alignItems: 'center' },
  qrisImage: { width: 78, height: 78, objectFit: 'contain' },
  qrisCaption: { fontSize: 6.5, color: C.gray500, marginTop: 3, textAlign: 'center' },
  noteBox: {
    fontSize: 9,
    color: C.gray600,
    lineHeight: 1.5,
    backgroundColor: C.gray50,
    borderWidth: 0.75,
    borderColor: C.gray100,
    borderRadius: 6,
    padding: 9,
  },
  terms: { fontSize: 7.5, color: C.gray500, lineHeight: 1.5 },
  totals: { flex: 5 },
  totalBox: { borderRadius: 9, padding: 12 },
  totalLine: { flexDirection: 'row', justifyContent: 'space-between', fontSize: 10.5, color: C.gray600, marginBottom: 6 },
  grand: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 0.75,
    borderTopColor: C.gray200,
    paddingTop: 9,
  },
  dpLine: { flexDirection: 'row', justifyContent: 'space-between', fontSize: 9.5, color: C.blue800, marginTop: 7 },
  balance: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 7,
    paddingTop: 7,
    borderTopWidth: 0.75,
    borderTopColor: C.gray200,
  },
  paidBox: {
    marginTop: 9,
    padding: 7.5,
    borderRadius: 6,
    backgroundColor: C.emerald50,
    borderWidth: 0.75,
    borderColor: C.emerald200,
    fontSize: 7.5,
    color: C.emerald800,
  },
  // Closing row (F4-03): the payment stamp on the left, who signs on the right.
  closing: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 18 },
  paymentStamp: {
    marginLeft: 12,
    marginBottom: 14,
    borderWidth: 2,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    fontSize: 17,
    fontWeight: 'bold',
    letterSpacing: 2,
    transform: 'rotate(-10deg)',
    opacity: 0.85,
  },
  signoff: { width: 180, marginLeft: 'auto', alignItems: 'center' },
  signArea: { width: 180, height: 66, position: 'relative' },
  signStamp: { position: 'absolute', left: 14, top: 0, width: 66, height: 66, objectFit: 'contain', opacity: 0.9 },
  signImage: { position: 'absolute', left: 30, right: 10, top: 6, height: 54, objectFit: 'contain' },
  signLine: { width: 160, borderTopWidth: 0.75, borderTopColor: C.gray400, marginTop: 2, paddingTop: 4, alignItems: 'center' },
  footer: { marginTop: 18, paddingHorizontal: PAGE_PAD_X, paddingVertical: 12, textAlign: 'center' },
  pageNumber: { position: 'absolute', bottom: 17, right: PAGE_PAD_X, fontSize: 7.5, color: C.gray400 },
});

const bold = { fontWeight: 'bold' } as const;
const mono = { fontFamily: 'Courier-Bold' } as const;

export interface InvoiceDocumentProps {
  invoice: Invoice;
  template?: InvoiceTemplate;
  /** The logo as a PNG or JPEG data URL (or a URL the renderer can fetch); empty for none. */
  logo?: string;
  /** The QRIS image, ready to embed like the logo; empty for none. */
  qris?: string;
  /** Signature and company stamp images (F4-03), ready to embed; empty for none. */
  signature?: string;
  stamp?: string;
  /** Today in the workspace's timezone (YYYY-MM-DD), for the overdue status. */
  today?: string;
}

const InvoiceDocument = ({
  invoice,
  template = 'modern',
  logo = '',
  qris = '',
  signature = '',
  stamp = '',
  today = todayIn(),
}: InvoiceDocumentProps) => {
  const theme = THEMES[template] ?? THEMES.modern;
  const t = invoiceLabels(invoice.language);
  const currency = invoice.currency || 'idr';
  const money = (n: number | undefined) => formatCurrency(n ?? 0, currency);
  const summary = documentSummary(invoice, today);
  const { status } = summary;
  const statusColors = STATUS_COLORS[status];
  const onBand = theme.dark ? C.white : theme.accent;
  const muted = theme.dark ? 'rgba(255,255,255,0.8)' : C.gray500;
  const settlement = summary.settles !== null;
  const { business, customer } = invoice;
  const qrisImage = summary.qris ? qris : '';
  const { signoff, paymentStamp } = summary;
  const signatureImage = signoff?.signature ? signature : '';
  const stampImage = signoff?.stamp ? stamp : '';
  const paymentStampColor = paymentStamp === 'stampPaid' ? C.emerald700 : C.blue800;
  const hasPayment = summary.accounts.length > 0 || !!qrisImage;
  const headlineColor =
    status === 'paid' ? C.emerald700 : status === 'void' ? C.gray500 : summary.overdue ? C.red600 : theme.accent;

  const party = (p: { name: string; email: string; address: string; phone?: string }) => (
    <>
      <Text style={s.partyName}>{p.name}</Text>
      {!!p.email && <Text style={s.partyLine}>{p.email}</Text>}
      {!!p.address && <Text style={s.partyLine}>{p.address}</Text>}
      {!!p.phone && <Text style={s.partyLine}>{p.phone}</Text>}
    </>
  );

  const th = { ...s.th, color: theme.tableHeaderText };

  return (
    <Document
      title={`${settlement ? t.settlementInvoice : t.invoice} ${invoice.invoiceNumber}`}
      author={business.name}
      creator="Tagihin"
      producer="Tagihin"
      language={invoice.language === 'en' ? 'en' : 'id'}
    >
      <Page size="A4" style={{ ...s.page, fontFamily: theme.font }}>
        {/* Header */}
        <View style={[s.band, s.first, theme.header]} wrap={false}>
          <View style={[s.between, theme.reverse ? { flexDirection: 'row-reverse', alignItems: 'flex-start' } : { alignItems: 'center' }]}>
            <View>
              {!!logo && (
                <View style={theme.dark ? [s.logoFramed, { alignSelf: 'flex-start', marginBottom: 9 }] : { alignSelf: 'flex-start' }}>
                  <Image src={logo} style={theme.dark ? { ...s.logo, marginBottom: 0 } : s.logo} />
                </View>
              )}
              <Text style={[s.businessName, { color: onBand }]}>{business.name}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[s.title, { color: onBand }]}>{settlement ? t.settlementInvoice : t.invoice}</Text>
              <Text style={[s.number, { color: muted }]}>#{invoice.invoiceNumber}</Text>
              {settlement && !!summary.settles && (
                <Text style={[s.small, { color: muted }]}>
                  {t.settlementFor} <Text style={mono}>#{summary.settles}</Text>
                </Text>
              )}
              <Text
                style={[
                  s.badge,
                  { backgroundColor: statusColors.bg, color: statusColors.fg, borderColor: statusColors.border },
                  status === 'void' ? { textDecoration: 'line-through' } : {},
                ]}
              >
                {statusLabel(status, invoice.language)}
              </Text>
            </View>
          </View>
        </View>

        {/* Bill to, from, and the amount due with its due date */}
        <View style={[s.band, { paddingVertical: 15 }, theme.subHeader]} wrap={false}>
          <View style={[s.row, { alignItems: 'flex-start' }]}>
            <View style={s.parties}>
              <View style={s.party}>
                <Text style={s.caption}>{t.billTo}</Text>
                {party(customer)}
              </View>
              <View style={s.party}>
                <Text style={s.caption}>{t.from}</Text>
                {party(business)}
              </View>
            </View>
            <View style={[s.card, theme.card]}>
              <Text style={s.caption}>{t[summary.headline]}</Text>
              <Text style={[s.cardAmount, { color: headlineColor }, status === 'void' ? { textDecoration: 'line-through' } : {}]}>
                {money(summary.amount)}
              </Text>
              <View style={s.cardRule} />
              <View style={s.cardLine}>
                <Text style={[s.cardLabel, summary.overdue ? { color: C.red700 } : {}]}>{t.dueDate}</Text>
                <Text style={[bold, { fontSize: 10.5, color: summary.overdue ? C.red700 : C.gray900 }]}>
                  {formatDate(invoice.dueDate, invoice.language)}
                </Text>
              </View>
              {summary.overdue && (
                <Text style={[bold, { fontSize: 7.5, color: C.red700, textAlign: 'right', marginTop: 1, textTransform: 'uppercase', letterSpacing: 0.5 }]}>
                  {t.overdue}
                </Text>
              )}
              <View style={s.cardLine}>
                <Text style={s.cardLabel}>{t.invoiceDate}</Text>
                <Text style={{ fontSize: 9, color: C.gray700 }}>{formatDate(invoice.date, invoice.language)}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={s.content}>
          {/* Items: the header repeats on every page the table runs over. */}
          <View>
            <View style={[s.row, theme.tableHeader]} fixed>
              <Text style={[th, s.colDesc]}>{t.description}</Text>
              <Text style={[th, s.colQty]}>{t.qty}</Text>
              <Text style={[th, s.colPrice]}>{t.price}</Text>
              <Text style={[th, s.colTax]}>{t.tax}</Text>
              <Text style={[th, s.colAmount]}>{t.amount}</Text>
            </View>
            {invoice.items.map((item, i) => (
              <View
                key={item.id || i}
                style={[s.row, { borderBottomWidth: 0.75, borderBottomColor: theme.rowBorder }]}
                wrap={false}
              >
                <Text style={[s.td, s.colDesc, { color: C.gray900 }]}>{item.description}</Text>
                <Text style={[s.td, s.colQty]}>{item.quantity}</Text>
                <Text style={[s.td, s.colPrice]}>{money(item.price)}</Text>
                <Text style={[s.td, s.colTax]}>{item.tax ? `${item.tax}%` : '-'}</Text>
                <Text style={[s.td, s.colAmount, bold, { color: C.gray900 }]}>
                  {money((Number(item.quantity) || 0) * (Number(item.price) || 0))}
                </Text>
              </View>
            ))}
          </View>

          {/* Where to pay and notes; totals */}
          <View style={s.bottom}>
            <View style={s.left}>
              {hasPayment && (
                <View wrap={false}>
                  <Text style={s.caption}>{t.payment}</Text>
                  <View style={s.payBox}>
                    <View style={{ flex: 1 }}>
                      {summary.accounts.length > 0 && (
                        <Text style={[s.cardLabel, { marginBottom: 5 }]}>{t.bankTransfer}</Text>
                      )}
                      {summary.accounts.map((a, i) => (
                        <View key={i} style={s.account}>
                          <Text style={s.accountBank}>{a.bank}</Text>
                          <Text style={s.accountNumber}>{a.accountNumber}</Text>
                          {!!a.accountName && (
                            <Text style={s.accountName}>
                              {t.accountName}: {a.accountName}
                            </Text>
                          )}
                        </View>
                      ))}
                    </View>
                    {!!qrisImage && (
                      <View style={s.qris}>
                        <Image src={qrisImage} style={s.qrisImage} />
                        <Text style={s.qrisCaption}>{t.scanQris}</Text>
                      </View>
                    )}
                  </View>
                </View>
              )}
              {!!invoice.notes && (
                <View style={{ marginBottom: 12 }}>
                  <Text style={s.caption} minPresenceAhead={24}>
                    {summary.structuredPayment ? t.notes : t.paymentInfo}
                  </Text>
                  <Text style={s.noteBox}>{invoice.notes}</Text>
                </View>
              )}
            </View>

            <View style={s.totals} wrap={false}>
              <View style={[s.totalBox, { backgroundColor: theme.totalBox }]}>
                <View style={s.totalLine}>
                  <Text>{t.subtotal}</Text>
                  <Text style={[bold, { color: C.gray900 }]}>{money(invoice.subtotal)}</Text>
                </View>
                <View style={s.totalLine}>
                  <Text>{t.taxTotal}</Text>
                  <Text style={[bold, { color: C.gray900 }]}>{money(invoice.taxTotal)}</Text>
                </View>
                <View style={s.grand}>
                  <Text style={[bold, { fontSize: 12, color: C.gray900 }]}>{t.total}</Text>
                  <Text style={[bold, { fontSize: summary.downPayment ? 12 : 13.5, color: summary.downPayment ? C.gray900 : theme.accent }]}>
                    {money(invoice.total)}
                  </Text>
                </View>

                {summary.downPayment && (
                  <>
                    <View style={s.dpLine}>
                      <Text>
                        {t[summary.downPayment.label]} ({summary.downPayment.percentage.toFixed(1)}%)
                      </Text>
                      <Text style={bold}>- {money(summary.downPayment.amount)}</Text>
                    </View>
                    <View style={s.balance}>
                      <Text style={[bold, { fontSize: 12, color: C.orange700 }]}>{t.balanceDue}</Text>
                      <Text style={[bold, { fontSize: 13.5, color: C.orange600 }]}>{money(summary.amount)}</Text>
                    </View>
                  </>
                )}

                {status === 'paid' && (
                  <View style={s.paidBox}>
                    <Text style={[bold, { textTransform: 'uppercase', letterSpacing: 0.5 }]}>{t.paidInFull}</Text>
                    {settlement && !!summary.settles && (
                      <Text style={{ marginTop: 2 }}>
                        {t.settlementFor} <Text style={mono}>#{summary.settles}</Text>
                      </Text>
                    )}
                  </View>
                )}
              </View>
            </View>
          </View>

          {!!invoice.terms && (
            <View style={{ marginTop: 6 }}>
              <Text style={s.caption} minPresenceAhead={24}>{t.terms}</Text>
              <Text style={s.terms}>{invoice.terms}</Text>
            </View>
          )}

          {(paymentStamp || signoff) && (
            <View style={s.closing} wrap={false}>
              {paymentStamp && (
                <Text style={[s.paymentStamp, { color: paymentStampColor, borderColor: paymentStampColor }]}>{t[paymentStamp]}</Text>
              )}
              {signoff && (
                <View style={s.signoff}>
                  <Text style={[s.cardLabel, { marginBottom: 2 }]}>{t.sincerely}</Text>
                  <View style={s.signArea}>
                    {!!stampImage && <Image src={stampImage} style={s.signStamp} />}
                    {!!signatureImage && <Image src={signatureImage} style={s.signImage} />}
                  </View>
                  <View style={s.signLine}>
                    <Text style={[bold, { fontSize: 10, color: C.gray900 }]}>{signoff.name || business.name}</Text>
                    {!!signoff.title && <Text style={{ fontSize: 8, color: C.gray500, marginTop: 1 }}>{signoff.title}</Text>}
                  </View>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Footer */}
        <View style={[s.footer, theme.footer]} wrap={false}>
          <Text style={[bold, { fontSize: 10.5, color: theme.footerText }]}>{business.name}</Text>
          <Text style={{ marginTop: 2, fontSize: 9, color: theme.footerText, opacity: 0.75 }}>{t.thankYou}</Text>
        </View>

        <Text
          style={s.pageNumber}
          fixed
          render={({ pageNumber, totalPages }) => (totalPages > 1 ? `${pageNumber} / ${totalPages}` : '')}
        />
      </Page>
    </Document>
  );
};

export default InvoiceDocument;
