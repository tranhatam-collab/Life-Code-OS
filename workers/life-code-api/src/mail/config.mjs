// Mail stays off until every setting is present. No defaults for identity or addresses.
import { email, line } from "./validate.mjs";

const REQUIRED = ["RESEND_API_KEY", "SALE_MAIL_FROM", "SALE_MAIL_SELLER_NAME", "SALE_MAIL_SUPPORT", "SALE_MAIL_OWNER"];

export function readMailConfig(env) {
  if (env?.SALE_MAIL_ENABLED !== "1") return { ready: false, reason: "disabled" };
  const missing = REQUIRED.filter((name) => typeof env[name] !== "string" || !env[name].trim());
  if (missing.length) return { ready: false, reason: "missing", missing };
  try {
    const allow = String(env.SALE_MAIL_ALLOWLIST || "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    return {
      ready: true,
      apiKey: env.RESEND_API_KEY.trim(),
      from: email(env.SALE_MAIL_FROM.trim(), "SALE_MAIL_FROM"),
      seller: line(env.SALE_MAIL_SELLER_NAME, "SALE_MAIL_SELLER_NAME", 160),
      support: email(env.SALE_MAIL_SUPPORT.trim(), "SALE_MAIL_SUPPORT"),
      owner: email(env.SALE_MAIL_OWNER.trim(), "SALE_MAIL_OWNER"),
      // Staging safety: when set, mail to anyone else is never handed to the provider.
      allowlist: allow.length ? new Set(allow) : null,
    };
  } catch (error) {
    return { ready: false, reason: "invalid", field: error.field };
  }
}
