// One call to the Cloudflare Email Sending binding (`send_email` in wrangler.toml).
// Error codes: developers.cloudflare.com/email-service/api/send-emails/workers-api/

// Problems with this one message or recipient: trying again cannot help.
// Every other code (limits, outages, a domain or account that is not set up yet)
// can be fixed by waiting or by an operator, so the mail stays queued.
const PERMANENT = new Set([
  "E_VALIDATION_ERROR",
  "E_FIELD_MISSING",
  "E_TOO_MANY_RECIPIENTS",
  "E_TOO_MANY_ATTACHMENTS",
  "E_CONTENT_TOO_LARGE",
  "E_RECIPIENT_NOT_ALLOWED",
  "E_RECIPIENT_SUPPRESSED",
  "E_DELIVERY_FAILED",
]);

export function createCloudflareSender(binding) {
  return async function send({ from, fromName, to, replyTo, subject, text, html }) {
    try {
      const result = await binding.send({
        from: { email: from, name: fromName },
        to,
        ...(replyTo ? { replyTo } : {}),
        subject,
        text,
        html,
      });
      // The call returned, so Cloudflare took the message. That is not delivery.
      return { ok: true, id: typeof result?.messageId === "string" ? result.messageId : null };
    } catch (error) {
      // Keep only the code: the provider's message text can repeat the recipient.
      const code = typeof error?.code === "string" && /^E_[A-Z_]{1,60}$/.test(error.code) ? error.code : "unknown";
      return { ok: false, retryable: !PERMANENT.has(code) && !code.startsWith("E_HEADER"), error: code };
    }
  };
}
