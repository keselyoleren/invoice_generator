import { whatsappNumber } from '../../shared/contact';

export { whatsappNumber };

/** wa.me link with the message filled in; without a number WhatsApp asks for the contact. */
export const whatsappUrl = (phone: string | undefined | null, text: string) => {
  const number = whatsappNumber(phone);
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
};
