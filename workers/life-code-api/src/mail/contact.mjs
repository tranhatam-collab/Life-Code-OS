// POST /api/v1/contact: one notice to the seller, one fixed receipt to the sender.
import { readMailConfig } from "./config.mjs";
import { enqueueOwnerMail, enqueueSaleMail } from "./outbox.mjs";
import { MailInputError, block, email, line, locale as mailLocale } from "./validate.mjs";

const TOPICS = new Set(["support", "order", "refund", "privacy", "partnership", "licensing", "other"]);
const MAX_BODY = 8 * 1024;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function ticketCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return `LC-${Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("")}`;
}

async function readBody(request) {
  if (!String(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) return { status: 415 };
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY) return { status: 413 };
  try {
    const body = JSON.parse(text);
    return body && typeof body === "object" && !Array.isArray(body) ? { body } : { status: 400 };
  } catch {
    return { status: 400 };
  }
}

/**
 * Returns {status, body}; the caller adds CORS and security headers.
 * `rateLimit(key, limit, windowSeconds)` resolves to null while under the limit.
 */
export async function handleContact(request, env, { db, rateLimit, ip }) {
  const config = readMailConfig(env);
  const available = Boolean(db) && config.ready;
  // The page asks first and keeps the form hidden while mail is not set up.
  if (request.method === "GET" || request.method === "HEAD") return { status: 200, body: { available } };
  if (request.method !== "POST") return { status: 405, body: { error: "METHOD_NOT_ALLOWED" } };
  // Refuse rather than accept a message that nothing would ever deliver.
  if (!available) return { status: 503, body: { error: "CONTACT_UNAVAILABLE" } };

  const limited = async (key, limit) => (await rateLimit(key, limit, 3600)) !== null;
  if (await limited(`contact:ip:${String(ip || "unknown").slice(0, 64)}`, 5)) return { status: 429, body: { error: "RATE_LIMITED" } };

  const read = await readBody(request);
  if (!read.body) return { status: read.status, body: { error: "INVALID_REQUEST" } };
  const input = read.body;

  const ticket = ticketCode();
  // Hidden field that people never see; answer as if accepted and store nothing.
  if (input.website) return { status: 202, body: { ok: true, ticket } };

  let fields;
  try {
    if (!TOPICS.has(input.topic)) throw new MailInputError("topic");
    fields = {
      ticketCode: ticket,
      name: line(input.name, "name", 80),
      fromEmail: email(input.email, "email"),
      topic: input.topic,
      message: block(input.message, "message"),
    };
  } catch (error) {
    if (!(error instanceof MailInputError)) throw error;
    return { status: 400, body: { error: "INVALID_FIELD", field: error.field } };
  }

  // Caps how often a stranger's address can be made to receive the receipt.
  if (await limited(`contact:to:${fields.fromEmail.toLowerCase()}`.slice(0, 200), 3)) return { status: 429, body: { error: "RATE_LIMITED" } };
  // Also keeps form spam from using up the provider quota that receipts need.
  if (await limited("contact:all", 30)) return { status: 429, body: { error: "RATE_LIMITED" } };

  await enqueueOwnerMail(db, env, { event: "owner_contact_message", refId: ticket, data: fields, replyTo: fields.fromEmail });
  await enqueueSaleMail(db, {
    event: "contact_ack",
    orderId: ticket,
    to: fields.fromEmail,
    locale: mailLocale(input.lang),
    data: { ticketCode: ticket },
  });
  return { status: 202, body: { ok: true, ticket } };
}
