// ==============================================================================
// Life Code API v2 Router — Level 1 vertical slice with BE-02…BE-08 hardenings
// ==============================================================================

import { listAvailableMethods } from "./methods/method-registry.mjs";
import { computeProvenanceHash } from "./orchestrator/level1-orchestrator.mjs";
import { drainAnalysisOutbox, advanceDeletionJob, restoreSubjectIfAllowed, restoreFromBackupSnapshot } from "./jobs.mjs";
import {
  isGrantActive,
  assertSubjectAccess,
  assertRunAccess,
  assertReportAccess,
  mockIdpEnabled,
  requireOpsCredential,
  resolveIdpMode,
  idpCanVerify,
  latestAnalysisConsent,
  ANALYSIS_CONSENT_PURPOSES,
} from "./policy.mjs";
import { handleExtendedV2 } from "./v2-extended.mjs";
import { DELETION_INVENTORY } from "./jobs.mjs";

function problemResponse(request, status, title, detail, corsHeaders, extraHeaders = {}) {
  const headers = {
    "content-type": "application/problem+json; charset=utf-8",
    "cache-control": "no-store",
    pragma: "no-cache",
    expires: "0",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-frame-options": "DENY",
    "permissions-policy":
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()",
    "cross-origin-resource-policy": "same-site",
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-embedder-policy": "require-corp",
    "x-permitted-cross-domain-policies": "none",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    "x-dns-prefetch-control": "off",
    "x-robots-tag": "noindex, nofollow",
    "x-release-status": "HOLD",
    ...corsHeaders(request),
    ...extraHeaders,
  };
  const body = {
    type: `https://lifecode.iai.one/problems/${title.toLowerCase().replace(/\s+/g, "-")}`,
    title,
    status,
    detail: typeof detail === "string" ? detail.slice(0, 500) : title,
    release_status: "HOLD",
  };
  return new Response(JSON.stringify(body, null, 2) + "\n", { status, headers });
}

function jsonV2Response(request, status, data, corsHeaders, extraHeaders = {}) {
  const payload =
    data && typeof data === "object" && !Array.isArray(data)
      ? data.release_status
        ? data
        : { ...data, release_status: "HOLD" }
      : data;
  return new Response(JSON.stringify(payload, null, 2) + "\n", {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      pragma: "no-cache",
      expires: "0",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "x-frame-options": "DENY",
      "permissions-policy":
        "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()",
      "cross-origin-resource-policy": "same-site",
      "cross-origin-opener-policy": "same-origin",
      "cross-origin-embedder-policy": "require-corp",
      "x-permitted-cross-domain-policies": "none",
      "content-security-policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      "x-dns-prefetch-control": "off",
      "x-robots-tag": "noindex, nofollow",
      "x-release-status": "HOLD",
      ...corsHeaders(request),
      ...extraHeaders,
    },
  });
}

function generateId() {
  return crypto.randomUUID();
}

const SESSION_TTL_DAYS = 30;
const OIDC_JWKS_CACHE_TTL_MS = 60 * 60 * 1000;
const OIDC_MAX_JWT_LENGTH = 16384;
const oidcJwksCache = new Map();

function base64EncodeBytes(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64UrlEncodeBytes(bytes) {
  return base64EncodeBytes(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64EncodeUtf8(value) {
  return base64EncodeBytes(new TextEncoder().encode(value));
}

function base64UrlDecodeBytes(value) {
  if (typeof value !== "string" || !value || !/^[A-Za-z0-9_-]+$/.test(value) || value.length % 4 === 1) {
    return null;
  }
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  let binary;
  try {
    binary = atob(base64);
  } catch {
    return null;
  }
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function generateBase64UrlSecret(byteLength = 32) {
  return base64UrlEncodeBytes(crypto.getRandomValues(new Uint8Array(byteLength)));
}

async function sha256Base64Url(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return base64UrlEncodeBytes(new Uint8Array(digest));
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function generateSessionToken() {
  const randomBytes = crypto.getRandomValues(new Uint8Array(32));
  const hex = Array.from(randomBytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `lc_s2_${hex}`;
}

function sessionExpiryIso() {
  const d = new Date();
  d.setDate(d.getDate() + SESSION_TTL_DAYS);
  return d.toISOString();
}

function oauthPercentEncode(value) {
  // RFC 6749 Appendix B form encoding for client_secret_basic credentials.
  let out = "";
  for (const byte of new TextEncoder().encode(value)) {
    if (
      (byte >= 0x30 && byte <= 0x39) ||
      (byte >= 0x41 && byte <= 0x5a) ||
      (byte >= 0x61 && byte <= 0x7a) ||
      byte === 0x2a ||
      byte === 0x2d ||
      byte === 0x2e ||
      byte === 0x5f
    ) {
      out += String.fromCharCode(byte);
    } else if (byte === 0x20) {
      out += "+";
    } else {
      out += `%${byte.toString(16).toUpperCase().padStart(2, "0")}`;
    }
  }
  return out;
}

function requestUserAgentV2(request) {
  const raw = request.headers.get("User-Agent") || "unknown";
  if (raw.length > 256 || /[\u0000-\u001f\u007f]/.test(raw)) return "unknown";
  return raw;
}

function decodeJwtJsonSegment(segment) {
  const bytes = base64UrlDecodeBytes(segment);
  if (!bytes || bytes.length > 8192) return null;
  try {
    const parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function jwkMatchesAlgorithm(jwk, alg, kid) {
  if (!jwk || typeof jwk !== "object" || Array.isArray(jwk)) return false;
  if (jwk.kid != null && typeof jwk.kid !== "string") return false;
  // kid is a key-selection hint, not a trust boundary. Some valid providers omit it
  // on the JWK even when the JWT carries one; only mismatching explicit kids are rejected.
  if (kid && typeof jwk.kid === "string" && jwk.kid !== kid) return false;
  if (jwk.use != null && jwk.use !== "sig") return false;
  if (Array.isArray(jwk.key_ops) && !jwk.key_ops.includes("verify")) return false;
  if (jwk.alg != null && jwk.alg !== alg) return false;
  if (alg === "RS256") {
    return jwk.kty === "RSA" && typeof jwk.n === "string" && typeof jwk.e === "string";
  }
  if (alg === "ES256") {
    return (
      jwk.kty === "EC" &&
      jwk.crv === "P-256" &&
      typeof jwk.x === "string" &&
      typeof jwk.y === "string"
    );
  }
  return false;
}

async function verifyJwtSignature(idToken, keys) {
  if (typeof idToken !== "string" || idToken.length > OIDC_MAX_JWT_LENGTH) {
    return { ok: false, reason: "malformed" };
  }
  const parts = idToken.split(".");
  if (parts.length !== 3 || parts.some((part) => !part || part.length > 12288)) {
    return { ok: false, reason: "malformed" };
  }
  const header = decodeJwtJsonSegment(parts[0]);
  const claims = decodeJwtJsonSegment(parts[1]);
  const signature = base64UrlDecodeBytes(parts[2]);
  if (!header || !claims || !signature) return { ok: false, reason: "malformed" };
  if (header.crit !== undefined) return { ok: false, reason: "unsupported_header" };
  const alg = header.alg;
  if (alg !== "RS256" && alg !== "ES256") return { ok: false, reason: "unsupported_alg" };
  if (alg === "ES256" && signature.length !== 64) return { ok: false, reason: "bad_signature" };
  const kid = header.kid;
  if (kid !== undefined && (typeof kid !== "string" || !kid || kid.length > 256 || /[\u0000-\u001f\u007f]/.test(kid))) {
    return { ok: false, reason: "malformed" };
  }
  const candidates = (Array.isArray(keys) ? keys : []).filter((jwk) => jwkMatchesAlgorithm(jwk, alg, kid || null));
  if (!candidates.length) return { ok: false, reason: "no_key" };
  const signedBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  for (const jwk of candidates.slice(0, 10)) {
    try {
      const importParams =
        alg === "RS256"
          ? { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }
          : { name: "ECDSA", namedCurve: "P-256" };
      const verifyParams =
        alg === "RS256" ? { name: "RSASSA-PKCS1-v1_5" } : { name: "ECDSA", hash: "SHA-256" };
      const key = await crypto.subtle.importKey("jwk", jwk, importParams, false, ["verify"]);
      const verified = await crypto.subtle.verify(verifyParams, key, signature, signedBytes);
      if (verified) return { ok: true, header, claims };
    } catch {
      // Try the next admissible JWKS key; all key/signature failures fail closed below.
    }
  }
  return { ok: false, reason: "bad_signature" };
}

async function fetchOidcJwks(env, { refresh = false } = {}) {
  const cacheKey = `${env.OIDC_JWKS_URL}|${env.OIDC_ISSUER}|${env.OIDC_CLIENT_ID}`;
  const now = Date.now();
  const cached = oidcJwksCache.get(cacheKey);
  if (!refresh && cached && cached.expires_at > now) return cached.keys;

  const fetchOpts = {
    method: "GET",
    headers: { accept: "application/json, application/jwk-set+json" },
  };
  if (typeof AbortSignal?.timeout === "function") fetchOpts.signal = AbortSignal.timeout(8000);
  const response = await fetch(env.OIDC_JWKS_URL, fetchOpts);
  if (!response.ok) throw new Error("jwks_fetch_failed");
  const contentType = response.headers.get("content-type") || "";
  if (!/json/i.test(contentType)) throw new Error("jwks_content_type_invalid");
  const body = await response.json();
  if (!body || typeof body !== "object" || Array.isArray(body) || !Array.isArray(body.keys)) {
    throw new Error("jwks_malformed");
  }
  const keys = body.keys.filter((key) => key && typeof key === "object" && !Array.isArray(key)).slice(0, 100);
  if (!keys.length) throw new Error("jwks_empty");
  if (oidcJwksCache.size >= 32) {
    const oldest = oidcJwksCache.keys().next().value;
    if (oldest !== undefined) oidcJwksCache.delete(oldest);
  }
  oidcJwksCache.set(cacheKey, { keys, expires_at: now + OIDC_JWKS_CACHE_TTL_MS });
  return keys;
}

async function exchangeOidcAuthorizationCode(env, { code, codeVerifier, redirectUri }) {
  const body = new URLSearchParams();
  body.set("grant_type", "authorization_code");
  body.set("code", code);
  body.set("redirect_uri", redirectUri);
  body.set("client_id", env.OIDC_CLIENT_ID);
  body.set("code_verifier", codeVerifier);

  const headers = {
    accept: "application/json",
    "content-type": "application/x-www-form-urlencoded",
  };
  if (env.OIDC_CLIENT_SECRET) {
    const credentials = `${oauthPercentEncode(env.OIDC_CLIENT_ID)}:${oauthPercentEncode(env.OIDC_CLIENT_SECRET)}`;
    headers.authorization = `Basic ${base64EncodeUtf8(credentials)}`;
  }

  let response;
  try {
    const tokenFetchOpts = { method: "POST", headers, body };
    if (typeof AbortSignal?.timeout === "function") tokenFetchOpts.signal = AbortSignal.timeout(8000);
    response = await fetch(env.OIDC_TOKEN_URL, tokenFetchOpts);
  } catch {
    return null;
  }
  if (!response.ok) return null;
  const contentType = response.headers.get("content-type") || "";
  if (!/json/i.test(contentType)) return null;
  let payload;
  try {
    payload = await response.json();
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  if (typeof payload.id_token !== "string" || payload.id_token.length < 32 || payload.id_token.length > OIDC_MAX_JWT_LENGTH) {
    return null;
  }
  return payload.id_token;
}

function validOidcSubject(value) {
  return typeof value === "string" && value.length >= 1 && value.length <= 255 && !/[\u0000-\u001f\u007f]/.test(value);
}

async function verifyOidcIdToken(env, idToken, expectedNonce) {
  try {
    let keys = await fetchOidcJwks(env);
    let verified = await verifyJwtSignature(idToken, keys);
    if (!verified.ok && verified.reason === "no_key") {
      keys = await fetchOidcJwks(env, { refresh: true });
      verified = await verifyJwtSignature(idToken, keys);
    }
    if (!verified.ok) return { ok: false };

    const claims = verified.claims;
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (claims.iss !== env.OIDC_ISSUER) return { ok: false };
    // QA-BE-04: Support both scalar string `aud` and OIDC Core §3.1.3.7 string-array `aud` (+ `azp` check)
    const audOk =
      claims.aud === env.OIDC_CLIENT_ID ||
      (Array.isArray(claims.aud) &&
        claims.aud.includes(env.OIDC_CLIENT_ID) &&
        (claims.aud.length === 1 || claims.azp === env.OIDC_CLIENT_ID));
    if (!audOk) return { ok: false };
    if (!Number.isFinite(claims.exp) || !Number.isFinite(claims.iat)) return { ok: false };
    if (claims.exp < 0 || claims.iat < 0) return { ok: false };
    if (claims.exp + 60 < nowSeconds) return { ok: false };
    if (claims.iat - 60 > nowSeconds) return { ok: false };
    if (claims.nbf !== undefined) {
      if (!Number.isFinite(claims.nbf) || claims.nbf < 0 || claims.nbf - 60 > nowSeconds) return { ok: false };
    }
    if (claims.iat > claims.exp) return { ok: false };
    if (typeof claims.nonce !== "string" || claims.nonce !== expectedNonce) return { ok: false };
    if (!validOidcSubject(claims.sub)) return { ok: false };
    return { ok: true, claims };
  } catch {
    return { ok: false };
  }
}

function oidcDisplayName(claims) {
  for (const value of [claims.name, claims.preferred_username]) {
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (trimmed && trimmed.length <= 200 && !/[\u0000-\u001f\u007f]/.test(trimmed)) return trimmed;
  }
  return "Universe User";
}

async function issueOidcSession(db, request, claims, requestIp) {
  const accountId = claims.sub;
  const issuer = claims.iss;
  const now = new Date().toISOString();
  const identity = await db
    .prepare("SELECT * FROM iai_federated_identities WHERE iai_account_id = ? LIMIT 1")
    .bind(accountId)
    .first();
  if (identity && (identity.issuer !== issuer || identity.revoked_at)) return { ok: false };

  let userId = identity?.local_user_id || null;
  const setupStatements = [];
  if (identity) {
    const profile = await db.prepare("SELECT id FROM user_profiles WHERE id = ? LIMIT 1").bind(userId).first();
    if (!profile) return { ok: false };
  } else {
    userId = generateId();
    setupStatements.push(
      db
        .prepare(
          `INSERT INTO user_profiles (id, full_name, locale, notification_prefs_json, profile_metadata_json, created_at, updated_at)
           VALUES (?, ?, 'vi-VN', '{}', '{}', ?, ?)`
        )
        .bind(userId, oidcDisplayName(claims), now, now),
      db
        .prepare(
          `INSERT INTO iai_federated_identities (id, iai_account_id, local_user_id, issuer, linked_at, revoked_at)
           VALUES (?, ?, ?, ?, ?, NULL)`
        )
        .bind(generateId(), accountId, userId, issuer, now)
    );
  }

  const sessionId = generateId();
  const rawSessionToken = generateSessionToken();
  const tokenHash = await sha256Hex(rawSessionToken);
  const expiresAt = sessionExpiryIso();
  const userAgent = requestUserAgentV2(request);
  const deviceLabel = userAgent === "unknown" ? "OIDC browser" : userAgent.slice(0, 120);
  const buildSessionStatement = (sessionUserId) =>
    db
      .prepare(
        `INSERT INTO user_sessions (id, user_id, session_token, device_label, ip_address, user_agent, created_at, expires_at, last_seen_at, revoked_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`
      )
      .bind(
        sessionId,
        sessionUserId,
        tokenHash,
        deviceLabel,
        typeof requestIp === "function" ? requestIp(request) : "unknown",
        userAgent,
        now,
        expiresAt,
        now
      );

  if (setupStatements.length) {
    try {
      await db.batch([...setupStatements, buildSessionStatement(userId)]);
    } catch (error) {
      // Concurrent first logins for the same federated account can race the UNIQUE mapping.
      // Re-read the winner and issue only against that already-committed identity.
      const raced = await db
        .prepare("SELECT * FROM iai_federated_identities WHERE iai_account_id = ? LIMIT 1")
        .bind(accountId)
        .first();
      if (!raced || raced.issuer !== issuer || raced.revoked_at) throw error;
      userId = raced.local_user_id;
      await buildSessionStatement(userId).run();
    }
  } else {
    await buildSessionStatement(userId).run();
  }

  return {
    ok: true,
    user_id: userId,
    session_id: sessionId,
    session_token: rawSessionToken,
    expires_at: expiresAt,
  };
}

async function rejectIfRateLimited(db, rateLimitHit, bucket, limit, windowSeconds, request, corsHeaders) {
  if (typeof rateLimitHit !== "function") return null;
  const hit = await rateLimitHit(db, bucket, limit, windowSeconds);
  if (!hit) return null;
  const retry = Math.max(1, Number(hit.retry_after_seconds) || 1);
  const prefix = typeof bucket === "string" ? bucket.split(":")[0].slice(0, 64) : "rate";
  return problemResponse(
    request,
    429,
    "Too Many Requests",
    `${prefix} rate limit exceeded`,
    corsHeaders,
    { "Retry-After": String(retry) }
  );
}

const BIRTH_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidBirthDate(value) {
  if (typeof value !== "string" || !BIRTH_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isValidConsentPurpose(purpose) {
  if (typeof purpose !== "string") return false;
  const trimmed = purpose.trim();
  if (trimmed.length < 1 || trimmed.length > 64) return false;
  return /^[a-zA-Z0-9_.:-]+$/.test(trimmed);
}

function isValidFutureExpiry(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  const t = Date.parse(value);
  if (Number.isNaN(t)) return false;
  return t > Date.now();
}

/** Shallow metadata: plain object, <=32 keys, scalar values only. */
function sanitizeShallowObject(raw, { label = "metadata", maxKeys = 32, maxString = 2048 } = {}) {
  if (raw == null) return { ok: true, value: {} };
  if (typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, detail: `${label} must be a plain object` };
  }
  const keys = Object.keys(raw);
  if (keys.length > maxKeys) {
    return { ok: false, detail: `${label} exceeds ${maxKeys} keys` };
  }
  const out = {};
  for (const k of keys) {
    if (typeof k !== "string" || k.length > 64 || !/^[a-zA-Z0-9_.:-]+$/.test(k)) {
      return { ok: false, detail: `${label} key invalid` };
    }
    const v = raw[k];
    if (v == null || typeof v === "number" || typeof v === "boolean") {
      out[k] = v;
      continue;
    }
    if (typeof v === "string") {
      if (v.length > maxString) return { ok: false, detail: `${label}.${k} exceeds ${maxString} characters` };
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)) {
        return { ok: false, detail: `${label}.${k} contains control characters` };
      }
      out[k] = v;
      continue;
    }
    if (Array.isArray(v)) {
      if (v.length > 8) return { ok: false, detail: `${label}.${k} exceeds 8 items` };
      const arr = [];
      for (const item of v) {
        if (typeof item !== "string") return { ok: false, detail: `${label}.${k} array items must be strings` };
        if (item.length > 512) return { ok: false, detail: `${label}.${k} array item exceeds 512 characters` };
        if (/[\u0000-\u001f\u007f]/.test(item)) {
          return { ok: false, detail: `${label}.${k} array item contains control characters` };
        }
        arr.push(item);
      }
      out[k] = arr;
      continue;
    }
    return { ok: false, detail: `${label} values must be scalar or arrays of strings` };
  }
  return { ok: true, value: out };
}

/** Read-path projection: drop nested/invalid metadata instead of failing the response. */
function projectShallowObject(raw, { maxKeys = 32, maxString = 2048 } = {}) {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw).slice(0, maxKeys)) {
    if (typeof k !== "string" || k.length > 64 || !/^[a-zA-Z0-9_.:-]+$/.test(k)) continue;
    if (v == null || typeof v === "boolean") {
      out[k] = v;
      continue;
    }
    if (typeof v === "number" && Number.isFinite(v)) {
      out[k] = v;
      continue;
    }
    if (typeof v === "string") {
      if (v.length > maxString || /[\u0000-\u001f\u007f]/.test(v)) continue;
      out[k] = v;
      continue;
    }
    if (Array.isArray(v)) {
      const arr = v
        .filter((item) => typeof item === "string" && item.length <= 512 && !/[\u0000-\u001f\u007f]/.test(item))
        .slice(0, 8);
      if (arr.length) out[k] = arr;
    }
  }
  return out;
}

const RESULT_SECRET_KEYS = new Set(["consent_id", "session_token", "token_hash", "raw_token", "password"]);

function projectBoundedJson(raw, { depth = 4, maxKeys = 64, maxString = 8192, maxItems = 64 } = {}) {
  if (raw == null || typeof raw === "boolean") return raw;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw === "string") {
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(raw)) return null;
    return raw.length > maxString ? raw.slice(0, maxString) : raw;
  }
  if (depth <= 0) return null;
  if (Array.isArray(raw)) {
    return raw
      .slice(0, maxItems)
      .map((item) => projectBoundedJson(item, { depth: depth - 1, maxKeys, maxString, maxItems }))
      .filter((x) => x !== undefined);
  }
  if (typeof raw === "object") {
    const out = {};
    let n = 0;
    for (const [k, v] of Object.entries(raw)) {
      if (n >= maxKeys) break;
      if (typeof k !== "string" || k.length > 64 || !/^[a-zA-Z0-9_.:-]+$/.test(k)) continue;
      if (RESULT_SECRET_KEYS.has(k)) continue;
      out[k] = projectBoundedJson(v, { depth: depth - 1, maxKeys, maxString, maxItems });
      n += 1;
    }
    return out;
  }
  return null;
}

function projectL1ResultsEnvelope(parsed) {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const projected = projectBoundedJson(parsed, { depth: 5, maxKeys: 64, maxString: 262144, maxItems: 200 });
  if (!projected || typeof projected !== "object") return null;
  return {
    level: projected.level ?? null,
    status: typeof projected.status === "string" ? projected.status : null,
    executed_at: typeof projected.executed_at === "string" ? projected.executed_at : null,
    provenance_hash: typeof projected.provenance_hash === "string" ? projected.provenance_hash.slice(0, 128) : null,
    executed_methods: Array.isArray(projected.executed_methods) ? projected.executed_methods.slice(0, 32) : [],
    claim_graph: Array.isArray(projected.claim_graph) ? projected.claim_graph.slice(0, 200) : [],
    results: projected.results ?? null,
    report_markdown: typeof projected.report_markdown === "string" ? projected.report_markdown.slice(0, 262144) : null,
  };
}

function rejectUnknownKeys(body, allowed) {
  if (body == null || typeof body !== "object" || Array.isArray(body)) {
    return "body must be a plain object";
  }
  for (const k of Object.keys(body)) {
    if (!allowed.has(k)) return `unexpected field: ${k}`;
  }
  return null;
}

const GRANT_RESOURCES = new Set(["subject", "analysis", "report", "observation", "action"]);
const GRANT_ACTIONS = new Set(["read", "run", "write", "checkin"]);

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizePersonName(value, { field = "full_name", max = 200 } = {}) {
  if (typeof value !== "string") return { ok: false, detail: `${field} must be a string` };
  const trimmed = value.trim();
  if (!trimmed) return { ok: false, detail: `${field} is required` };
  if (trimmed.length > max) return { ok: false, detail: `${field} exceeds ${max} characters` };
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
    return { ok: false, detail: `${field} contains control characters` };
  }
  return { ok: true, value: trimmed };
}

function isStrictPathId(value, { min = 8, max = 64 } = {}) {
  return typeof value === "string" && value.length >= min && value.length <= max && /^[a-zA-Z0-9_-]+$/.test(value);
}

const GENDER_ALLOW = new Set(["male", "female", "other", "unspecified", "M", "F", "X"]);

function normalizeTimezone(value) {
  if (value == null || value === "") return { ok: true, value: "UTC" };
  if (typeof value !== "string" || value.length > 64) return { ok: false, detail: "timezone invalid" };
  if (!/^[A-Za-z0-9_+\-\/]+$/.test(value)) return { ok: false, detail: "timezone invalid" };
  return { ok: true, value };
}

function normalizeGender(value) {
  if (value == null || value === "") return { ok: true, value: null };
  if (typeof value !== "string" || !GENDER_ALLOW.has(value)) {
    return { ok: false, detail: "gender must be one of male|female|other|unspecified|M|F|X" };
  }
  return { ok: true, value };
}

function strongEtag(kind, id, rev) {
  return `"${kind}-${id}-${rev}"`;
}

function parseIfMatch(header) {
  if (!header) return null;
  if (typeof header !== "string") return null;
  const raw = header.trim();
  if (!raw || raw.length > 256 || /[\u0000-\u001f\u007f]/.test(raw)) return null;
  if (raw === "*") return "*";
  const m = raw.match(/^W\/"(.+)"$/i) || raw.match(/^"(.+)"$/);
  const value = m ? m[1] : raw.replace(/^W\//i, "").replaceAll('"', "");
  if (!value || value.length > 200 || /[\u0000-\u001f\u007f]/.test(value)) return null;
  return value;
}

function computeTextDiff(oldText, newText) {
  const boundLine = (line) => String(line ?? "").slice(0, 500);
  const oldLines = String(oldText || "")
    .slice(0, 262144)
    .split("\n")
    .slice(0, 4000)
    .map(boundLine);
  const newLines = String(newText || "")
    .slice(0, 262144)
    .split("\n")
    .slice(0, 4000)
    .map(boundLine);
  const diffLines = ["--- Previous Version", "+++ Current Version"];
  let i = 0;
  let j = 0;
  const maxOut = 2000;
  while ((i < oldLines.length || j < newLines.length) && diffLines.length < maxOut) {
    if (i < oldLines.length && j < newLines.length && oldLines[i] === newLines[j]) {
      diffLines.push(`  ${oldLines[i]}`);
      i++;
      j++;
    } else if (j < newLines.length && (i >= oldLines.length || !oldLines.includes(newLines[j]))) {
      diffLines.push(`+ ${newLines[j]}`);
      j++;
    } else if (i < oldLines.length) {
      diffLines.push(`- ${oldLines[i]}`);
      i++;
    }
  }
  if (i < oldLines.length || j < newLines.length) {
    diffLines.push("@@ truncated @@");
  }
  return diffLines.join("\n").slice(0, 262144);
}

async function resolveTenantForPrincipal(db, userId) {
  let row = await db.prepare("SELECT tenant_id FROM principal_tenants WHERE user_id = ?").bind(userId).first();
  if (row?.tenant_id) return row.tenant_id;
  const now = new Date().toISOString();
  const tenantId = `tenant-${userId.slice(0, 8)}`;
  await db
    .prepare(`INSERT INTO principal_tenants (user_id, tenant_id, created_at) VALUES (?, ?, ?)`)
    .bind(userId, tenantId, now)
    .run();
  return tenantId;
}

export async function handleV2Request(request, env, authResult, helpers) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/v2/, "");
  const db = env?.LIFE_CODE_DB;
  const { corsHeaders, readJsonBody, rateLimitHit, requestIp } = helpers;

  if (!db) {
    return problemResponse(request, 503, "Database Unavailable", "Database is not configured", corsHeaders);
  }

  // Early reject when Content-Length declares an oversize body (readJsonBody is the hard ceiling).
  if (["POST", "PUT", "PATCH"].includes(request.method)) {
    const declared = Number(request.headers.get("Content-Length") || "0");
    if (Number.isFinite(declared) && declared > 262144) {
      return problemResponse(request, 413, "Payload Too Large", "JSON body exceeds 256KiB", corsHeaders);
    }
    // Reject clearly non-JSON media types. Allow missing CT and text/plain (Fetch default for string bodies).
    const ct = (request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
    const forbiddenCt = new Set([
      "text/html",
      "application/xml",
      "text/xml",
      "multipart/form-data",
      "application/x-www-form-urlencoded",
    ]);
    if (ct && forbiddenCt.has(ct)) {
      return problemResponse(
        request,
        415,
        "Unsupported Media Type",
        "Content-Type must be application/json",
        corsHeaders
      );
    }
  }

  // Ops-only routes — user session bearer MUST NOT authorize these (BE-03 P0)
  if (request.method === "POST" && path === "/internal/drain-analysis") {
    if (!requireOpsCredential(request, env)) {
      return problemResponse(request, 403, "Forbidden", "ops credential required; user sessions cannot drain jobs", corsHeaders);
    }
    const drainLimit = await rejectIfRateLimited(
      db,
      rateLimitHit,
      `v2_ops_drain:${request.headers.get("X-Ops-Token") ? "ops" : "anon"}`,
      30,
      60,
      request,
      corsHeaders
    );
    if (drainLimit) return drainLimit;
    const drainBody = await readJsonBody(request);
    const unknownDrain = rejectUnknownKeys(drainBody, new Set());
    if (unknownDrain) {
      return problemResponse(request, 400, "Bad Request", unknownDrain, corsHeaders);
    }
    const rawWorkerId = request.headers.get("X-Worker-Id");
    let workerId;
    if (rawWorkerId != null && rawWorkerId !== "") {
      if (typeof rawWorkerId !== "string" || !/^[a-zA-Z0-9._:-]{1,64}$/.test(rawWorkerId)) {
        return problemResponse(request, 400, "Bad Request", "X-Worker-Id format invalid", corsHeaders);
      }
      workerId = rawWorkerId;
    }
    const processed = await drainAnalysisOutbox(db, { workerId });
    return jsonV2Response(
      request,
      200,
      {
        processed: processed.length,
        runs: processed.slice(0, 100).map((r) => {
          const status =
            typeof r.status === "string"
              ? r.status.slice(0, 32)
              : r.failed
                ? "failed"
                : r.cancelled
                  ? "cancelled"
                  : r.skipped
                    ? "skipped"
                    : "unknown";
          return {
            id: r.id || r.run_id || null,
            status,
            reason: typeof r.reason === "string" ? r.reason.slice(0, 200) : null,
          };
        }),
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  if (request.method === "POST" && path === "/internal/advance-deletion") {
    if (!requireOpsCredential(request, env)) {
      return problemResponse(request, 403, "Forbidden", "ops credential required; user sessions cannot advance deletion", corsHeaders);
    }
    const advLimit = await rejectIfRateLimited(
      db,
      rateLimitHit,
      `v2_ops_advance_deletion:${request.headers.get("X-Ops-Token") ? "ops" : "anon"}`,
      30,
      60,
      request,
      corsHeaders
    );
    if (advLimit) return advLimit;
    const body = await readJsonBody(request);
    const unknownAdvance = rejectUnknownKeys(body, new Set(["job_id"]));
    if (unknownAdvance) {
      return problemResponse(request, 400, "Bad Request", unknownAdvance, corsHeaders);
    }
    if (!body.job_id || typeof body.job_id !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(body.job_id)) {
      return problemResponse(request, 400, "Bad Request", "job_id must be an id string", corsHeaders);
    }
    const job = await advanceDeletionJob(db, body.job_id);
    if (!job) {
      return problemResponse(request, 404, "Job Not Found", "deletion job not found", corsHeaders);
    }
    const storeResults = Array.isArray(job.store_results)
      ? job.store_results.map((s) => ({
          store_name:
            typeof (s.storeName || s.store_name) === "string"
              ? String(s.storeName || s.store_name).slice(0, 64)
              : null,
          ok: typeof s.ok === "boolean" ? s.ok : s.ok == null ? null : Boolean(s.ok),
          residual: typeof s.residual === "number" && Number.isFinite(s.residual) ? s.residual : null,
          status: typeof s.status === "string" ? s.status.slice(0, 64) : null,
          verified_at: typeof s.verified_at === "string" ? s.verified_at : null,
        }))
      : null;
    return jsonV2Response(
      request,
      200,
      {
        id: job.id,
        subject_id: job.subject_id,
        status: typeof job.status === "string" ? job.status.slice(0, 32) : null,
        created_at: job.created_at || null,
        completed_at: job.completed_at || null,
        store_results: storeResults,
        release_status: "HOLD",
        provider_staging: "NOT_CHECKED",
      },
      corsHeaders
    );
  }

  // 15. GET|HEAD /health
  if (
    (request.method === "GET" || request.method === "HEAD") &&
    (path === "/health" || url.pathname === "/health")
  ) {
    const healthRes = jsonV2Response(
      request,
      200,
      {
        ok: true,
        service: "life-code-api-v2",
        version: "2026-11-27.be-loop",
        release_status: "HOLD",
        provider_staging: "NOT_CHECKED",
      },
      corsHeaders
    );
    if (request.method === "HEAD") {
      return new Response(null, { status: healthRes.status, headers: healthRes.headers });
    }
    return healthRes;
  }

  // 19. GET|HEAD /methods
  if ((request.method === "GET" || request.method === "HEAD") && path === "/methods") {
    const methods = listAvailableMethods().map((m) =>
      projectBoundedJson(m, { depth: 3, maxKeys: 16, maxString: 2048, maxItems: 32 })
    );
    const methodsRes = jsonV2Response(
      request,
      200,
      { methods, release_status: "HOLD", provider_staging: "NOT_CHECKED" },
      corsHeaders
    );
    if (request.method === "HEAD") {
      return new Response(null, { status: methodsRes.status, headers: methodsRes.headers });
    }
    return methodsRes;
  }

  // Public BE-10 catalog surfaces + payment webhooks (no user session)
  if (
    (request.method === "GET" && (path === "/catalog" || path === "/lifetime/domains" || /^\/methods\/[^/]+$/.test(path))) ||
    path.startsWith("/webhooks/")
  ) {
    const early = await handleExtendedV2(request, env, authResult, helpers);
    if (early) return early;
  }

  // 16. GET /auth/login — only create state when an adapter can verify (BE-02 P0)
  if (request.method === "GET" && path === "/auth/login") {
    const idpMode = resolveIdpMode(env);
    if (idpMode === "invalid") {
      return problemResponse(request, 503, "IdP Config Invalid", "IDP_MODE not in allowlist", corsHeaders);
    }
    if (!idpCanVerify(env)) {
      return jsonV2Response(
        request,
        503,
        {
          ok: false,
          error: "idp_unavailable",
          idp_mode: idpMode,
          mock_enabled: mockIdpEnabled(env) === true,
          detail: "Login state is not issued until a verifying IdP adapter is configured",
          release_status: "HOLD",
          provider_staging: "NOT_CHECKED",
        },
        corsHeaders
      );
    }

    if (typeof rateLimitHit === "function") {
      const ip = typeof requestIp === "function" ? requestIp(request) : "unknown";
      const hit = await rateLimitHit(db, `v2_auth_login:${ip}`, 20, 60);
      if (hit) {
        return problemResponse(request, 429, "Too Many Requests", "auth login rate limit exceeded", corsHeaders, { "Retry-After": String(Math.max(1, Number(hit.retry_after_seconds) || 1)) });
      }
    }

    const redirectUri = url.searchParams.get("redirect_uri");
    if (redirectUri) {
      let okRedirect = false;
      try {
        if (/[\u0000-\u001f\u007f]/.test(redirectUri) || redirectUri.includes("\\")) {
          okRedirect = false;
        } else if (redirectUri.startsWith("/") && !redirectUri.startsWith("//")) {
          okRedirect = redirectUri.length <= 512 && !redirectUri.includes("://");
        } else {
          const ru = new URL(redirectUri);
          const httpsBrand =
            ru.protocol === "https:" &&
            (ru.hostname === "lifecode.iai.one" || ru.hostname.endsWith(".lifecode.iai.one"));
          const httpLocal =
            ru.protocol === "http:" && (ru.hostname === "localhost" || ru.hostname === "127.0.0.1");
          okRedirect =
            redirectUri.length <= 512 &&
            (httpsBrand || httpLocal) &&
            !ru.username &&
            !ru.password;
        }
      } catch {
        okRedirect = false;
      }
      if (!okRedirect) {
        return problemResponse(
          request,
          400,
          "Bad Request",
          "redirect_uri must be a relative path, https under lifecode.iai.one, or http localhost",
          corsHeaders
        );
      }
    }

    // Best-effort cleanup of expired login states (local SQLite / D1)
    try {
      const expiredAt = new Date().toISOString();
      await db
        .prepare(
          `DELETE FROM auth_login_states WHERE rowid IN (
             SELECT rowid FROM auth_login_states WHERE expires_at < ? AND consumed_at IS NULL LIMIT 500
           )`
        )
        .bind(expiredAt)
        .run();
    } catch {
      /* ignore cleanup failures */
    }

    const state = generateId();
    const nonce = generateId();
    const now = new Date();
    const expires = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
    let authorizationUrl = `https://lifecode.iai.one/auth/authorize?state=${state}&nonce=${nonce}`;
    let codeVerifier = null;
    let codeChallenge = null;
    let oidcRedirectUri = null;

    if (idpMode === "oidc") {
      try {
        codeVerifier = generateBase64UrlSecret(32);
        codeChallenge = await sha256Base64Url(codeVerifier);
        oidcRedirectUri = `${url.origin}/api/v2/auth/callback`;
        const oidcAuthorizationUrl = new URL(env.OIDC_AUTH_URL);
        oidcAuthorizationUrl.searchParams.set("response_type", "code");
        oidcAuthorizationUrl.searchParams.set("client_id", env.OIDC_CLIENT_ID);
        oidcAuthorizationUrl.searchParams.set("redirect_uri", oidcRedirectUri);
        oidcAuthorizationUrl.searchParams.set("scope", "openid");
        oidcAuthorizationUrl.searchParams.set("state", state);
        oidcAuthorizationUrl.searchParams.set("nonce", nonce);
        oidcAuthorizationUrl.searchParams.set("code_challenge", codeChallenge);
        oidcAuthorizationUrl.searchParams.set("code_challenge_method", "S256");
        authorizationUrl = oidcAuthorizationUrl.toString();
      } catch {
        return problemResponse(request, 503, "IdP Config Invalid", "OIDC authorization endpoint is invalid", corsHeaders);
      }
    }

    await db
      .prepare(
        `INSERT INTO auth_login_states (state, nonce, created_at, expires_at, consumed_at, redirect_uri, code_verifier, code_challenge, oidc_redirect_uri)
         VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?)`
      )
      .bind(state, nonce, now.toISOString(), expires, redirectUri || null, codeVerifier, codeChallenge, oidcRedirectUri)
      .run();

    return jsonV2Response(
      request,
      200,
      {
        authorization_url: authorizationUrl,
        state,
        nonce,
        supported_methods: idpMode === "oidc" ? ["oidc"] : ["oidc", "passwordless"],
        idp_mode: idpMode,
        mock_enabled: mockIdpEnabled(env) === true,
        release_status: "HOLD",
        provider_staging: "NOT_CHECKED",
      },
      corsHeaders
    );
  }

  // 17. GET /auth/callback — allowlist only; never verified without adapter (BE-02 P0)
  if (request.method === "GET" && path === "/auth/callback") {
    const cbLimit = await rejectIfRateLimited(
      db,
      rateLimitHit,
      `v2_auth_callback:${typeof requestIp === "function" ? requestIp(request) : "unknown"}`,
      40,
      60,
      request,
      corsHeaders
    );
    if (cbLimit) return cbLimit;

    const state = url.searchParams.get("state");
    const code = url.searchParams.get("code");

    if (!state || !code) {
      return problemResponse(request, 401, "Invalid Callback", "state and code are required", corsHeaders);
    }
    // QA-BE-04: Allow RFC 6749 provider authorization codes (Google `4/0A...`, Entra ID/Auth0 ~500-2048 chars with /, ~, +, =, %)
    if (
      typeof state !== "string" ||
      typeof code !== "string" ||
      !/^[a-zA-Z0-9._:-]{8,256}$/.test(state) ||
      !/^[a-zA-Z0-9._:~+\/=%-]{8,2048}$/.test(code)
    ) {
      return problemResponse(request, 401, "Invalid Callback", "state/code format invalid", corsHeaders);
    }

    const idpMode = resolveIdpMode(env);
    if (idpMode === "invalid" || !idpCanVerify(env)) {
      return problemResponse(
        request,
        503,
        "IdP Not Verifiable",
        "Callback rejected: IDP_MODE allowlist/adapter not ready; verified=false",
        corsHeaders
      );
    }

    const invalidCallback = (detail = "IdP code verification failed") =>
      problemResponse(request, 401, "Invalid Callback", detail, corsHeaders);

    const loginState = await db
      .prepare("SELECT * FROM auth_login_states WHERE state = ? LIMIT 1")
      .bind(state)
      .first();
    if (
      !loginState ||
      loginState.consumed_at ||
      !Number.isFinite(Date.parse(loginState.expires_at)) ||
      Date.parse(loginState.expires_at) < Date.now()
    ) {
      return invalidCallback("state unknown, expired, or already consumed");
    }

    let oidcClaims = null;
    if (idpMode === "mock") {
      const expectedCode = `mock-code-${state}`;
      if (code !== expectedCode) {
        return invalidCallback();
      }
    } else if (idpMode === "oidc") {
      if (!loginState.code_verifier || !loginState.oidc_redirect_uri) {
        return invalidCallback("OIDC login state is incomplete");
      }
      const idToken = await exchangeOidcAuthorizationCode(env, {
        code,
        codeVerifier: loginState.code_verifier,
        redirectUri: loginState.oidc_redirect_uri,
      });
      if (!idToken) {
        return invalidCallback("OIDC token exchange failed");
      }
      const verification = await verifyOidcIdToken(env, idToken, loginState.nonce);
      if (!verification.ok) {
        return invalidCallback("OIDC token verification failed");
      }
      oidcClaims = verification.claims;
    } else {
      return problemResponse(request, 503, "IdP Not Verifiable", "no verifying adapter", corsHeaders);
    }

    const now = new Date().toISOString();
    // One-time consume: conditional update only. `state` is this schema's primary key.
    const consumed = await db
      .prepare(
        `UPDATE auth_login_states
         SET consumed_at = ?, code_verifier = NULL
         WHERE state = ? AND consumed_at IS NULL AND expires_at >= ?`
      )
      .bind(now, state, now)
      .run();
    if (!consumed?.meta?.changes) {
      return invalidCallback("state unknown, expired, or already consumed");
    }

    let issuedSession = null;
    if (idpMode === "oidc") {
      try {
        issuedSession = await issueOidcSession(db, request, oidcClaims, requestIp);
      } catch {
        return problemResponse(request, 503, "Session Issuance Failed", "session could not be persisted", corsHeaders);
      }
      if (!issuedSession?.ok) {
        return invalidCallback("federated identity cannot be linked");
      }
    }

    return jsonV2Response(
      request,
      200,
      {
        ok: true,
        verified: true,
        state,
        idp_mode: idpMode,
        adapter: idpMode === "mock" ? "mock" : "oidc",
        ...(issuedSession
          ? {
              user_id: issuedSession.user_id,
              session_id: issuedSession.session_id,
              session_token: issuedSession.session_token,
              expires_at: issuedSession.expires_at,
            }
          : {}),
        release_status: "HOLD",
        provider_staging: "NOT_CHECKED",
      },
      corsHeaders
    );
  }

  // Check authentication for protected v2 endpoints
  if (!authResult?.authenticated) {
    return problemResponse(request, 401, "Unauthenticated", "A valid session bearer token is required", corsHeaders);
  }
  const callerUserId = authResult.session.user_id;
  const callerTenantId = await resolveTenantForPrincipal(db, callerUserId);

  // 18. POST /auth/logout — optional revoke_all_sessions (parity with v1)
  if (request.method === "POST" && path === "/auth/logout") {
    const logoutLimit = await rejectIfRateLimited(
      db,
      rateLimitHit,
      `v2_auth_logout:${callerUserId}`,
      30,
      60,
      request,
      corsHeaders
    );
    if (logoutLimit) return logoutLimit;
    let body = {};
    try {
      body = await readJsonBody(request);
    } catch (e) {
      if (e?.status === 413) {
        return problemResponse(request, 413, "Payload Too Large", "JSON body exceeds size limit", corsHeaders);
      }
      if (e?.status === 400) {
        return problemResponse(request, 400, "Bad Request", "Request body is not valid JSON", corsHeaders);
      }
      body = {};
    }
    const unknownLogout = rejectUnknownKeys(body, new Set(["revoke_all_sessions"]));
    if (unknownLogout) {
      return problemResponse(request, 400, "Bad Request", unknownLogout, corsHeaders);
    }
    if (body.revoke_all_sessions != null && typeof body.revoke_all_sessions !== "boolean") {
      return problemResponse(request, 400, "Bad Request", "revoke_all_sessions must be a boolean", corsHeaders);
    }
    const now = new Date().toISOString();
    if (body.revoke_all_sessions === true) {
      await db
        .prepare("UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL")
        .bind(now, callerUserId)
        .run();
      return jsonV2Response(
        request,
        200,
        { ok: true, revoked: "all_sessions", release_status: "HOLD" },
        corsHeaders
      );
    }
    await db.prepare("UPDATE user_sessions SET revoked_at = ? WHERE id = ?").bind(now, authResult.session.id).run();
    return jsonV2Response(
      request,
      200,
      { ok: true, revoked: "current_session", release_status: "HOLD" },
      corsHeaders
    );
  }

  if (request.method === "GET" && path === "/auth/sessions") {
    const sessionsLimit = await rejectIfRateLimited(
      db,
      rateLimitHit,
      `v2_auth_sessions:${callerUserId}`,
      30,
      60,
      request,
      corsHeaders
    );
    if (sessionsLimit) return sessionsLimit;
    const rows = await db
      .prepare(
        `SELECT id, created_at, expires_at, last_seen_at, device_label
         FROM user_sessions
         WHERE user_id = ? AND revoked_at IS NULL
         ORDER BY created_at DESC LIMIT 50`
      )
      .bind(callerUserId)
      .all();
    return jsonV2Response(
      request,
      200,
      {
        sessions: (rows.results || []).map((s) => ({
          id: s.id,
          created_at: s.created_at || null,
          expires_at: s.expires_at || null,
          last_seen_at: s.last_seen_at || null,
          device_label: typeof s.device_label === "string" ? s.device_label.slice(0, 120) : null,
          current: s.id === authResult.session.id,
        })),
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  // 1. POST /subjects — tenant from principal only (BE-03)
  if (request.method === "POST" && path === "/subjects") {
    // Drain/validate body for global size + JSON ceiling; create ignores payload fields
    // (including client tenant_id — tenant always comes from the authenticated principal).
    await readJsonBody(request);
    const subjectCreateLimit = await rejectIfRateLimited(
      db,
      rateLimitHit,
      `v2_subjects_create:${callerUserId}`,
      20,
      60,
      request,
      corsHeaders
    );
    if (subjectCreateLimit) return subjectCreateLimit;
    const subjectId = generateId();
    const now = new Date().toISOString();
    const tenantId = callerTenantId;

    await db
      .prepare(
        `INSERT INTO subjects (id, tenant_id, owner_user_id, head_version_id, status, created_at, updated_at)
         VALUES (?, ?, ?, NULL, 'active', ?, ?)`
      )
      .bind(subjectId, tenantId, callerUserId, now, now)
      .run();

    const subject = {
      id: subjectId,
      tenant_id: tenantId,
      owner_user_id: callerUserId,
      head_version_id: null,
      status: "active",
      created_at: now,
      updated_at: now,
    };
    return jsonV2Response(
      request,
      201,
      { ...subject, release_status: "HOLD" },
      corsHeaders,
      { ETag: strongEtag("sub", subjectId, "0") }
    );
  }

  // 2. GET /subjects
  if (request.method === "GET" && path === "/subjects") {
    const rows = await db
      .prepare(
        `SELECT id, tenant_id, owner_user_id, head_version_id, status, created_at, updated_at
         FROM subjects WHERE owner_user_id = ? AND status != 'deleted' ORDER BY created_at DESC LIMIT 100`
      )
      .bind(callerUserId)
      .all();
    return jsonV2Response(
      request,
      200,
      {
        subjects: (rows.results || []).map((s) => ({
          id: s.id,
          tenant_id: s.tenant_id || null,
          owner_user_id: s.owner_user_id || null,
          head_version_id: s.head_version_id || null,
          status: s.status || null,
          created_at: s.created_at || null,
          updated_at: s.updated_at || null,
        })),
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  const subjectMatch = path.match(/^\/subjects\/([a-zA-Z0-9_-]+)(.*)$/);
  if (subjectMatch) {
    const subjectId = subjectMatch[1];
    const subpath = subjectMatch[2];
    if (subjectId.length < 8 || subjectId.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(subjectId)) {
      return problemResponse(request, 400, "Bad Request", "subject_id invalid", corsHeaders);
    }
    // Reject paths like /subjects/bad!/... where charset match stops early before '!'.
    if (subpath && !subpath.startsWith("/")) {
      return problemResponse(request, 400, "Bad Request", "subject_id invalid", corsHeaders);
    }

    const subject = await db.prepare("SELECT * FROM subjects WHERE id = ?").bind(subjectId).first();
    const restorePaths = subpath === "/restore" || subpath === "/restore-from-backup";
    if (!subject) {
      return problemResponse(request, 404, "Subject Not Found", `Subject ${subjectId} not found`, corsHeaders);
    }
    // Tombstoned subjects are hidden except owner restore paths.
    if (subject.status === "deleted" && !restorePaths) {
      return problemResponse(request, 404, "Subject Not Found", `Subject ${subjectId} not found`, corsHeaders);
    }

    const isOwner = subject.owner_user_id === callerUserId;
    if (subject.status === "deleted") {
      if (!isOwner) {
        return problemResponse(request, 403, "Forbidden", "Only owner may restore deleted subject", corsHeaders);
      }
    } else {
      const hasGrant = await isGrantActive(db, {
        userId: callerUserId,
        subjectId,
        resource: "subject",
        action: "read",
      });
      if (!isOwner && !hasGrant) {
        return problemResponse(request, 403, "Forbidden", "Access to subject restricted", corsHeaders);
      }
    }

    if (request.method === "GET" && subpath === "") {
      return jsonV2Response(
        request,
        200,
        {
          id: subject.id,
          tenant_id: subject.tenant_id,
          owner_user_id: subject.owner_user_id,
          head_version_id: subject.head_version_id,
          status: subject.status,
          created_at: subject.created_at,
          updated_at: subject.updated_at,
          release_status: "HOLD",
        },
        corsHeaders,
        {
          ETag: strongEtag("sub", subjectId, subject.head_version_id || "0"),
        }
      );
    }

    if (request.method === "GET" && subpath === "/consents") {
      const rows = await db
        .prepare(
          `SELECT id, subject_id, purpose, granted, granted_at, revoked_at, evidence_ref
           FROM subject_consents WHERE subject_id = ? ORDER BY granted_at DESC LIMIT 100`
        )
        .bind(subjectId)
        .all();
      return jsonV2Response(
        request,
        200,
        {
          consents: (rows.results || []).map((c) => ({
            id: c.id,
            subject_id: c.subject_id,
            purpose: typeof c.purpose === "string" ? c.purpose.slice(0, 64) : null,
            granted: Boolean(c.granted),
            granted_at: c.granted_at || null,
            revoked_at: c.revoked_at || null,
            evidence_ref: typeof c.evidence_ref === "string" ? c.evidence_ref.slice(0, 200) : null,
          })),
          release_status: "HOLD",
        },
        corsHeaders
      );
    }

    if (request.method === "POST" && subpath === "/consents") {
      const consentLimit = await rejectIfRateLimited(
        db,
        rateLimitHit,
        `v2_consents:${callerUserId}`,
        40,
        60,
        request,
        corsHeaders
      );
      if (consentLimit) return consentLimit;
      if (!isOwner) {
        return problemResponse(request, 403, "Forbidden", "Only owner may set consent", corsHeaders);
      }
      const body = await readJsonBody(request);
      const unknownConsent = rejectUnknownKeys(body, new Set(["purpose", "granted", "evidence_ref"]));
      if (unknownConsent) {
        return problemResponse(request, 400, "Bad Request", unknownConsent, corsHeaders);
      }
      if (!body.purpose) {
        return problemResponse(request, 400, "Bad Request", "purpose is required", corsHeaders);
      }
      if (!isValidConsentPurpose(body.purpose)) {
        return problemResponse(
          request,
          400,
          "Bad Request",
          "purpose must be 1–64 chars of [A-Za-z0-9_.:-]",
          corsHeaders
        );
      }
      let evidenceRef = null;
      if (body.evidence_ref != null && body.evidence_ref !== "") {
        if (typeof body.evidence_ref !== "string") {
          return problemResponse(request, 400, "Bad Request", "evidence_ref must be a string", corsHeaders);
        }
        evidenceRef = body.evidence_ref;
        if (evidenceRef.length > 200) {
          return problemResponse(request, 400, "Bad Request", "evidence_ref exceeds 200 characters", corsHeaders);
        }
        if (!/^[a-zA-Z0-9_.:\/-]{1,200}$/.test(evidenceRef)) {
          return problemResponse(
            request,
            400,
            "Bad Request",
            "evidence_ref must be 1–200 chars of [A-Za-z0-9_.:/-]",
            corsHeaders
          );
        }
      }
      if (body.granted != null && typeof body.granted !== "boolean") {
        return problemResponse(request, 400, "Bad Request", "granted must be a boolean", corsHeaders);
      }
      const consentId = generateId();
      const now = new Date().toISOString();
      const granted = body.granted === false ? 0 : 1;
      const purpose = String(body.purpose).trim();
      const insertStmt = db
        .prepare(
          `INSERT INTO subject_consents (id, subject_id, purpose, granted, granted_at, revoked_at, evidence_ref)
           VALUES (?, ?, ?, ?, ?, NULL, ?)`
        )
        .bind(consentId, subjectId, purpose, granted, now, evidenceRef);
      if (granted === 0) {
        // QA-BE-02: Revoking ANY analysis consent alias atomically revokes ALL analysis aliases in ANALYSIS_CONSENT_PURPOSES.
        const revokeStmt = ANALYSIS_CONSENT_PURPOSES.has(purpose)
          ? (() => {
              const allPurposes = [...ANALYSIS_CONSENT_PURPOSES];
              const placeholders = allPurposes.map(() => "?").join(",");
              return db
                .prepare(
                  `UPDATE subject_consents SET revoked_at = ?
                   WHERE subject_id = ? AND purpose IN (${placeholders}) AND granted = 1 AND revoked_at IS NULL`
                )
                .bind(now, subjectId, ...allPurposes);
            })()
          : db
              .prepare(
                `UPDATE subject_consents SET revoked_at = ?
                 WHERE subject_id = ? AND purpose = ? AND granted = 1 AND revoked_at IS NULL`
              )
              .bind(now, subjectId, purpose);
        await db.batch([revokeStmt, insertStmt]);
      } else {
        await insertStmt.run();
      }

      return jsonV2Response(
        request,
        201,
        {
          id: consentId,
          subject_id: subjectId,
          purpose,
          granted: Boolean(granted),
          granted_at: now,
          release_status: "HOLD",
        },
        corsHeaders
      );
    }

    // BE-04: atomic profile version + strong ETag / If-Match
    if (request.method === "POST" && subpath === "/profile-versions") {
      const profileLimit = await rejectIfRateLimited(
        db,
        rateLimitHit,
        `v2_profile_versions:${callerUserId}`,
        20,
        60,
        request,
        corsHeaders
      );
      if (profileLimit) return profileLimit;
      if (!isOwner) {
        return problemResponse(request, 403, "Forbidden", "Only owner may create profile versions", corsHeaders);
      }
      const body = await readJsonBody(request);
      const unknownProfile = rejectUnknownKeys(
        body,
        new Set([
          "full_name",
          "birth_date",
          "birth_time",
          "birth_place",
          "timezone",
          "gender",
          "metadata",
          "base_version_id",
        ])
      );
      if (unknownProfile) {
        return problemResponse(request, 400, "Bad Request", unknownProfile, corsHeaders);
      }
      if (!body.full_name || !body.birth_date) {
        return problemResponse(request, 400, "Bad Request", "full_name and birth_date are required", corsHeaders);
      }
      if (typeof body.birth_date !== "string") {
        return problemResponse(request, 400, "Bad Request", "birth_date must be a string", corsHeaders);
      }
      const name = normalizePersonName(body.full_name);
      if (!name.ok) {
        return problemResponse(request, 400, "Bad Request", name.detail, corsHeaders);
      }
      if (!isValidBirthDate(body.birth_date)) {
        return problemResponse(request, 400, "Bad Request", "birth_date must be a real YYYY-MM-DD date", corsHeaders);
      }
      const metaSan = sanitizeShallowObject(body.metadata, { label: "metadata" });
      if (!metaSan.ok) {
        return problemResponse(request, 400, "Bad Request", metaSan.detail, corsHeaders);
      }
      const metadataJson = JSON.stringify(metaSan.value);
      if (metadataJson.length > 8192) {
        return problemResponse(request, 413, "Payload Too Large", "metadata exceeds 8KiB", corsHeaders);
      }
      const tz = normalizeTimezone(body.timezone);
      if (!tz.ok) return problemResponse(request, 400, "Bad Request", tz.detail, corsHeaders);
      const gender = normalizeGender(body.gender);
      if (!gender.ok) return problemResponse(request, 400, "Bad Request", gender.detail, corsHeaders);
      let birthPlace = null;
      if (body.birth_place != null && body.birth_place !== "") {
        if (typeof body.birth_place !== "string") {
          return problemResponse(request, 400, "Bad Request", "birth_place must be a string", corsHeaders);
        }
        birthPlace = body.birth_place.trim();
        if (!birthPlace || birthPlace.length > 200) {
          return problemResponse(request, 400, "Bad Request", "birth_place required (1–200 chars) when set", corsHeaders);
        }
        if (/[\u0000-\u001f\u007f]/.test(birthPlace)) {
          return problemResponse(request, 400, "Bad Request", "birth_place contains control characters", corsHeaders);
        }
      }
      let birthTime = null;
      if (body.birth_time != null && body.birth_time !== "") {
        if (typeof body.birth_time !== "string") {
          return problemResponse(request, 400, "Bad Request", "birth_time must be a string", corsHeaders);
        }
        const bt = body.birth_time;
        const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(bt);
        const hh = m ? Number(m[1]) : -1;
        const mm = m ? Number(m[2]) : -1;
        const ss = m && m[3] != null ? Number(m[3]) : 0;
        if (!m || hh > 23 || mm > 59 || ss > 59) {
          return problemResponse(request, 400, "Bad Request", "birth_time must be a real HH:MM or HH:MM:SS", corsHeaders);
        }
        birthTime = m[3] != null ? `${m[1]}:${m[2]}:${m[3]}` : `${m[1]}:${m[2]}`;
      }

      const ifMatch = parseIfMatch(request.headers.get("If-Match"));
      if (body.base_version_id != null && body.base_version_id !== "") {
        if (typeof body.base_version_id !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(body.base_version_id)) {
          return problemResponse(request, 400, "Bad Request", "base_version_id must be an id string", corsHeaders);
        }
      }
      const expectedHead = body.base_version_id || null;
      // Schema: subsequent versions require strong precondition (If-Match and/or base_version_id)
      if (subject.head_version_id && !ifMatch && !expectedHead) {
        return problemResponse(
          request,
          428,
          "Precondition Required",
          "If-Match or base_version_id required when subject already has a head version",
          corsHeaders
        );
      }
      if (ifMatch && ifMatch !== "*") {
        const expected = `sub-${subjectId}-${subject.head_version_id || "0"}`;
        if (ifMatch !== expected) {
          return problemResponse(request, 412, "Precondition Failed", "If-Match does not match current subject ETag", corsHeaders);
        }
      }

      if (expectedHead && subject.head_version_id && expectedHead !== subject.head_version_id) {
        return problemResponse(request, 409, "Conflict", "base_version_id does not match current head_version_id", corsHeaders);
      }

      const versionId = generateId();
      const now = new Date().toISOString();
      const countRow = await db.prepare("SELECT COUNT(*) AS c FROM profile_versions WHERE subject_id = ?").bind(subjectId).first();
      const versionNum = (countRow?.c || 0) + 1;
      const expectedPrior = body.base_version_id || subject.head_version_id || null;
      const baseVersion = expectedPrior;

      // BE-04: Cloudflare D1-native atomic CAS via db.batch() — zero dependency on db.raw
      const updateHeadStmt = expectedPrior
        ? db
            .prepare(`UPDATE subjects SET head_version_id = ?, updated_at = ? WHERE id = ? AND head_version_id = ?`)
            .bind(versionId, now, subjectId, expectedPrior)
        : db
            .prepare(`UPDATE subjects SET head_version_id = ?, updated_at = ? WHERE id = ? AND head_version_id IS NULL`)
            .bind(versionId, now, subjectId);

      const insertVersionStmt = db
        .prepare(
          `INSERT INTO profile_versions (id, subject_id, version_num, base_version_id, full_name, birth_date, birth_time, birth_place, timezone, gender, metadata_json, created_at, created_by)
           SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
           WHERE EXISTS (SELECT 1 FROM subjects WHERE id = ? AND head_version_id = ?)`
        )
        .bind(
          versionId,
          subjectId,
          versionNum,
          baseVersion,
          name.value,
          body.birth_date,
          birthTime,
          birthPlace,
          tz.value,
          gender.value,
          metadataJson,
          now,
          callerUserId,
          subjectId,
          versionId
        );

      const batchResults = await db.batch([updateHeadStmt, insertVersionStmt]);
      if (!batchResults[0]?.meta?.changes) {
        return problemResponse(request, 409, "Conflict", "concurrent head update rejected", corsHeaders);
      }

      const createdVersion = {
        id: versionId,
        subject_id: subjectId,
        version_num: versionNum,
        base_version_id: baseVersion,
        full_name: name.value,
        birth_date: body.birth_date,
        birth_time: birthTime,
        timezone: tz.value,
        created_at: now,
        release_status: "HOLD",
      };
      return jsonV2Response(request, 201, createdVersion, corsHeaders, {
        ETag: strongEtag("sub", subjectId, versionId),
      });
    }

    const verMatch = subpath.match(/^\/profile-versions\/([a-zA-Z0-9_-]+)$/);
    if (request.method === "GET" && verMatch) {
      const versionId = verMatch[1];
      if (!isStrictPathId(versionId)) {
        return problemResponse(request, 400, "Bad Request", "version_id invalid", corsHeaders);
      }
      const version = await db
        .prepare(
          `SELECT id, subject_id, version_num, base_version_id, full_name, birth_date, birth_time, birth_place,
                  timezone, gender, metadata_json, created_at, created_by
           FROM profile_versions WHERE id = ? AND subject_id = ?`
        )
        .bind(versionId, subjectId)
        .first();
      if (!version) {
        return problemResponse(request, 404, "Version Not Found", `Profile version ${versionId} not found`, corsHeaders);
      }
      let metadata = {};
      try {
        metadata = JSON.parse(version.metadata_json || "{}");
      } catch {
        metadata = {};
      }
      return jsonV2Response(
        request,
        200,
        {
          id: version.id,
          subject_id: version.subject_id,
          version_num: version.version_num,
          base_version_id: version.base_version_id || null,
          full_name: typeof version.full_name === "string" ? version.full_name.slice(0, 200) : null,
          birth_date: typeof version.birth_date === "string" ? version.birth_date.slice(0, 32) : null,
          birth_time: typeof version.birth_time === "string" ? version.birth_time.slice(0, 16) : null,
          birth_place: typeof version.birth_place === "string" ? version.birth_place.slice(0, 200) : null,
          timezone: typeof version.timezone === "string" ? version.timezone.slice(0, 64) : null,
          gender: typeof version.gender === "string" ? version.gender.slice(0, 32) : null,
          metadata: projectShallowObject(metadata),
          created_at: version.created_at || null,
          created_by: version.created_by || null,
          release_status: "HOLD",
        },
        corsHeaders,
        {
          ETag: strongEtag("ver", versionId, version.version_num),
        }
      );
    }

    if (request.method === "POST" && subpath === "/hypotheses") {
      const hypLimit = await rejectIfRateLimited(
        db,
        rateLimitHit,
        `v2_hypotheses:${callerUserId}`,
        30,
        60,
        request,
        corsHeaders
      );
      if (hypLimit) return hypLimit;
      if (!isOwner) {
        return problemResponse(request, 403, "Forbidden", "Only owner may create hypotheses", corsHeaders);
      }
      const body = await readJsonBody(request);
      const unknownHyp = rejectUnknownKeys(
        body,
        new Set(["label", "birth_date", "birth_time", "confidence", "source_ref", "metadata"])
      );
      if (unknownHyp) {
        return problemResponse(request, 400, "Bad Request", unknownHyp, corsHeaders);
      }
      if (!body.label || !body.birth_date) {
        return problemResponse(request, 400, "Bad Request", "label and birth_date are required", corsHeaders);
      }
      if (typeof body.label !== "string") {
        return problemResponse(request, 400, "Bad Request", "label must be a string", corsHeaders);
      }
      if (typeof body.birth_date !== "string") {
        return problemResponse(request, 400, "Bad Request", "birth_date must be a string", corsHeaders);
      }
      const label = body.label.trim();
      if (!label || label.length > 120) {
        return problemResponse(request, 400, "Bad Request", "label required (1–120 chars)", corsHeaders);
      }
      if (/[\u0000-\u001f\u007f]/.test(label)) {
        return problemResponse(request, 400, "Bad Request", "label contains control characters", corsHeaders);
      }
      if (!isValidBirthDate(body.birth_date)) {
        return problemResponse(request, 400, "Bad Request", "birth_date must be a real YYYY-MM-DD date", corsHeaders);
      }
      let confidence = 1.0;
      if (body.confidence != null) {
        if (typeof body.confidence !== "number" || !Number.isFinite(body.confidence) || body.confidence < 0 || body.confidence > 1) {
          return problemResponse(request, 400, "Bad Request", "confidence must be a number between 0 and 1", corsHeaders);
        }
        confidence = body.confidence;
      }
      let sourceRef = null;
      if (body.source_ref != null && body.source_ref !== "") {
        if (typeof body.source_ref !== "string") {
          return problemResponse(request, 400, "Bad Request", "source_ref must be a string", corsHeaders);
        }
        sourceRef = body.source_ref;
        if (sourceRef.length > 200) {
          return problemResponse(request, 400, "Bad Request", "source_ref exceeds 200 characters", corsHeaders);
        }
        if (!/^[a-zA-Z0-9_.:\/-]{1,200}$/.test(sourceRef)) {
          return problemResponse(
            request,
            400,
            "Bad Request",
            "source_ref must be 1–200 chars of [A-Za-z0-9_.:/-]",
            corsHeaders
          );
        }
      }
      let hypBirthTime = null;
      if (body.birth_time != null && body.birth_time !== "") {
        if (typeof body.birth_time !== "string") {
          return problemResponse(request, 400, "Bad Request", "birth_time must be a string", corsHeaders);
        }
        const bt = body.birth_time;
        const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(bt);
        const hh = m ? Number(m[1]) : -1;
        const mm = m ? Number(m[2]) : -1;
        const ss = m && m[3] != null ? Number(m[3]) : 0;
        if (!m || hh > 23 || mm > 59 || ss > 59) {
          return problemResponse(request, 400, "Bad Request", "birth_time must be a real HH:MM or HH:MM:SS", corsHeaders);
        }
        hypBirthTime = m[3] != null ? `${m[1]}:${m[2]}:${m[3]}` : `${m[1]}:${m[2]}`;
      }
      const hypMetaSan = sanitizeShallowObject(body.metadata, { label: "hypothesis metadata" });
      if (!hypMetaSan.ok) {
        return problemResponse(request, 400, "Bad Request", hypMetaSan.detail, corsHeaders);
      }
      const hypMeta = JSON.stringify(hypMetaSan.value);
      if (hypMeta.length > 8192) {
        return problemResponse(request, 413, "Payload Too Large", "hypothesis metadata exceeds 8KiB", corsHeaders);
      }
      const hypId = generateId();
      const now = new Date().toISOString();
      await db
        .prepare(
          `INSERT INTO subject_hypotheses (id, subject_id, label, birth_date, birth_time, confidence, source_ref, metadata_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          hypId,
          subjectId,
          label,
          body.birth_date,
          hypBirthTime,
          confidence,
          sourceRef,
          hypMeta,
          now
        )
        .run();

      return jsonV2Response(
        request,
        201,
        {
          id: hypId,
          subject_id: subjectId,
          label,
          birth_date: body.birth_date,
          confidence,
          created_at: now,
          release_status: "HOLD",
        },
        corsHeaders
      );
    }

    if (request.method === "GET" && subpath === "/hypotheses") {
      const rows = await db
        .prepare(
          `SELECT id, subject_id, label, birth_date, confidence, source_ref, metadata_json, created_at
           FROM subject_hypotheses WHERE subject_id = ? ORDER BY created_at DESC LIMIT 100`
        )
        .bind(subjectId)
        .all();
      const hypotheses = (rows.results || []).map((h) => {
        let metadata = {};
        try {
          metadata = JSON.parse(h.metadata_json || "{}");
        } catch {
          metadata = {};
        }
        return {
          id: h.id,
          subject_id: h.subject_id,
          label: typeof h.label === "string" ? h.label.slice(0, 200) : null,
          birth_date: typeof h.birth_date === "string" ? h.birth_date.slice(0, 32) : null,
          confidence:
            typeof h.confidence === "number" && Number.isFinite(h.confidence) ? h.confidence : null,
          source_ref: typeof h.source_ref === "string" ? h.source_ref.slice(0, 200) : null,
          metadata: projectShallowObject(metadata),
          created_at: h.created_at || null,
        };
      });
      return jsonV2Response(request, 200, { hypotheses, release_status: "HOLD" }, corsHeaders);
    }

    if (request.method === "POST" && subpath === "/plans") {
      const planLimit = await rejectIfRateLimited(
        db,
        rateLimitHit,
        `v2_plans:${callerUserId}`,
        30,
        60,
        request,
        corsHeaders
      );
      if (planLimit) return planLimit;
      if (!isOwner) {
        return problemResponse(request, 403, "Forbidden", "Only owner may create plans", corsHeaders);
      }
      const body = await readJsonBody(request);
      const unknownPlan = rejectUnknownKeys(body, new Set(["title", "milestones"]));
      if (unknownPlan) {
        return problemResponse(request, 400, "Bad Request", unknownPlan, corsHeaders);
      }
      if (body.title != null && typeof body.title !== "string") {
        return problemResponse(request, 400, "Bad Request", "plan title must be a string", corsHeaders);
      }
      const title = typeof body.title === "string" && body.title.trim() ? body.title.trim() : "L1 Action Plan";
      if (title.length > 200) {
        return problemResponse(request, 400, "Bad Request", "plan title exceeds 200 characters", corsHeaders);
      }
      if (/[\u0000-\u001f\u007f]/.test(title)) {
        return problemResponse(request, 400, "Bad Request", "plan title contains control characters", corsHeaders);
      }
      const planId = generateId();
      const now = new Date().toISOString();
      const rawMilestones = Array.isArray(body.milestones) ? body.milestones.slice(0, 3) : [];
      const milestones = [];
      for (const m of rawMilestones) {
        if (typeof m === "string") {
          const title = m.trim().slice(0, 200);
          if (!title) continue;
          if (/[\u0000-\u001f\u007f]/.test(title)) {
            return problemResponse(request, 400, "Bad Request", "milestone title contains control characters", corsHeaders);
          }
          milestones.push({ title });
          continue;
        }
        if (m && typeof m === "object" && !Array.isArray(m)) {
          const title = typeof m.title === "string" ? m.title.trim().slice(0, 200) : "";
          if (!title) {
            return problemResponse(request, 400, "Bad Request", "milestone title required", corsHeaders);
          }
          if (/[\u0000-\u001f\u007f]/.test(title)) {
            return problemResponse(request, 400, "Bad Request", "milestone title contains control characters", corsHeaders);
          }
          const entry = { title };
          if (typeof m.due_at === "string") {
            if (m.due_at.length > 64) {
              return problemResponse(request, 400, "Bad Request", "milestone due_at exceeds 64 characters", corsHeaders);
            }
            if (/[\u0000-\u001f\u007f]/.test(m.due_at)) {
              return problemResponse(request, 400, "Bad Request", "milestone due_at contains control characters", corsHeaders);
            }
            if (!/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(m.due_at)) {
              return problemResponse(request, 400, "Bad Request", "milestone due_at must be YYYY-MM-DD or ISO datetime", corsHeaders);
            }
            entry.due_at = m.due_at;
          }
          milestones.push(entry);
          continue;
        }
        return problemResponse(request, 400, "Bad Request", "milestone must be string or {title,due_at?}", corsHeaders);
      }
      const milestonesJson = JSON.stringify(milestones);
      if (milestonesJson.length > 4096) {
        return problemResponse(request, 413, "Payload Too Large", "milestones exceed 4KiB", corsHeaders);
      }
      await db
        .prepare(
          `INSERT INTO subject_action_plans (id, subject_id, title, status, milestones_json, created_at)
           VALUES (?, ?, ?, 'active', ?, ?)`
        )
        .bind(planId, subjectId, title, milestonesJson, now)
        .run();

      return jsonV2Response(
        request,
        201,
        {
          id: planId,
          subject_id: subjectId,
          title,
          milestones,
          created_at: now,
          release_status: "HOLD",
        },
        corsHeaders
      );
    }

    // BE-08: tombstone + pending deletion job across full inventory
    if (request.method === "POST" && subpath === "/deletion-jobs") {
      const delLimit = await rejectIfRateLimited(
        db,
        rateLimitHit,
        `v2_deletion_jobs:${callerUserId}`,
        5,
        60,
        request,
        corsHeaders
      );
      if (delLimit) return delLimit;
      const deletionBody = await readJsonBody(request);
      const unknownDeletionJob = rejectUnknownKeys(deletionBody, new Set());
      if (unknownDeletionJob) {
        return problemResponse(request, 400, "Bad Request", unknownDeletionJob, corsHeaders);
      }
      if (!isOwner) {
        return problemResponse(request, 403, "Forbidden", "Only owner may delete subject", corsHeaders);
      }
      const jobId = generateId();
      const now = new Date().toISOString();
      const stores = [...DELETION_INVENTORY];
      await db.prepare("UPDATE subjects SET status = 'deleted', updated_at = ? WHERE id = ?").bind(now, subjectId).run();
      await db
        .prepare(
          `INSERT INTO deletion_jobs (id, subject_id, status, created_at, completed_at, scope_json, error_json)
           VALUES (?, ?, 'pending', ?, NULL, ?, NULL)`
        )
        .bind(jobId, subjectId, now, JSON.stringify({ stores }))
        .run();

      for (const storeName of stores) {
        await db
          .prepare(
            `INSERT INTO deletion_job_stores (id, job_id, store_name, status, updated_at, completed_at)
             VALUES (?, ?, ?, 'pending', ?, NULL)`
          )
          .bind(generateId(), jobId, storeName, now)
          .run();
      }

      return jsonV2Response(
        request,
        202,
        {
          id: jobId,
          subject_id: subjectId,
          status: "pending",
          created_at: now,
          stores,
          release_status: "HOLD",
        },
        corsHeaders
      );
    }

    if (request.method === "POST" && subpath === "/restore") {
      const restoreLimit = await rejectIfRateLimited(
        db,
        rateLimitHit,
        `v2_restore:${callerUserId}`,
        5,
        60,
        request,
        corsHeaders
      );
      if (restoreLimit) return restoreLimit;
      const restoreBody = await readJsonBody(request);
      const unknownRestore = rejectUnknownKeys(restoreBody, new Set());
      if (unknownRestore) {
        return problemResponse(request, 400, "Bad Request", unknownRestore, corsHeaders);
      }
      if (!isOwner) {
        return problemResponse(request, 403, "Forbidden", "Only owner may restore", corsHeaders);
      }
      const result = await restoreSubjectIfAllowed(db, subjectId);
      if (!result.ok) {
        const reason =
          typeof result.reason === "string" &&
          [
            "no_deletion_job",
            "irreversible_purge_receipts_present",
            "job_already_completed",
            "subject_not_deleted",
          ].includes(result.reason)
            ? result.reason
            : "restore_denied";
        return problemResponse(request, 409, "Restore Denied", reason, corsHeaders);
      }
      return jsonV2Response(
        request,
        200,
        {
          ok: true,
          subject_id: result.subject_id,
          restored_at: result.restored_at || null,
          provider_restore: "NOT_CHECKED",
          release_status: "HOLD",
        },
        corsHeaders
      );
    }

    if (request.method === "POST" && subpath === "/restore-from-backup") {
      const restoreBackupLimit = await rejectIfRateLimited(
        db,
        rateLimitHit,
        `v2_restore_backup:${callerUserId}`,
        5,
        60,
        request,
        corsHeaders
      );
      if (restoreBackupLimit) return restoreBackupLimit;
      if (!isOwner) {
        return problemResponse(request, 403, "Forbidden", "Only owner may restore from backup", corsHeaders);
      }
      const body = await readJsonBody(request);
      const unknownBackup = rejectUnknownKeys(body, new Set(["backup", "job_id"]));
      if (unknownBackup) {
        return problemResponse(request, 400, "Bad Request", unknownBackup, corsHeaders);
      }
      if (!body.backup || typeof body.backup !== "object" || Array.isArray(body.backup)) {
        return problemResponse(request, 400, "Bad Request", "backup object required", corsHeaders);
      }
      const backupEncoded = JSON.stringify(body.backup);
      if (backupEncoded.length > 65536) {
        return problemResponse(request, 413, "Payload Too Large", "backup exceeds 64KiB", corsHeaders);
      }
      if (body.job_id != null && (typeof body.job_id !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(body.job_id))) {
        return problemResponse(request, 400, "Bad Request", "job_id must be an id string", corsHeaders);
      }
      if (!body.backup.subject || typeof body.backup.subject !== "object" || Array.isArray(body.backup.subject)) {
        return problemResponse(request, 400, "Bad Request", "backup.subject object required", corsHeaders);
      }
      if (
        typeof body.backup.subject.id !== "string" ||
        !/^[a-zA-Z0-9_-]{8,128}$/.test(body.backup.subject.id)
      ) {
        return problemResponse(request, 400, "Bad Request", "backup.subject.id must be an id string", corsHeaders);
      }
      let backupHead = null;
      if (body.backup.subject.head_version_id != null && body.backup.subject.head_version_id !== "") {
        if (
          typeof body.backup.subject.head_version_id !== "string" ||
          !/^[a-zA-Z0-9_-]{8,128}$/.test(body.backup.subject.head_version_id)
        ) {
          return problemResponse(request, 400, "Bad Request", "backup.subject.head_version_id must be an id string", corsHeaders);
        }
        backupHead = body.backup.subject.head_version_id;
      }
      const result = await restoreFromBackupSnapshot(db, {
        subjectId,
        backup: {
          subject: {
            id: body.backup.subject.id,
            head_version_id: backupHead,
          },
        },
        jobId: body.job_id || null,
      });
      if (!result.ok) {
        const reason =
          typeof result.reason === "string" &&
          [
            "irreversible_purge_receipts_present",
            "backup_subject_mismatch",
            "no_deletion_job",
            "job_already_completed",
            "subject_not_deleted",
            "backup_head_version_not_found",
          ].includes(result.reason)
            ? result.reason
            : "restore_denied";
        return problemResponse(request, 409, "Restore Denied", reason, corsHeaders);
      }
      return jsonV2Response(
        request,
        200,
        {
          ok: true,
          subject_id: result.subject_id,
          restored_at: result.restored_at || null,
          from_backup: true,
          provider_restore: "NOT_CHECKED",
          release_status: "HOLD",
          note: "Local snapshot restore only; provider-side restore remains NOT_CHECKED",
        },
        corsHeaders
      );
    }
  }

  // BE-03/BE-07: check-in resolves action → plan → subject + grant
  const actionMatch = path.match(/^\/actions\/([a-zA-Z0-9_-]+)\/check-ins$/);
  if (request.method === "POST" && actionMatch) {
    const checkinLimit = await rejectIfRateLimited(
      db,
      rateLimitHit,
      `v2_checkins:${callerUserId}`,
      60,
      60,
      request,
      corsHeaders
    );
    if (checkinLimit) return checkinLimit;
    const actionId = actionMatch[1];
    if (!isStrictPathId(actionId)) {
      return problemResponse(request, 400, "Bad Request", "action_id invalid", corsHeaders);
    }
    const body = await readJsonBody(request);
    const unknownCheckin = rejectUnknownKeys(body, new Set(["status", "notes", "subject_id"]));
    if (unknownCheckin) {
      return problemResponse(request, 400, "Bad Request", unknownCheckin, corsHeaders);
    }
    const plan = await db.prepare("SELECT * FROM subject_action_plans WHERE id = ?").bind(actionId).first();
    if (!plan) {
      return problemResponse(request, 404, "Action Not Found", "action/plan not found", corsHeaders);
    }
    const subject = await db.prepare("SELECT * FROM subjects WHERE id = ?").bind(plan.subject_id).first();
    if (!subject || subject.status === "deleted") {
      return problemResponse(request, 404, "Subject Not Found", "subject unavailable", corsHeaders);
    }
    const isOwner = subject.owner_user_id === callerUserId;
    const allowed =
      isOwner ||
      (await isGrantActive(db, {
        userId: callerUserId,
        subjectId: subject.id,
        resource: "action",
        action: "checkin",
      }));
    if (!allowed) {
      return problemResponse(request, 403, "Forbidden", "check-in requires ownership or active grant", corsHeaders);
    }
    if (body.subject_id != null && body.subject_id !== "") {
      if (typeof body.subject_id !== "string" || !isStrictPathId(body.subject_id)) {
        return problemResponse(request, 400, "Bad Request", "subject_id invalid", corsHeaders);
      }
      if (body.subject_id !== subject.id) {
        return problemResponse(request, 400, "Bad Request", "subject_id does not match action subject", corsHeaders);
      }
    }

    if (body.notes != null && typeof body.notes !== "string") {
      return problemResponse(request, 400, "Bad Request", "check-in notes must be a string", corsHeaders);
    }
    const notes = body.notes == null ? "" : body.notes;
    if (notes.length > 2000) {
      return problemResponse(request, 400, "Bad Request", "check-in notes exceed 2000 characters", corsHeaders);
    }
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(notes)) {
      return problemResponse(request, 400, "Bad Request", "check-in notes contain control characters", corsHeaders);
    }
    const checkinStatus = body.status == null || body.status === "" ? "completed" : body.status;
    if (typeof checkinStatus !== "string") {
      return problemResponse(request, 400, "Bad Request", "check-in status must be a string", corsHeaders);
    }
    const allowedCheckin = new Set(["completed", "skipped", "partial", "blocked", "in_progress"]);
    if (!allowedCheckin.has(checkinStatus)) {
      return problemResponse(
        request,
        400,
        "Bad Request",
        "check-in status must be completed|skipped|partial|blocked|in_progress",
        corsHeaders
      );
    }
    const checkinId = generateId();
    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO action_checkins (id, action_id, subject_id, status, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(checkinId, actionId, subject.id, checkinStatus, notes, now)
      .run();

    return jsonV2Response(
      request,
      201,
      {
        id: checkinId,
        action_id: actionId,
        subject_id: subject.id,
        status: checkinStatus,
        created_at: now,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  // BE-06: queue analysis; orchestrator runs in consumer
  // BE-03 P0: subject auth BEFORE idempotency replay
  if (request.method === "POST" && path === "/analysis-runs") {
    if (typeof rateLimitHit === "function") {
      const hit = await rateLimitHit(db, `v2_analysis_runs:${callerUserId}`, 30, 60);
      if (hit) {
        return problemResponse(request, 429, "Too Many Requests", "analysis-run rate limit exceeded", corsHeaders, { "Retry-After": String(Math.max(1, Number(hit.retry_after_seconds) || 1)) });
      }
    }
    const body = await readJsonBody(request);
    const unknownRun = rejectUnknownKeys(
      body,
      new Set(["subject_id", "profile_version_id", "hypothesis_id", "options"])
    );
    if (unknownRun) {
      return problemResponse(request, 400, "Bad Request", unknownRun, corsHeaders);
    }
    if (!body.subject_id || typeof body.subject_id !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(body.subject_id)) {
      return problemResponse(request, 400, "Bad Request", "subject_id must be an id string", corsHeaders);
    }

    const subject = await db.prepare("SELECT * FROM subjects WHERE id = ?").bind(body.subject_id).first();
    if (!subject || subject.status === "deleted") {
      return problemResponse(request, 404, "Subject Not Found", "Subject not found", corsHeaders);
    }
    const access = await assertSubjectAccess(db, {
      callerUserId,
      subjectId: subject.id,
      resource: "analysis",
      action: "run",
      purpose: "analysis",
    });
    if (!access.ok) {
      return problemResponse(request, access.status, access.title, access.detail, corsHeaders);
    }

    const consent = await latestAnalysisConsent(db, subject.id);
    if (!consent) {
      return problemResponse(
        request,
        403,
        "Consent Required",
        `active purpose-bound consent required (${[...ANALYSIS_CONSENT_PURPOSES].join(", ")})`,
        corsHeaders
      );
    }

    const clientIdempotencyKey = request.headers.get("Idempotency-Key");
    if (clientIdempotencyKey != null) {
      const key = String(clientIdempotencyKey);
      if (!key || key.length > 128) {
        return problemResponse(request, 400, "Bad Request", "Idempotency-Key must be 1–128 characters", corsHeaders);
      }
      if (!/^[a-zA-Z0-9._:-]+$/.test(key)) {
        return problemResponse(
          request,
          400,
          "Bad Request",
          "Idempotency-Key must be alphanumeric plus . _ : -",
          corsHeaders
        );
      }
    }
    // Scope key to actor + tenant + subject + resource/action + purpose (BE-03)
    const idempotencyKey = clientIdempotencyKey
      ? [
          "analysis.run",
          callerUserId,
          callerTenantId || "-",
          subject.id,
          "analysis",
          "run",
          "analysis",
          clientIdempotencyKey,
        ].join(":")
      : null;
    const requestDigest = await computeProvenanceHash({
      subject_id: subject.id,
      profile_version_id: body.profile_version_id || null,
      hypothesis_id: body.hypothesis_id || null,
      options: body.options && typeof body.options === "object" && !Array.isArray(body.options) ? body.options : {},
    });

    if (idempotencyKey) {
      const existing = await db
        .prepare("SELECT payload_json, status FROM analysis_jobs_outbox WHERE idempotency_key = ? LIMIT 1")
        .bind(idempotencyKey)
        .first();
      if (existing?.payload_json) {
        let parsed = {};
        try {
          parsed = JSON.parse(existing.payload_json);
        } catch {
          parsed = {};
        }
        if (parsed.subject_id && parsed.subject_id !== subject.id) {
          return problemResponse(request, 403, "Forbidden", "idempotency key bound to another subject", corsHeaders);
        }
        if (parsed.actor_user_id && parsed.actor_user_id !== callerUserId) {
          return problemResponse(request, 403, "Forbidden", "idempotency key bound to another actor", corsHeaders);
        }
        // DEC15-03: Same Idempotency-Key reused with DIFFERENT canonical payload MUST fail 409 Conflict
        if (parsed.request_digest && parsed.request_digest !== requestDigest) {
          return problemResponse(
            request,
            409,
            "Idempotency Payload Mismatch",
            "Idempotency-Key was previously used with a different request payload",
            corsHeaders
          );
        }
        const status = existing.status === "processed" ? 200 : 202;
        return jsonV2Response(
          request,
          status,
          {
            id: parsed.id || null,
            subject_id: parsed.subject_id || subject.id,
            status:
              typeof (parsed.status || (existing.status === "processed" ? "completed" : "queued")) === "string"
                ? String(parsed.status || (existing.status === "processed" ? "completed" : "queued")).slice(0, 32)
                : null,
            created_at: parsed.created_at || null,
            completed_at: parsed.completed_at || null,
            provenance_hash:
              typeof parsed.provenance_hash === "string" ? parsed.provenance_hash.slice(0, 128) : null,
            claims_count:
              typeof parsed.claims_count === "number" && Number.isFinite(parsed.claims_count)
                ? parsed.claims_count
                : null,
            idempotent: true,
            release_status: "HOLD",
          },
          corsHeaders
        );
      }
    }

    if (body.profile_version_id != null) {
      if (typeof body.profile_version_id !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(body.profile_version_id)) {
        return problemResponse(request, 400, "Bad Request", "profile_version_id must be an id string", corsHeaders);
      }
    }
    if (body.hypothesis_id != null) {
      if (typeof body.hypothesis_id !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(body.hypothesis_id)) {
        return problemResponse(request, 400, "Bad Request", "hypothesis_id must be an id string", corsHeaders);
      }
      const hypRow = await db
        .prepare("SELECT id FROM subject_hypotheses WHERE id = ? AND subject_id = ?")
        .bind(body.hypothesis_id, subject.id)
        .first();
      if (!hypRow) {
        return problemResponse(request, 400, "Bad Request", "hypothesis_id not on subject", corsHeaders);
      }
    }
    let profileData = null;
    if (body.profile_version_id) {
      profileData = await db
        .prepare("SELECT * FROM profile_versions WHERE id = ? AND subject_id = ?")
        .bind(body.profile_version_id, subject.id)
        .first();
    } else if (subject.head_version_id) {
      profileData = await db
        .prepare("SELECT * FROM profile_versions WHERE id = ? AND subject_id = ?")
        .bind(subject.head_version_id, subject.id)
        .first();
    }
    if (!profileData) {
      return problemResponse(
        request,
        400,
        "Profile Data Missing",
        "Subject has no profile versions. Call POST /subjects/{id}/profile-versions first.",
        corsHeaders
      );
    }

    const optionsSan = sanitizeShallowObject(body.options, { label: "analysis options", maxKeys: 16, maxString: 512 });
    if (!optionsSan.ok) {
      return problemResponse(request, 400, "Bad Request", optionsSan.detail, corsHeaders);
    }
    const optionsJson = JSON.stringify(optionsSan.value);
    if (optionsJson.length > 2048) {
      return problemResponse(request, 413, "Payload Too Large", "analysis options exceed 2KiB", corsHeaders);
    }
    const runId = generateId();
    const now = new Date().toISOString();
    const lockKey = `${callerUserId}:${body.subject_id}:${profileData.id}:${optionsJson}`;
    const existingLock = await db.prepare("SELECT * FROM analysis_job_locks WHERE lock_key = ?").bind(lockKey).first();
    if (existingLock) {
      const existingRun = await db.prepare("SELECT * FROM analysis_runs WHERE id = ?").bind(existingLock.run_id).first();
      if (existingRun && existingRun.status !== "failed" && existingRun.status !== "cancelled") {
        return jsonV2Response(
          request,
          202,
          {
            id: existingRun.id,
            subject_id: body.subject_id,
            status: existingRun.status,
            created_at: existingRun.created_at,
            deduped: true,
            release_status: "HOLD",
          },
          corsHeaders
        );
      }
    }

    await db
      .prepare(
        `INSERT INTO analysis_runs (id, subject_id, profile_version_id, hypothesis_id, status, method_ids_json, results_json, error_json, created_at, completed_at)
         VALUES (?, ?, ?, ?, 'queued', ?, NULL, NULL, ?, NULL)`
      )
      .bind(runId, body.subject_id, profileData.id, body.hypothesis_id || null, JSON.stringify(["NUM23", "BAT_CUC"]), now)
      .run();

    const responsePayload = {
      id: runId,
      subject_id: body.subject_id,
      status: "queued",
      created_at: now,
      release_status: "HOLD",
    };
    const outboxPayload = {
      ...responsePayload,
      actor_user_id: callerUserId,
      tenant_id: callerTenantId || null,
      request_digest: requestDigest,
      options: optionsSan.value,
      created_at: now,
    };

    await db
      .prepare(
        `INSERT INTO analysis_jobs_outbox (id, run_id, event_type, payload_json, idempotency_key, status, retry_count, created_at, processed_at)
         VALUES (?, ?, 'analysis.queued', ?, ?, 'queued', 0, ?, NULL)`
      )
      .bind(
        generateId(),
        runId,
        JSON.stringify(outboxPayload),
        idempotencyKey,
        now
      )
      .run();

    await db
      .prepare(`INSERT OR REPLACE INTO analysis_job_locks (lock_key, run_id, actor_user_id, created_at) VALUES (?, ?, ?, ?)`)
      .bind(lockKey, runId, callerUserId, now)
      .run();

    // Test-only in-process drain — never a substitute for ops consumer in production.
    // Requires ops credential OR explicit ALLOW_USER_TEST_DRAIN (harness-only).
    const drainRequested =
      env?.TEST_DRAIN === "1" &&
      (url.searchParams.get("drain") === "1" || request.headers.get("X-Drain-Jobs") === "1");
    if (drainRequested) {
      const mayUserDrain = env?.ALLOW_USER_TEST_DRAIN === "1";
      const mayOpsDrain = requireOpsCredential(request, env);
      if (mayUserDrain || mayOpsDrain) {
        await drainAnalysisOutbox(db);
        const run = await db
          .prepare("SELECT id, subject_id, status, created_at, completed_at FROM analysis_runs WHERE id = ?")
          .bind(runId)
          .first();
        return jsonV2Response(
          request,
          201,
          {
            id: run?.id || runId,
            subject_id: run?.subject_id || body.subject_id,
            status: run?.status || null,
            created_at: run?.created_at || null,
            completed_at: run?.completed_at || null,
            release_status: "HOLD",
          },
          corsHeaders
        );
      }
      // Misconfigured TEST_DRAIN without allowlist/ops: ignore drain, stay async 202.
    }

    return jsonV2Response(request, 202, responsePayload, corsHeaders);
  }

  const runStatusMatch = path.match(/^\/analysis-runs\/([a-zA-Z0-9_-]+)$/);
  if (request.method === "GET" && runStatusMatch) {
    const runGetLimit = await rejectIfRateLimited(
      db,
      rateLimitHit,
      `v2_analysis_get:${callerUserId}`,
      60,
      60,
      request,
      corsHeaders
    );
    if (runGetLimit) return runGetLimit;
    const runId = runStatusMatch[1];
    if (!isStrictPathId(runId)) {
      return problemResponse(request, 400, "Bad Request", "run_id invalid", corsHeaders);
    }
    const access = await assertRunAccess(db, { callerUserId, runId, action: "read" });
    if (!access.ok) {
      return problemResponse(request, access.status, access.title, access.detail, corsHeaders);
    }
    const run = access.run;
    let error = null;
    if (run.status === "failed" && run.error_json) {
      try {
        const parsedErr = JSON.parse(run.error_json);
        error = typeof parsedErr?.error === "string" ? parsedErr.error.slice(0, 500) : "failed";
      } catch {
        error = "failed";
      }
    }
    return jsonV2Response(
      request,
      200,
      {
        id: run.id,
        subject_id: run.subject_id,
        profile_version_id: run.profile_version_id || null,
        status: typeof run.status === "string" ? run.status.slice(0, 32) : null,
        created_at: run.created_at || null,
        completed_at: run.completed_at || null,
        error,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  const runResultsMatch = path.match(/^\/analysis-runs\/([a-zA-Z0-9_-]+)\/results$/);
  if (request.method === "GET" && runResultsMatch) {
    const resultsLimit = await rejectIfRateLimited(
      db,
      rateLimitHit,
      `v2_analysis_results:${callerUserId}`,
      40,
      60,
      request,
      corsHeaders
    );
    if (resultsLimit) return resultsLimit;
    const runId = runResultsMatch[1];
    if (!isStrictPathId(runId)) {
      return problemResponse(request, 400, "Bad Request", "run_id invalid", corsHeaders);
    }
    const access = await assertRunAccess(db, { callerUserId, runId, action: "read" });
    if (!access.ok) {
      return problemResponse(request, access.status, access.title, access.detail, corsHeaders);
    }
    const run = access.run;
    if (run.status !== "completed") {
      return problemResponse(request, 409, "Not Ready", `Run status is ${run.status}`, corsHeaders);
    }
    let parsedResults = null;
    try {
      parsedResults = run.results_json ? JSON.parse(run.results_json) : null;
    } catch {
      parsedResults = null;
    }
    const results = projectL1ResultsEnvelope(parsedResults);
    return jsonV2Response(request, 200, { run_id: runId, results, release_status: "HOLD" }, corsHeaders);
  }

  const cancelMatch = path.match(/^\/analysis-runs\/([a-zA-Z0-9_-]+)\/cancel$/);
  if (request.method === "POST" && cancelMatch) {
    if (!isStrictPathId(cancelMatch[1])) {
      return problemResponse(request, 400, "Bad Request", "run_id invalid", corsHeaders);
    }
    const cancelLimit = await rejectIfRateLimited(
      db,
      rateLimitHit,
      `v2_analysis_cancel:${callerUserId}`,
      30,
      60,
      request,
      corsHeaders
    );
    if (cancelLimit) return cancelLimit;
    const cancelBody = await readJsonBody(request);
    const unknownCancel = rejectUnknownKeys(cancelBody, new Set());
    if (unknownCancel) {
      return problemResponse(request, 400, "Bad Request", unknownCancel, corsHeaders);
    }
    const runId = cancelMatch[1];
    const now = new Date().toISOString();
    const access = await assertRunAccess(db, { callerUserId, runId, action: "run" });
    if (!access.ok) {
      return problemResponse(request, access.status, access.title, access.detail, corsHeaders);
    }
    const run = access.run;
    if (run.status === "completed") {
      return problemResponse(request, 409, "Conflict", "cannot cancel completed run", corsHeaders);
    }
    if (run.status === "cancelled") {
      return jsonV2Response(
        request,
        200,
        { ok: true, id: runId, status: "cancelled", idempotent: true, release_status: "HOLD" },
        corsHeaders
      );
    }
    await db.prepare("UPDATE analysis_runs SET status = 'cancelled', completed_at = ? WHERE id = ?").bind(now, runId).run();
    await db
      .prepare("UPDATE analysis_jobs_outbox SET status = 'cancelled', processed_at = ? WHERE run_id = ? AND status = 'queued'")
      .bind(now, runId)
      .run();
    return jsonV2Response(
      request,
      200,
      { ok: true, id: runId, status: "cancelled", release_status: "HOLD" },
      corsHeaders
    );
  }

  if (request.method === "POST" && path === "/reports") {
    const reportLimit = await rejectIfRateLimited(
      db,
      rateLimitHit,
      `v2_reports_create:${callerUserId}`,
      20,
      60,
      request,
      corsHeaders
    );
    if (reportLimit) return reportLimit;
    const body = await readJsonBody(request);
    const unknownReport = rejectUnknownKeys(body, new Set(["analysis_run_id", "subject_id"]));
    if (unknownReport) {
      return problemResponse(request, 400, "Bad Request", unknownReport, corsHeaders);
    }
    if (
      !body.analysis_run_id ||
      typeof body.analysis_run_id !== "string" ||
      !/^[a-zA-Z0-9_-]{8,128}$/.test(body.analysis_run_id)
    ) {
      return problemResponse(request, 400, "Bad Request", "analysis_run_id must be an id string", corsHeaders);
    }
    const access = await assertRunAccess(db, { callerUserId, runId: body.analysis_run_id, action: "read" });
    if (!access.ok) {
      return problemResponse(request, access.status, access.title, access.detail, corsHeaders);
    }
    const run = access.run;
    if (run.status !== "completed") {
      return problemResponse(request, 409, "Not Ready", "analysis run not completed", corsHeaders);
    }
    let parsedResults = {};
    try {
      parsedResults = run.results_json ? JSON.parse(run.results_json) : {};
    } catch {
      parsedResults = {};
    }
    const projected = projectL1ResultsEnvelope(parsedResults) || {};
    const reportId = generateId();
    const now = new Date().toISOString();
    const markdown =
      typeof projected.report_markdown === "string" && projected.report_markdown
        ? projected.report_markdown
        : "# Level 1 Report\nNo markdown generated.";

    await db
      .prepare(
        `INSERT INTO l1_reports (id, subject_id, analysis_run_id, level, content_markdown, provenance_json, created_at, status, updated_at)
         VALUES (?, ?, ?, 1, ?, ?, ?, 'draft', ?)`
      )
      .bind(
        reportId,
        run.subject_id,
        run.id,
        markdown,
        JSON.stringify({
          provenance_hash: projected.provenance_hash || null,
          claims: Array.isArray(projected.claim_graph) ? projected.claim_graph : [],
          actions_max: 3,
        }),
        now,
        now
      )
      .run();

    return jsonV2Response(
      request,
      201,
      {
        id: reportId,
        subject_id: run.subject_id,
        analysis_run_id: run.id,
        status: "draft",
        level: 1,
        created_at: now,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  const reportMatch = path.match(/^\/reports\/([a-zA-Z0-9_-]+)$/);
  if (request.method === "GET" && reportMatch) {
    const reportGetLimit = await rejectIfRateLimited(
      db,
      rateLimitHit,
      `v2_report_get:${callerUserId}`,
      60,
      60,
      request,
      corsHeaders
    );
    if (reportGetLimit) return reportGetLimit;
    const reportId = reportMatch[1];
    if (!isStrictPathId(reportId)) {
      return problemResponse(request, 400, "Bad Request", "report_id invalid", corsHeaders);
    }
    const format = url.searchParams.get("format");
    if (format != null && format !== "") {
      if (typeof format !== "string" || !/^[a-z0-9_-]{1,32}$/.test(format)) {
        return problemResponse(request, 400, "Bad Request", "format invalid", corsHeaders);
      }
      if (!["html", "markdown", "json"].includes(format)) {
        return problemResponse(request, 400, "Bad Request", "format must be html|markdown|json", corsHeaders);
      }
    }
    const acceptPrimary = (request.headers.get("Accept") || "")
      .split(",")[0]
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (acceptPrimary.length > 128 || /[\u0000-\u001f\u007f]/.test(acceptPrimary)) {
      return problemResponse(request, 400, "Bad Request", "Accept header invalid", corsHeaders);
    }
    const access = await assertReportAccess(db, { callerUserId, reportId });
    if (!access.ok) {
      return problemResponse(request, access.status, access.title, access.detail, corsHeaders);
    }
    const reportRow = access.report;
    const reportSecurityHeaders = {
      "cache-control": "no-store",
      pragma: "no-cache",
      expires: "0",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "x-frame-options": "DENY",
      "permissions-policy":
        "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()",
      "cross-origin-resource-policy": "same-site",
      "cross-origin-opener-policy": "same-origin",
      "cross-origin-embedder-policy": "require-corp",
      "x-permitted-cross-domain-policies": "none",
      "x-dns-prefetch-control": "off",
      "x-robots-tag": "noindex, nofollow",
      "x-release-status": "HOLD",
    };

    const boundedMarkdown =
      typeof reportRow.content_markdown === "string" ? reportRow.content_markdown.slice(0, 262144) : "";

    if (format === "html" || acceptPrimary === "text/html") {
      const safe = escapeHtml(boundedMarkdown);
      const html = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Life Code OS Level 1 Report</title><link rel="stylesheet" href="/style.css"></head><body><main class="report-container"><pre>${safe}</pre></main></body></html>`;
      return new Response(html, {
        status: 200,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "content-security-policy": "default-src 'none'; style-src 'self'; img-src 'none'; script-src 'none'; base-uri 'none'",
          ...reportSecurityHeaders,
          ...corsHeaders(request),
        },
      });
    }

    if (format === "markdown" || acceptPrimary === "text/markdown") {
      return new Response(boundedMarkdown, {
        status: 200,
        headers: {
          "content-type": "text/markdown; charset=utf-8",
          "content-security-policy": "default-src 'none'",
          ...reportSecurityHeaders,
          ...corsHeaders(request),
        },
      });
    }

    let provenance = null;
    try {
      const rawProv = reportRow.provenance_json ? JSON.parse(reportRow.provenance_json) : null;
      if (rawProv && typeof rawProv === "object" && !Array.isArray(rawProv)) {
        provenance = {
          provenance_hash:
            typeof rawProv.provenance_hash === "string" ? rawProv.provenance_hash.slice(0, 128) : null,
          claims_count: Array.isArray(rawProv.claims) ? Math.min(rawProv.claims.length, 10000) : 0,
          actions_max:
            typeof rawProv.actions_max === "number" && Number.isFinite(rawProv.actions_max)
              ? rawProv.actions_max
              : null,
        };
      }
    } catch {
      provenance = null;
    }
    const contentMarkdown =
      typeof reportRow.content_markdown === "string" ? reportRow.content_markdown.slice(0, 262144) : null;
    return jsonV2Response(
      request,
      200,
      {
        id: reportRow.id,
        subject_id: reportRow.subject_id,
        analysis_run_id: reportRow.analysis_run_id,
        level: reportRow.level,
        status: reportRow.status || "draft",
        content_markdown: contentMarkdown,
        provenance,
        created_at: reportRow.created_at,
        updated_at: reportRow.updated_at || null,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  const diffMatch = path.match(/^\/reports\/([a-zA-Z0-9_-]+)\/diff\/([a-zA-Z0-9_-]+)$/);
  if (request.method === "GET" && diffMatch) {
    const diffLimit = await rejectIfRateLimited(
      db,
      rateLimitHit,
      `v2_report_diff:${callerUserId}`,
      40,
      60,
      request,
      corsHeaders
    );
    if (diffLimit) return diffLimit;
    const reportId = diffMatch[1];
    const prevId = diffMatch[2];
    if (!isStrictPathId(reportId) || !isStrictPathId(prevId)) {
      return problemResponse(request, 400, "Bad Request", "report_id invalid", corsHeaders);
    }
    const accessCurrent = await assertReportAccess(db, { callerUserId, reportId });
    if (!accessCurrent.ok) {
      return problemResponse(request, accessCurrent.status, accessCurrent.title, accessCurrent.detail, corsHeaders);
    }
    const accessPrev = await assertReportAccess(db, { callerUserId, reportId: prevId });
    if (!accessPrev.ok) {
      return problemResponse(request, accessPrev.status, accessPrev.title, accessPrev.detail, corsHeaders);
    }
    const diff = computeTextDiff(accessPrev.report.content_markdown, accessCurrent.report.content_markdown);
    return jsonV2Response(
      request,
      200,
      {
        current_id: reportId,
        previous_id: prevId,
        diff,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  // Grant helpers for tests / limited API surface — expires_at required (BE-03)
  if (request.method === "POST" && path === "/grants") {
    if (typeof rateLimitHit === "function") {
      const hit = await rateLimitHit(db, `v2_grants_create:${callerUserId}`, 30, 60);
      if (hit) {
        return problemResponse(request, 429, "Too Many Requests", "grant create rate limit exceeded", corsHeaders, { "Retry-After": String(Math.max(1, Number(hit.retry_after_seconds) || 1)) });
      }
    }
    const body = await readJsonBody(request);
    const unknownGrant = rejectUnknownKeys(
      body,
      new Set(["expires_at", "subject_id", "resource", "action", "purpose", "user_id"])
    );
    if (unknownGrant) {
      return problemResponse(request, 400, "Bad Request", unknownGrant, corsHeaders);
    }
    if (!body.expires_at) {
      return problemResponse(request, 400, "Bad Request", "expires_at is required for grants", corsHeaders);
    }
    if (typeof body.expires_at !== "string") {
      return problemResponse(request, 400, "Bad Request", "expires_at must be a string", corsHeaders);
    }
    if (!isValidFutureExpiry(body.expires_at)) {
      return problemResponse(request, 400, "Bad Request", "expires_at must be a future ISO timestamp", corsHeaders);
    }
    if (!body.subject_id || typeof body.subject_id !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(body.subject_id)) {
      return problemResponse(request, 400, "Bad Request", "subject_id must be an id string", corsHeaders);
    }
    const resource = body.resource == null || body.resource === "" ? "subject" : body.resource;
    const action = body.action == null || body.action === "" ? "read" : body.action;
    if (typeof resource !== "string" || typeof action !== "string") {
      return problemResponse(request, 400, "Bad Request", "grant resource/action must be strings", corsHeaders);
    }
    if (!GRANT_RESOURCES.has(resource) || !GRANT_ACTIONS.has(action)) {
      return problemResponse(request, 400, "Bad Request", "unsupported grant resource/action", corsHeaders);
    }
    let grantPurpose = null;
    if (body.purpose != null && body.purpose !== "") {
      if (!isValidConsentPurpose(body.purpose)) {
        return problemResponse(request, 400, "Bad Request", "purpose must be 1–64 chars of [A-Za-z0-9_.:-]", corsHeaders);
      }
      grantPurpose = String(body.purpose).trim();
    }
    const grantUserId = body.user_id == null || body.user_id === "" ? callerUserId : body.user_id;
    if (typeof grantUserId !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(grantUserId)) {
      return problemResponse(request, 400, "Bad Request", "user_id must be 8–128 chars of [A-Za-z0-9_-]", corsHeaders);
    }
    const ownerAccess = await assertSubjectAccess(db, {
      callerUserId,
      subjectId: body.subject_id,
      resource: "subject",
      action: "read",
    });
    if (!ownerAccess.ok || ownerAccess.subject.owner_user_id !== callerUserId) {
      return problemResponse(request, 403, "Forbidden", "only subject owner may create grants", corsHeaders);
    }
    const grantId = generateId();
    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO user_grants (id, user_id, resource, action, created_at, revoked_at, expires_at, subject_id, purpose)
         VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?)`
      )
      .bind(
        grantId,
        grantUserId,
        resource,
        action,
        now,
        body.expires_at,
        body.subject_id,
        grantPurpose
      )
      .run();
    return jsonV2Response(
      request,
      201,
      {
        id: grantId,
        user_id: grantUserId,
        resource,
        action,
        subject_id: body.subject_id,
        purpose: grantPurpose,
        expires_at: body.expires_at,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  const grantMatch = path.match(/^\/grants\/([a-zA-Z0-9_-]+)$/);
  if (request.method === "DELETE" && grantMatch) {
    const grantId = grantMatch[1];
    if (!isStrictPathId(grantId)) {
      return problemResponse(request, 400, "Bad Request", "grant_id invalid", corsHeaders);
    }
    const grant = await db.prepare("SELECT * FROM user_grants WHERE id = ?").bind(grantId).first();
    const now = new Date().toISOString();
    // Idempotent revoke for unknown ids (L1 smoke contract); existing rows require owner/recipient.
    if (!grant) {
      return jsonV2Response(
        request,
        200,
        { ok: true, grant_id: grantId, revoked_at: now, idempotent: true, release_status: "HOLD" },
        corsHeaders
      );
    }
    let mayRevoke = grant.user_id === callerUserId;
    if (!mayRevoke && grant.subject_id) {
      const subject = await db.prepare("SELECT id, owner_user_id, status FROM subjects WHERE id = ?").bind(grant.subject_id).first();
      mayRevoke = Boolean(subject && subject.owner_user_id === callerUserId);
    }
    if (!mayRevoke) {
      return problemResponse(request, 403, "Forbidden", "only grant recipient or subject owner may revoke", corsHeaders);
    }
    await db.prepare("UPDATE user_grants SET revoked_at = ? WHERE id = ?").bind(now, grantId).run();
    return jsonV2Response(
      request,
      200,
      { ok: true, grant_id: grantId, revoked_at: now, release_status: "HOLD" },
      corsHeaders
    );
  }

  const jobMatch = path.match(/^\/deletion-jobs\/([a-zA-Z0-9_-]+)$/);
  if (request.method === "GET" && jobMatch) {
    const jobId = jobMatch[1];
    if (!isStrictPathId(jobId)) {
      return problemResponse(request, 400, "Bad Request", "deletion_job_id invalid", corsHeaders);
    }
    const job = await db.prepare("SELECT * FROM deletion_jobs WHERE id = ?").bind(jobId).first();
    if (!job) {
      return problemResponse(request, 404, "Job Not Found", `Deletion job ${jobId} not found`, corsHeaders);
    }
    // Subject is tombstoned during deletion; still bind job visibility to owner_user_id.
    const subject = await db.prepare("SELECT id, owner_user_id, status FROM subjects WHERE id = ?").bind(job.subject_id).first();
    if (!subject || subject.owner_user_id !== callerUserId) {
      return problemResponse(request, 403, "Forbidden", "deletion job owner only", corsHeaders);
    }
    const stores = await db
      .prepare(
        "SELECT store_name, status, updated_at, completed_at FROM deletion_job_stores WHERE job_id = ? ORDER BY store_name LIMIT 100"
      )
      .bind(jobId)
      .all();
    return jsonV2Response(
      request,
      200,
      {
        id: job.id,
        subject_id: job.subject_id,
        status: job.status || null,
        created_at: job.created_at || null,
        completed_at: job.completed_at || null,
        stores: (stores.results || []).map((s) => ({
          store_name: typeof s.store_name === "string" ? s.store_name.slice(0, 64) : null,
          status: typeof s.status === "string" ? s.status.slice(0, 64) : null,
          updated_at: s.updated_at || null,
          completed_at: s.completed_at || null,
        })),
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  const extended = await handleExtendedV2(request, env, authResult, helpers);
  if (extended) return extended;

  if (request.method === "PUT" || request.method === "PATCH") {
    return problemResponse(
      request,
      405,
      "Method Not Allowed",
      "PUT/PATCH are not supported on this route",
      corsHeaders,
      { Allow: "GET, HEAD, POST, DELETE, OPTIONS" }
    );
  }

  return problemResponse(request, 404, "Not Found", `No route found for ${request.method} ${path}`, corsHeaders);
}
