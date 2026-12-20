// HMAC-SHA256 signed report-export download tokens (T1-10 / D10).
// Worker-compatible Web Crypto only; no Node Buffer or external dependency.

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const TOKEN_VERSION = "lce1";
const KEY_DOMAIN_SEPARATION = "life-code/report-export-download/v1";
const MAX_TOKEN_AGE_SECONDS = 15 * 60;

function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function stringToBase64Url(value) {
  return bytesToBase64Url(encoder.encode(value));
}

function base64UrlToBytes(value) {
  if (typeof value !== "string" || value.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(value)) {
    return null;
  }
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  let binary;
  try {
    binary = atob(padded);
  } catch {
    return null;
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function base64UrlToString(value) {
  const bytes = base64UrlToBytes(value);
  if (!bytes) return null;
  try {
    return decoder.decode(bytes);
  } catch {
    return null;
  }
}

function signingSecret(env) {
  const secret = env?.REPORT_EXPORT_SIGNING_SECRET || env?.EXPORT_SIGNING_SECRET || env?.OPS_TOKEN || "";
  return typeof secret === "string" && secret.length >= 8 ? secret : null;
}

async function hmacKey(env) {
  const secret = signingSecret(env);
  if (!secret) return null;
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(`${KEY_DOMAIN_SEPARATION}\n${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

function validIdComponent(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{8,128}$/.test(value);
}

function signatureInput({ reportId, exp, subjectId }) {
  // Exact signed tuple required by the export contract: reportId|exp|subjectId.
  return `${reportId}|${exp}|${subjectId}`;
}

/**
 * Create a compact signed token. `exp` is a UNIX epoch in seconds and is both
 * embedded in the payload and included in the exact signed tuple.
 */
export async function createReportExportToken(env, { reportId, subjectId, exp }) {
  if (!validIdComponent(reportId) || !validIdComponent(subjectId) || !Number.isSafeInteger(exp) || exp <= 0) {
    throw new Error("reportId, subjectId, and positive integer exp are required");
  }
  const key = await hmacKey(env);
  if (!key) return null;
  const payload = { rid: reportId, sid: subjectId, exp };
  const payloadPart = stringToBase64Url(JSON.stringify(payload));
  const input = signatureInput({ reportId, exp, subjectId });
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(input));
  return `${TOKEN_VERSION}.${payloadPart}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

/** Mint the standard short-lived token (hard-capped at 15 minutes). */
export async function mintReportExportToken(env, { reportId, subjectId, nowMs = Date.now(), ttlSeconds = MAX_TOKEN_AGE_SECONDS }) {
  const ttl = Math.min(MAX_TOKEN_AGE_SECONDS, Math.max(1, Number(ttlSeconds) || MAX_TOKEN_AGE_SECONDS));
  const exp = Math.floor(nowMs / 1000) + ttl;
  const token = await createReportExportToken(env, { reportId, subjectId, exp });
  return { token, exp, ttl_seconds: ttl, expires_at: new Date(exp * 1000).toISOString() };
}

/**
 * Verify compact token structure, HMAC signature and expiry.
 * @returns {Promise<{ok:boolean, reason?:string, payload?:{rid:string,sid:string,exp:number}}>}
 */
export async function verifyReportExportToken(env, token, { nowMs = Date.now() } = {}) {
  if (typeof token !== "string" || token.length > 2048) return { ok: false, reason: "malformed" };
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) return { ok: false, reason: "malformed" };
  const payloadText = base64UrlToString(parts[1]);
  if (!payloadText) return { ok: false, reason: "malformed" };
  let payload;
  try {
    payload = JSON.parse(payloadText);
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return { ok: false, reason: "malformed" };
  if (Object.keys(payload).sort().join(",") !== "exp,rid,sid") return { ok: false, reason: "malformed" };
  const { rid, sid, exp } = payload;
  if (!validIdComponent(rid) || !validIdComponent(sid) || !Number.isSafeInteger(exp) || exp <= 0) {
    return { ok: false, reason: "malformed" };
  }

  const key = await hmacKey(env);
  if (!key) return { ok: false, reason: "signing_unavailable" };
  const signatureBytes = base64UrlToBytes(parts[2]);
  if (!signatureBytes || signatureBytes.length !== 32) return { ok: false, reason: "malformed" };
  const input = signatureInput({ reportId: rid, exp, subjectId: sid });
  let valid = false;
  try {
    valid = await crypto.subtle.verify("HMAC", key, signatureBytes, encoder.encode(input));
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: "bad_signature" };
  if (exp * 1000 <= nowMs) return { ok: false, reason: "expired", payload: { rid, sid, exp } };
  return { ok: true, payload: { rid, sid, exp } };
}

export const REPORT_EXPORT_TOKEN_TTL_SECONDS = MAX_TOKEN_AGE_SECONDS;
