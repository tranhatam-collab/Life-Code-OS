// One request to the Resend API. The idempotency key lets a retry after a lost
// response return the first result without sending a second mail (kept 24 hours).

export function createResendSender({ apiKey, fetchImpl = fetch, timeoutMs = 10_000 }) {
  return async function send({ from, fromName, to, replyTo, subject, text, html, idempotencyKey }) {
    let response;
    try {
      response = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          from: `${fromName} <${from}>`,
          to: [to],
          ...(replyTo ? { reply_to: replyTo } : {}),
          subject,
          text,
          html,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      return { ok: false, retryable: true, error: "network" };
    }
    let body = null;
    try {
      body = await response.json();
    } catch {
      // A 2xx without a readable body is treated as unknown and retried with the same key.
    }
    if (response.ok && typeof body?.id === "string") return { ok: true, id: body.id };
    const name = typeof body?.name === "string" && /^[a-z_]{1,60}$/.test(body.name) ? body.name : "unknown";
    const retryable =
      response.ok ||
      response.status === 408 ||
      response.status === 429 ||
      response.status >= 500 ||
      (response.status === 409 && name === "concurrent_idempotent_requests");
    // Never keep the provider's message text: it can repeat the recipient.
    return { ok: false, retryable, error: `http_${response.status}_${name}` };
  };
}
