// Queue each event once and send it from the cron. The send binding has no
// idempotency key: a mail can go out twice only if the Worker dies, or D1 stays
// down, after Cloudflare took it and before the row says so.
import { readMailConfig } from "./config.mjs";
import { createCloudflareSender } from "./cloudflare.mjs";
import { BUYER_EVENTS, OWNER_EVENTS, renderMail } from "./templates.mjs";
import { MailInputError, email, locale as mailLocale } from "./validate.mjs";

// Spread over more than a day, so a used-up daily sending quota has time to reset.
const RETRY_DELAYS = [60, 300, 1800, 7200, 21600, 43200, 43200];
// A mail first tried longer ago than this is stale: a person decides.
const RETRY_WINDOW = 36 * 3600;
const LEASE_SECONDS = 120;
// Placeholder identity, used only to prove at enqueue time that the data renders.
const PROBE = { seller: "probe", sellerAddress: "probe", sellerTaxId: "probe", support: "probe@example.com" };

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function insert(db, { dedupeKey, event, to, replyTo, lang, data, now }) {
  const payload = canonical(data);
  const hash = await sha256(canonical({ event, to, replyTo: replyTo ?? null, lang, data }));
  await db
    .prepare(
      `INSERT OR IGNORE INTO sale_mail_outbox
         (id, dedupe_key, event, to_address, reply_to, locale, payload_json, payload_hash, next_attempt_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(crypto.randomUUID(), dedupeKey, event, to, replyTo ?? null, lang, payload, hash, now, new Date(now * 1000).toISOString())
    .run();
  const row = await db.prepare("SELECT id, payload_hash FROM sale_mail_outbox WHERE dedupe_key = ?").bind(dedupeKey).first();
  if (!row) return { status: "error" };
  // Same key, different content: keep the first one and tell the caller.
  if (row.payload_hash !== hash) return { status: "conflict", id: row.id };
  return { status: "queued", id: row.id };
}

function checkSequence(sequence) {
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 999) throw new MailInputError("sequence");
  return sequence;
}

/**
 * The one call payment and fulfilment code makes. Queuing works while sending is
 * switched off, so no event is lost; bad data is refused here, not in the cron.
 * `sequence` distinguishes a deliberate second mail of the same kind.
 */
export async function enqueueSaleMail(db, { event, orderId, to, locale, data, sequence = 1, now = Math.floor(Date.now() / 1000) }) {
  if (!BUYER_EVENTS.includes(event)) throw new MailInputError("event");
  if (typeof orderId !== "string" || !/^[A-Za-z0-9._:-]{1,80}$/.test(orderId)) throw new MailInputError("orderId");
  const lang = mailLocale(locale);
  const address = email(to, "to");
  renderMail(event, { locale: lang, data, ...PROBE });
  const dedupeKey = `${event}/${orderId}/${checkSequence(sequence)}`;
  return insert(db, { dedupeKey, event, to: address, lang, data, now });
}

/** Mail to the seller: the recipient comes from configuration, never from the caller. */
export async function enqueueOwnerMail(db, env, { event, refId, data, replyTo, sequence = 1, now = Math.floor(Date.now() / 1000) }) {
  if (!OWNER_EVENTS.includes(event)) throw new MailInputError("event");
  if (typeof refId !== "string" || !/^[A-Za-z0-9._:-]{1,80}$/.test(refId)) throw new MailInputError("refId");
  const owner = email(String(env?.SALE_MAIL_OWNER || "").trim(), "SALE_MAIL_OWNER");
  renderMail(event, { data });
  const reply = replyTo === undefined ? undefined : email(replyTo, "replyTo");
  return insert(db, { dedupeKey: `${event}/${refId}/${checkSequence(sequence)}`, event, to: owner, replyTo: reply, lang: "vi", data, now });
}

async function finish(db, id, workerId, sql, ...params) {
  // Only the current lease holder may record the outcome.
  await db.prepare(`UPDATE sale_mail_outbox SET ${sql}, lease_owner = NULL, lease_until = NULL WHERE id = ? AND lease_owner = ?`)
    .bind(...params, id, workerId)
    .run();
}

// Losing this write would send the mail again, so it is tried three times.
async function persist(write) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await write();
    } catch (error) {
      if (attempt >= 3) throw error;
    }
  }
}

export async function dispatchSaleMail(db, env, { sender, now = Math.floor(Date.now() / 1000), limit = 10, workerId = crypto.randomUUID() } = {}) {
  const config = readMailConfig(env);
  if (!config.ready) return { skipped: config.reason, sent: 0, retried: 0, failed: 0 };
  const send = sender || createCloudflareSender(config.binding);
  const result = { sent: 0, retried: 0, failed: 0 };

  const due = await db
    .prepare(
      `SELECT id FROM sale_mail_outbox
       WHERE status = 'queued' AND next_attempt_at <= ? AND (lease_until IS NULL OR lease_until < ?)
       ORDER BY event IN ('contact_ack', 'owner_contact_message'), next_attempt_at, created_at LIMIT ?`
    )
    .bind(now, now, limit)
    .all();

  for (const { id } of due.results || []) {
    const row = await db
      .prepare(
        `UPDATE sale_mail_outbox SET lease_owner = ?, lease_until = ?
         WHERE id = ? AND status = 'queued' AND (lease_until IS NULL OR lease_until < ?)
         RETURNING *`
      )
      .bind(workerId, now + LEASE_SECONDS, id, now)
      .first();
    if (!row) continue;

    const fail = async (error) => {
      // Content is kept: for a contact message this row is the only copy.
      await finish(db, id, workerId, "status = 'failed', last_error = ?", error);
      result.failed += 1;
    };

    if (config.allowlist && !config.allowlist.has(row.to_address.toLowerCase())) {
      await fail("not_in_allowlist");
      continue;
    }
    if (row.first_attempt_at !== null && now - row.first_attempt_at > RETRY_WINDOW) {
      await fail("retry_window_expired");
      continue;
    }

    let message;
    try {
      message = renderMail(row.event, {
        locale: row.locale,
        data: JSON.parse(row.payload_json),
        seller: config.seller,
        sellerAddress: config.sellerAddress,
        sellerTaxId: config.sellerTaxId,
        support: config.support,
      });
    } catch {
      await fail("render_failed");
      continue;
    }

    await db
      .prepare("UPDATE sale_mail_outbox SET attempts = attempts + 1, first_attempt_at = COALESCE(first_attempt_at, ?) WHERE id = ? AND lease_owner = ?")
      .bind(now, id, workerId)
      .run();

    let outcome;
    try {
      outcome = await send({
        from: config.from,
        fromName: "Life Code",
        to: row.to_address,
        replyTo: row.reply_to || config.support,
        ...message,
      });
    } catch {
      outcome = { ok: false, retryable: true, error: "sender_threw" };
    }

    const attempts = row.attempts + 1;
    if (outcome.ok) {
      await persist(() =>
        finish(db, id, workerId, "status = 'sent', provider_id = ?, sent_at = ?, last_error = NULL, payload_json = '{}'", outcome.id, new Date(now * 1000).toISOString())
      );
      result.sent += 1;
    } else if (outcome.retryable && attempts <= RETRY_DELAYS.length) {
      await finish(db, id, workerId, "next_attempt_at = ?, last_error = ?", now + RETRY_DELAYS[attempts - 1], outcome.error);
      result.retried += 1;
    } else {
      await fail(outcome.error);
    }
  }
  return result;
}
