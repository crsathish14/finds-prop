/**
 * Hides phone numbers and email addresses in a text (builder posting plan, PR 9, ADR-259). The report a builder sends
 * about a chat is masked before it is saved; this is the same rule as the database function `mask_contact_text`, which
 * is the one that decides what is stored. Ten digits or more (Tamil digits too, with the usual spaces, dots, brackets
 * and dashes between them) are a phone number; a price, an area or a date has fewer digits and is left alone.
 */
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/gu;
const PHONE = /\+?(?:[0-9\u0BE6-\u0BEF][\s().-]?){9,}[0-9\u0BE6-\u0BEF]/gu;

export const EMAIL_HIDDEN = "[email hidden]";
export const PHONE_HIDDEN = "[phone hidden]";

export function maskContacts(text: string): string {
  return text.replace(EMAIL, EMAIL_HIDDEN).replace(PHONE, PHONE_HIDDEN);
}
