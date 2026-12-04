/**
 * Invoice email content (F5-04), built by the Cloud Function sendInvoiceEmail.
 * Self-contained on purpose: functions/ compiles shared/ on its own.
 */

export const EMAIL_PATTERN = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;
export const isEmail = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 320 && EMAIL_PATTERN.test(value);

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/**
 * The sender: the business name with the configured address, e.g.
 * `"Studio Kopi" <invoice@tagihin.app>`. Quotes and angle brackets in the
 * name are dropped so it cannot change the address.
 */
export const senderAddress = (configured: string, businessName: string) => {
  const address = /<([^>]+)>/.exec(configured)?.[1] ?? configured.trim();
  const name = businessName.replace(/["<>\\\r\n]/g, '').trim().slice(0, 80);
  return name ? `"${name} via Tagihin" <${address}>` : `Tagihin <${address}>`;
};

/** The message as simple HTML: text kept as written, links clickable, plus a button to the invoice. */
export const emailHtml = (message: string, options: { link?: string; buttonLabel: string; footer: string }) => {
  const body = escapeHtml(message)
    .replace(/(https:\/\/[^\s<]+)/g, '<a href="$1" style="color:#0F766E">$1</a>')
    .replace(/\r?\n/g, '<br>');
  const button = options.link
    ? `<p style="margin:24px 0"><a href="${escapeHtml(options.link)}" style="background:#0F766E;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600;display:inline-block">${escapeHtml(options.buttonLabel)}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#f8fafc;padding:24px;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a">
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;padding:28px;line-height:1.6;font-size:15px">${body}${button}</div>
<p style="max-width:560px;margin:16px auto 0;color:#64748b;font-size:12px;text-align:center">${escapeHtml(options.footer)}</p>
</body></html>`;
};

/** A safe attachment file name ending in .pdf. */
export const pdfFilename = (name: unknown) => {
  const base = (typeof name === 'string' ? name : '').replace(/\.pdf$/i, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return `${base || 'invoice'}.pdf`;
};
