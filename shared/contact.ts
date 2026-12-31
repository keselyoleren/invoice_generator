/**
 * Comparing people by name and phone number. Shared by the app and Cloud Functions.
 *
 * Self-contained on purpose: functions/ compiles this file on its own.
 */

/** Name as compared for duplicates and search: trimmed, single spaces, lower case. */
export const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * A phone number as WhatsApp wants it: digits with the country code, no plus.
 * Indonesian numbers written locally (0812…, 812…) get 62. Returns '' when it
 * does not look like a phone number.
 */
export const whatsappNumber = (phone: string | undefined | null): string => {
  let digits = (phone ?? '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith('8')) digits = `62${digits}`;
  return digits.length >= 9 && digits.length <= 15 ? digits : '';
};
