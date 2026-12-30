// Input rules shared by templates, outbox and the contact form.

const EMAIL = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
// C0/C1 controls plus the Unicode line separators: none may reach a mail header.
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const CONTROL_EXCEPT_NEWLINE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/;

export const SITE_ORIGIN = "https://lifecode.iai.one";

export class MailInputError extends Error {
  constructor(field) {
    super(`invalid mail input: ${field}`);
    this.name = "MailInputError";
    this.field = field;
  }
}

export function email(value, field = "email") {
  if (typeof value !== "string" || value.length > 254 || !EMAIL.test(value)) throw new MailInputError(field);
  return value;
}

export function line(value, field, max = 200) {
  if (typeof value !== "string") throw new MailInputError(field);
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max || CONTROL.test(trimmed)) throw new MailInputError(field);
  return trimmed;
}

export function block(value, field, max = 4000) {
  if (typeof value !== "string") throw new MailInputError(field);
  const trimmed = value.replace(/\r\n?/g, "\n").trim();
  if (!trimmed || trimmed.length > max || CONTROL_EXCEPT_NEWLINE.test(trimmed)) throw new MailInputError(field);
  return trimmed;
}

export function code(value, field) {
  if (typeof value !== "string" || !/^[A-Z0-9][A-Z0-9-]{5,39}$/.test(value)) throw new MailInputError(field);
  return value;
}

export function locale(value) {
  return typeof value === "string" && value.toLowerCase().startsWith("en") ? "en" : "vi";
}

/** Amounts are integers in the smallest unit: đồng for VND, cents for USD. */
export function money(amountMinor, currency) {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new MailInputError("amountMinor");
  if (currency === "VND") return `${String(amountMinor).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} VND`;
  if (currency === "USD") return `${(amountMinor / 100).toFixed(2)} USD`;
  throw new MailInputError("currency");
}

export function timestamp(value, field) {
  const parsed = typeof value === "string" ? Date.parse(value) : NaN;
  if (!Number.isFinite(parsed)) throw new MailInputError(field);
  return new Date(parsed).toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

/** Links in mail may only point at this product: a caller cannot turn a receipt into a phishing mail. */
export function siteUrl(value, field) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new MailInputError(field);
  }
  if (url.origin !== SITE_ORIGIN || url.username || url.password || CONTROL.test(value)) throw new MailInputError(field);
  return url.href;
}
