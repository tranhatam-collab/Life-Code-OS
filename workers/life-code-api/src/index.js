import { buildLifeCodeData, buildTimeline, computeLci } from "./engine.mjs";
import { getSupportedReportLevels, renderLevelReport } from "./report.mjs";
import { handleV2Request } from "./v2-router.mjs";
import { drainAnalysisOutbox } from "./jobs.mjs";

const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/lifecode\.iai\.one$/,
  /^https:\/\/[a-z0-9-]+\.life-code-os\.pages\.dev$/,
  /^http:\/\/localhost:\d+$/,
  /^http:\/\/127\.0\.0\.1:\d+$/,
];

const SESSION_TTL_DAYS = 30;
const AVATAR_URL_MAX = 2000;
const LOCALE_MAX = 40;
const PERSON_NAME_MAX = 200;
const LOCATION_MAX = 200;
const GENDER_ALLOW = new Set(["male", "female", "other", "unspecified", "M", "F", "X"]);
const BIRTH_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_AUDIT_SPIKE_THRESHOLD = 25;
const DEFAULT_RATE_LIMIT_SPIKE_THRESHOLD = 120;
const DEFAULT_ALERT_COOLDOWN_SECONDS = 600;

const TOKEN_PREFIX = "lc_s2_";
const TOKEN_REGEX = /^lc_s2_[a-f0-9]{64}$/;

function isOriginAllowed(origin) {
  if (!origin || typeof origin !== "string") return false;
  if (origin.length > 256 || /[\u0000-\u001f\u007f]/.test(origin)) return false;
  return ALLOWED_ORIGIN_PATTERNS.some((re) => re.test(origin));
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const headers = {
    "Access-Control-Allow-Methods": "GET,HEAD,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, Idempotency-Key, If-Match, X-Drain-Jobs, X-Ops-Token, X-Worker-Id",
    "Access-Control-Expose-Headers":
      "X-Release-Status, X-Release-Gate, X-Hold-Gate, X-Audit-Gate, X-Inventory-Gate, X-BE-Gate, X-API-Gate, X-Candidate-Gate, X-Evidence-Gate, X-Decision-Gate, X-Maturity-Gate, X-Worktree-Gate, X-Content-Gate, X-Cost-Gate, X-Ops-Gate, X-Domain-Gate, X-Privacy-Gate, X-Email-Gate, X-Secret-Gate, X-Method-Gate, X-Migration-Gate, X-L1-Gate, X-Finding-Gate, X-Ownership-Gate, X-Gates-Gate, X-Extended-Gate, X-Abuse-Gate, X-Backlog-Gate, X-Demo-Gate, X-AF-Gate, X-P0-Gate, X-OpenAPI-Gate, X-Signoff-Gate, X-Release12-Gate, X-Commerce6-Gate, X-Reqlink-Gate, X-Proposal-Gate, X-P1-Gate, X-Method62-Gate, X-Surface-Gate, X-Provider-Staging, X-Provider-Gate, X-Staging-Gate, X-Restore-Gate, X-IdP-Gate, X-D1-Gate, X-Commerce-Status, X-Commerce-Gate, X-Assignee-Gate, X-Reviewer-Gate, X-Founder-Gate, X-Immutable-Gate, X-Assignees, X-Reviewers, X-Founder-Signoff, X-Immutable-Candidate, X-Robots-Tag, Retry-After",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin, Authorization",
  };
  // Bearer token auth: never enable credentialed cookie CORS.
  if (origin && isOriginAllowed(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function jsonResponse(request, status, body, extraHeaders = {}) {
  const payload =
    body && typeof body === "object" && !Array.isArray(body)
      ? body.release_status
        ? body
        : { ...body, release_status: "HOLD" }
      : body;
  return new Response(`${JSON.stringify(payload, null, 2)}\n`, {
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
      "x-release-gate": "BLOCKED",
      "x-hold-gate": "ACTIVE",
      "x-audit-gate": "BLOCKED",
      "x-inventory-gate": "BLOCKED",
      "x-be-gate": "BLOCKED",
      "x-api-gate": "BLOCKED",
      "x-candidate-gate": "BLOCKED",
      "x-evidence-gate": "BLOCKED",
      "x-decision-gate": "BLOCKED",
      "x-maturity-gate": "BLOCKED",
      "x-worktree-gate": "BLOCKED",
      "x-content-gate": "BLOCKED",
      "x-cost-gate": "BLOCKED",
      "x-ops-gate": "BLOCKED",
      "x-domain-gate": "BLOCKED",
      "x-privacy-gate": "BLOCKED",
      "x-email-gate": "BLOCKED",
      "x-secret-gate": "BLOCKED",
      "x-method-gate": "BLOCKED",
      "x-migration-gate": "BLOCKED",
      "x-l1-gate": "BLOCKED",
      "x-finding-gate": "BLOCKED",
      "x-ownership-gate": "BLOCKED",
      "x-gates-gate": "BLOCKED",
      "x-extended-gate": "BLOCKED",
      "x-abuse-gate": "BLOCKED",
      "x-backlog-gate": "BLOCKED",
      "x-demo-gate": "BLOCKED",
      "x-af-gate": "BLOCKED",
      "x-p0-gate": "BLOCKED",
      "x-openapi-gate": "BLOCKED",
      "x-signoff-gate": "BLOCKED",
      "x-release12-gate": "BLOCKED",
      "x-commerce6-gate": "BLOCKED",
      "x-reqlink-gate": "BLOCKED",
      "x-proposal-gate": "BLOCKED",
      "x-p1-gate": "BLOCKED",
      "x-method62-gate": "BLOCKED",
      "x-surface-gate": "BLOCKED",
      "x-provider-staging": "NOT_CHECKED",
      "x-provider-gate": "BLOCKED",
      "x-staging-gate": "BLOCKED",
      "x-restore-gate": "BLOCKED",
      "x-idp-gate": "BLOCKED",
      "x-d1-gate": "BLOCKED",
      "x-commerce-status": "WAITING_PROVIDER",
      "x-commerce-gate": "BLOCKED",
      "x-assignee-gate": "BLOCKED",
      "x-reviewer-gate": "BLOCKED",
      "x-founder-gate": "BLOCKED",
      "x-immutable-gate": "BLOCKED",
      "x-assignees": "null",
      "x-reviewers": "null",
      "x-founder-signoff": "NOT_CHECKED",
      "x-immutable-candidate": "NOT_CHECKED",
      ...corsHeaders(request),
      ...extraHeaders,
    },
  });
}

function rateLimitedResponse(request, hit) {
  const retry = Math.max(1, Number(hit?.retry_after_seconds) || 1);
  return jsonResponse(
    request,
    429,
    {
      error: "Rate limit exceeded",
      retry_after_seconds: retry,
      limit: Number.isFinite(Number(hit?.limit)) ? Number(hit.limit) : null,
      window_seconds: Number.isFinite(Number(hit?.window_seconds)) ? Number(hit.window_seconds) : null,
      release_status: "HOLD",
    },
    { "Retry-After": String(retry) }
  );
}

const MAX_JSON_BODY_BYTES = 262144; // 256 KiB global ceiling (route handlers may be stricter)
const MAX_JSON_DEPTH = 12;
const MAX_JSON_KEYS = 64;
const MAX_JSON_ARRAY = 256;
const MAX_JSON_STRING = 8192;
const MAX_JSON_KEY_LEN = 128;
const FORBIDDEN_JSON_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function invalidJsonError(message = "Request body is not valid JSON") {
  const err = new Error(message);
  err.status = 400;
  err.code = "INVALID_JSON";
  return err;
}

function assertSafeJsonValue(value, depth = 0) {
  if (depth > MAX_JSON_DEPTH) {
    throw invalidJsonError("JSON nesting exceeds limit");
  }
  if (typeof value === "string") {
    if (value.length > MAX_JSON_STRING) {
      throw invalidJsonError("JSON string exceeds limit");
    }
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) {
      throw invalidJsonError("JSON string contains control characters");
    }
    return;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw invalidJsonError("JSON number must be finite");
    }
    if (!Number.isSafeInteger(value) && Math.abs(value) > Number.MAX_SAFE_INTEGER) {
      throw invalidJsonError("JSON number exceeds safe integer range");
    }
    // Cap decimal/scientific magnitude via canonical string length (blocks 1e309-style abuse post-parse).
    if (String(value).length > 24) {
      throw invalidJsonError("JSON number exceeds digit limit");
    }
    return;
  }
  if (typeof value === "boolean" || value == null) return;
  if (typeof value !== "object") {
    throw invalidJsonError("JSON contains unsupported value type");
  }
  if (Array.isArray(value)) {
    if (value.length > MAX_JSON_ARRAY) {
      throw invalidJsonError("JSON array exceeds limit");
    }
    for (const item of value) assertSafeJsonValue(item, depth + 1);
    return;
  }
  const keys = Reflect.ownKeys(value);
  if (keys.length > MAX_JSON_KEYS) {
    throw invalidJsonError("JSON object exceeds key limit");
  }
  for (const key of keys) {
    if (typeof key !== "string" || FORBIDDEN_JSON_KEYS.has(key) || key.length > MAX_JSON_KEY_LEN) {
      throw invalidJsonError("JSON contains forbidden property names");
    }
    assertSafeJsonValue(value[key], depth + 1);
  }
}

async function readJsonBody(request) {
  const text = await request.text();
  if (text.length > MAX_JSON_BODY_BYTES) {
    const err = new Error("JSON body exceeds 256KiB");
    err.status = 413;
    err.code = "PAYLOAD_TOO_LARGE";
    throw err;
  }
  if (!text.trim()) return {};
  // Refuse BOM / JSON hijacking prefixes before parse.
  if (text.charCodeAt(0) === 0xfeff || text.startsWith("\uFEFF")) {
    throw invalidJsonError("JSON body must not include a UTF-8 BOM");
  }
  if (/^\s*\)\s*\]\s*\}'./.test(text) || text.trimStart().startsWith("while(") || text.trimStart().startsWith("for(")) {
    throw invalidJsonError("JSON body contains a forbidden prefix");
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw invalidJsonError();
  }
  if (parsed == null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw invalidJsonError("JSON body must be a plain object");
  }
  try {
    assertSafeJsonValue(parsed);
  } catch (e) {
    if (e?.code === "INVALID_JSON") throw e;
    throw invalidJsonError();
  }
  return parsed;
}

function generateId() {
  return crypto.randomUUID();
}

function sessionExpiryIso() {
  const d = new Date();
  d.setDate(d.getDate() + SESSION_TTL_DAYS);
  return d.toISOString();
}

async function hashSessionToken(token) {
  const data = new TextEncoder().encode(token);
  const digestBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digestBuffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

function generateSessionToken() {
  const randomBytes = crypto.getRandomValues(new Uint8Array(32));
  const hex = Array.from(randomBytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${TOKEN_PREFIX}${hex}`;
}

function bearerToken(request) {
  const value = request.headers.get("Authorization") || "";
  const parts = value.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0] !== "Bearer" || !parts[1]) return null;
  return parts[1];
}

function authorizationScheme(request) {
  const value = (request.headers.get("Authorization") || "").trim();
  if (!value) return null;
  const scheme = value.split(/\s+/)[0] || "";
  return scheme || null;
}

async function lookupSessionByBearer(db, token) {
  if (!db || !token || typeof token !== "string") return null;
  // Strictly enforce format: token must match ^lc_s2_[a-f0-9]{64}$
  // Reject raw 64-hex SHA-256 digests or malformed tokens without hitting DB (closes LC-AUD-01)
  if (!TOKEN_REGEX.test(token)) return null;

  const tokenHash = await hashSessionToken(token);
  const session = await db
    .prepare(
      "SELECT id, user_id, session_token, expires_at, created_at, last_seen_at, revoked_at, device_label, ip_address, user_agent FROM user_sessions WHERE session_token = ? LIMIT 1"
    )
    .bind(tokenHash)
    .first();

  if (!session) return null;
  if (session.revoked_at !== null) return null;
  if (!session.expires_at) return null;

  const expMs = Date.parse(session.expires_at);
  if (!Number.isFinite(expMs) || expMs <= Date.now()) return null;

  return session;
}

async function authenticateRequest(request, db) {
  if (!request.headers.has("Authorization")) {
    return { authenticated: false, session: null, headerPresent: false };
  }
  const scheme = authorizationScheme(request);
  if (scheme && scheme.toLowerCase() !== "bearer") {
    return {
      authenticated: false,
      session: null,
      headerPresent: true,
      errorResponse: jsonResponse(
        request,
        401,
        {
          error: "UNSUPPORTED_AUTH_SCHEME",
          message: "Only Authorization: Bearer is accepted",
        },
        { "WWW-Authenticate": 'Bearer realm="life-code-api"' }
      ),
    };
  }
  const token = bearerToken(request);
  const unauthorized = () =>
    jsonResponse(
      request,
      401,
      { error: "Unauthorized", release_status: "HOLD" },
      { "WWW-Authenticate": 'Bearer realm="life-code-api"' }
    );
  if (!token) {
    return {
      authenticated: false,
      session: null,
      headerPresent: true,
      errorResponse: unauthorized(),
    };
  }
  const session = await lookupSessionByBearer(db, token);
  if (!session) {
    return {
      authenticated: false,
      session: null,
      headerPresent: true,
      errorResponse: unauthorized(),
    };
  }
  return { authenticated: true, session, headerPresent: true };
}

function parseReportLevel(value) {
  const level = Number(value ?? 1);
  if (!Number.isInteger(level) || !getSupportedReportLevels().includes(level)) {
    throw new Error("Unsupported report level");
  }
  return level;
}

function sanitizeProfileMetadata(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const out = {};
  const entries = Object.entries(value);
  if (entries.length > 32) {
    throw new Error("profile_metadata exceeds 32 keys");
  }
  for (const [k, v] of entries) {
    if (typeof k !== "string" || !k || k.length > 64 || !/^[a-zA-Z0-9_.:-]+$/.test(k)) {
      throw new Error("profile_metadata key invalid");
    }
    if (v === undefined || v === null) continue;
    if (typeof v === "number" || typeof v === "boolean") {
      out[k] = v;
      continue;
    }
    if (typeof v !== "string") {
      throw new Error("profile_metadata values must be scalar");
    }
    if (v.length > 4000) {
      throw new Error(`profile_metadata.${k} exceeds 4000 characters`);
    }
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)) {
      throw new Error(`profile_metadata.${k} contains control characters`);
    }
    out[k] = v;
  }
  return out;
}

function parseProfileMetadataJson(raw) {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return sanitizeProfileMetadata(parsed);
  } catch {
    return {};
  }
}

function parseJsonSafe(raw, fallback = {}) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function sanitizeNotificationPrefs(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return {
    email: Boolean(value.email),
    sms: Boolean(value.sms),
    push: Boolean(value.push),
    weekly_report: Boolean(value.weekly_report),
  };
}

function validateAvatarUrl(value) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string") {
    throw new Error("avatar_url must be a string");
  }
  const str = value.trim();
  if (str.length > AVATAR_URL_MAX) {
    throw new Error("avatar_url is too long");
  }
  if (/[\u0000-\u001f\u007f]/.test(str)) {
    throw new Error("avatar_url contains control characters");
  }
  let url;
  try {
    url = new URL(str);
  } catch {
    throw new Error("avatar_url must be a valid URL");
  }
  if (!url.protocol || !["https:", "http:"].includes(url.protocol)) {
    throw new Error("avatar_url must use http or https");
  }
  if (url.username || url.password) {
    throw new Error("avatar_url must not include credentials");
  }
  return str;
}

function validateLocale(value) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return "vi-VN";
  if (typeof value !== "string") {
    throw new Error("locale must be a string");
  }
  const str = value.trim();
  if (str.length > LOCALE_MAX) {
    throw new Error("locale is too long");
  }
  const localePattern = /^[a-z]{2,3}(?:-[A-Z]{2})?$/;
  if (!localePattern.test(str)) {
    throw new Error("locale must follow format like vi-VN or en-US");
  }
  return str;
}

function validateNotificationPrefsStrict(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error("notification_prefs must be an object");
  }
  const allowed = ["email", "sms", "push", "weekly_report"];
  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (!allowed.includes(key)) {
      throw new Error(`notification_prefs contains unsupported key: ${key}`);
    }
    if (typeof val !== "boolean") {
      throw new Error(`notification_prefs.${key} must be boolean`);
    }
    out[key] = val;
  }
  return out;
}

function validatePersonName(value, { field = "name", required = true } = {}) {
  if (value === undefined) {
    if (required) throw new Error(`${field} is required`);
    return undefined;
  }
  if (value === null || value === "") {
    if (required) throw new Error(`${field} cannot be empty`);
    return null;
  }
  if (typeof value !== "string") {
    throw new Error(`${field} must be a string`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    if (required) throw new Error(`${field} cannot be empty`);
    return null;
  }
  if (trimmed.length > PERSON_NAME_MAX) {
    throw new Error(`${field} exceeds ${PERSON_NAME_MAX} characters`);
  }
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
    throw new Error(`${field} contains control characters`);
  }
  return trimmed;
}

function validateGender(value) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string" || !GENDER_ALLOW.has(value)) {
    throw new Error("gender must be one of male|female|other|unspecified|M|F|X");
  }
  return value;
}

function validateLocationField(value, field = "current_location") {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string") {
    throw new Error(`${field} must be a string`);
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > LOCATION_MAX) {
    throw new Error(`${field} exceeds ${LOCATION_MAX} characters`);
  }
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
    throw new Error(`${field} contains control characters`);
  }
  return trimmed;
}

function validateBirthDateOptional(value) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string" || !BIRTH_DATE_RE.test(value)) {
    throw new Error("birth_date must be a real YYYY-MM-DD date");
  }
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    throw new Error("birth_date must be a real YYYY-MM-DD date");
  }
  return value;
}

function validateBirthTimeOptional(value) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string") {
    throw new Error("birth_time must be a string");
  }
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  const hh = m ? Number(m[1]) : -1;
  const mm = m ? Number(m[2]) : -1;
  const ss = m && m[3] != null ? Number(m[3]) : 0;
  if (!m || hh > 23 || mm > 59 || ss > 59) {
    throw new Error("birth_time must be a real HH:MM or HH:MM:SS");
  }
  return value;
}

function requestIp(request) {
  const raw = request.headers.get("CF-Connecting-IP") || "";
  // Only accept a single IPv4/IPv6 token; never trust X-Forwarded-For here.
  if (/^(?:\d{1,3}(?:\.\d{1,3}){3}|[a-fA-F0-9:]+)$/.test(raw) && raw.length <= 64) {
    return raw;
  }
  return "unknown";
}

function requestUserAgent(request) {
  const raw = request.headers.get("User-Agent") || "unknown";
  if (raw.length > 256 || /[\u0000-\u001f\u007f]/.test(raw)) return "unknown";
  return raw;
}

function timingSafeEqualString(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const max = Math.max(a.length, b.length);
  let mismatch = a.length === b.length ? 0 : 1;
  for (let i = 0; i < max; i++) {
    mismatch |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return mismatch === 0;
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

function parseBoundedInt(raw, { field, min, max, fallback } = {}) {
  if (raw == null || raw === "") return fallback;
  let n;
  if (typeof raw === "number") {
    if (!Number.isInteger(raw)) {
      throw new Error(`${field} must be an integer`);
    }
    n = raw;
  } else if (typeof raw === "string") {
    if (!/^-?\d+$/.test(raw)) {
      throw new Error(`${field} must be an integer`);
    }
    n = Number(raw);
  } else {
    throw new Error(`${field} must be an integer`);
  }
  if (!Number.isFinite(n)) {
    throw new Error(`${field} must be an integer`);
  }
  if (n < min || n > max) {
    throw new Error(`${field} must be between ${min} and ${max}`);
  }
  return n;
}

function isUserIdPath(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(value);
}

function monitorAuthorized(request, env) {
  const key = env?.MONITOR_KEY;
  if (!key) return { ok: false, status: 503, error: "Monitoring key not configured" };
  const received = request.headers.get("x-monitor-key") || "";
  if (received.length > 256 || /[\u0000-\u001f\u007f]/.test(received)) {
    return { ok: false, status: 400, error: "MONITOR_KEY_HEADER_INVALID" };
  }
  if (!received || !timingSafeEqualString(received, key)) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  return { ok: true };
}

function invalidParamResponse(request, field, err) {
  const detail =
    typeof err?.message === "string" && err.message.length > 0 && err.message.length <= 200
      ? err.message
      : `Invalid ${field || "parameter"}`;
  return jsonResponse(request, 400, {
    error: "INVALID_PARAM",
    field: typeof field === "string" ? field.slice(0, 64) : null,
    message: detail,
    release_status: "HOLD",
  });
}

async function rateLimitHit(db, bucketKey, limit, windowSeconds) {
  if (!db) return null;
  if (typeof bucketKey !== "string" || !bucketKey || bucketKey.length > 200 || /[\u0000-\u001f\u007f]/.test(bucketKey)) {
    return null;
  }
  const safeLimit = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 10_000) : 60;
  const safeWindow = Number.isInteger(windowSeconds) && windowSeconds > 0 ? Math.min(windowSeconds, 3600) : 60;
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % safeWindow);
  const id = `${bucketKey}:${windowStart}`;
  if (id.length > 256) return null;
  const createdAt = new Date(windowStart * 1000).toISOString();

  const row = await db
    .prepare("SELECT request_count FROM rate_limits WHERE id = ? LIMIT 1")
    .bind(id)
    .first();

  if (!row) {
    await db
      .prepare(
        `INSERT INTO rate_limits (id, bucket_key, window_start, window_seconds, request_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(id, bucketKey, windowStart, safeWindow, 1, createdAt)
      .run();
    return null;
  }

  const current = Number(row.request_count || 0);
  if (current >= safeLimit) {
    return {
      retry_after_seconds: safeWindow - (now - windowStart),
      limit: safeLimit,
      window_seconds: safeWindow,
    };
  }

  await db
    .prepare("UPDATE rate_limits SET request_count = ? WHERE id = ?")
    .bind(current + 1, id)
    .run();
  return null;
}

function sanitizeAuditDetails(details) {
  if (details == null) return {};
  if (typeof details !== "object" || Array.isArray(details)) return {};
  const out = {};
  const entries = Object.entries(details).slice(0, 32);
  for (const [k, v] of entries) {
    if (typeof k !== "string" || !k || k.length > 64 || !/^[a-zA-Z0-9_.:-]+$/.test(k)) continue;
    if (v == null || typeof v === "boolean" || typeof v === "number") {
      out[k] = v;
      continue;
    }
    if (typeof v === "string") {
      out[k] = v.length > 500 ? v.slice(0, 500) : v;
      continue;
    }
  }
  return out;
}

async function auditLog(db, request, userId, action, details) {
  if (!db || !userId || !action) return;
  if (typeof action !== "string" || !/^[a-zA-Z0-9_.:-]{1,64}$/.test(action)) return;
  const createdAt = new Date().toISOString();
  const safeDetails = sanitizeAuditDetails(details);
  try {
    await db
      .prepare(
        `INSERT INTO account_audit_logs (id, user_id, action, details_json, ip_address, user_agent, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        generateId(),
        userId,
        action,
        JSON.stringify(safeDetails),
        requestIp(request),
        requestUserAgent(request),
        createdAt
      )
      .run();
  } catch (_) {
    // Intentionally ignore audit errors to avoid blocking primary flow.
  }
}

async function computeOpsSummary(db, env, windowMinutes) {
  const sinceIso = new Date(Date.now() - windowMinutes * 60 * 1000).toISOString();
  const auditThreshold = Number(env?.AUDIT_SPIKE_THRESHOLD || DEFAULT_AUDIT_SPIKE_THRESHOLD);
  const rateLimitThreshold = Number(env?.RATE_LIMIT_SPIKE_THRESHOLD || DEFAULT_RATE_LIMIT_SPIKE_THRESHOLD);

  const [users, sessions, results, audits, limits, latestAudit, recentAudits, recentRateWindowCount, recentRateRequestSum, topRateBuckets] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS c FROM user_profiles").first(),
    db.prepare("SELECT COUNT(*) AS c FROM user_sessions").first(),
    db.prepare("SELECT COUNT(*) AS c FROM life_code_results").first(),
    db.prepare("SELECT COUNT(*) AS c FROM account_audit_logs").first(),
    db.prepare("SELECT COUNT(*) AS c FROM rate_limits").first(),
    db.prepare("SELECT created_at FROM account_audit_logs ORDER BY created_at DESC LIMIT 1").first(),
    db.prepare("SELECT COUNT(*) AS c FROM account_audit_logs WHERE created_at >= ?").bind(sinceIso).first(),
    db.prepare("SELECT COUNT(*) AS c FROM rate_limits WHERE created_at >= ?").bind(sinceIso).first(),
    db.prepare("SELECT COALESCE(SUM(request_count), 0) AS c FROM rate_limits WHERE created_at >= ?").bind(sinceIso).first(),
    db
      .prepare(
        "SELECT bucket_key, request_count, window_start, window_seconds FROM rate_limits WHERE created_at >= ? ORDER BY request_count DESC LIMIT 5"
      )
      .bind(sinceIso)
      .all(),
  ]);

  const auditN = Number(recentAudits?.c || 0);
  const rateWindowsN = Number(recentRateWindowCount?.c || 0);
  const rateRequestsN = Number(recentRateRequestSum?.c || 0);

  const alerts = {
    audit_spike: {
      triggered: auditN >= auditThreshold,
      current: auditN,
      threshold: auditThreshold,
      window_minutes: windowMinutes,
    },
    rate_limit_spike: {
      triggered: rateRequestsN >= rateLimitThreshold,
      current: rateRequestsN,
      threshold: rateLimitThreshold,
      window_minutes: windowMinutes,
    },
  };

  const severity = alerts.audit_spike.triggered || alerts.rate_limit_spike.triggered ? "warning" : "normal";

  return {
    ok: true,
    severity,
    counts: {
      user_profiles: Number(users?.c || 0),
      user_sessions: Number(sessions?.c || 0),
      life_code_results: Number(results?.c || 0),
      account_audit_logs: Number(audits?.c || 0),
      rate_limits: Number(limits?.c || 0),
    },
    recent_window: {
      window_minutes: windowMinutes,
      audit_logs: auditN,
      rate_limit_windows: rateWindowsN,
      rate_limit_requests: rateRequestsN,
      top_rate_buckets: (topRateBuckets.results || []).map((r) => ({
        bucket_key: redactRateBucketKey(r.bucket_key),
        request_count: Number(r.request_count) || 0,
        window_start: r.window_start || null,
        window_seconds: Number(r.window_seconds) || null,
      })),
    },
    alerts,
    latest_audit_at: latestAudit?.created_at || null,
    generated_at: new Date().toISOString(),
  };
}

function redactRateBucketKey(raw) {
  if (typeof raw !== "string" || !raw) return null;
  const key = raw.slice(0, 120);
  const idx = key.indexOf(":");
  if (idx > 0 && idx < 48) {
    // Keep rate-limit prefix; never echo user/session ids after the colon.
    return `${key.slice(0, idx)}:<redacted>`;
  }
  return "<redacted>";
}

function projectLifeCodeDataResponse(result) {
  if (!result || typeof result !== "object" || Array.isArray(result)) return {};
  const str = (v, max = 8000) => (typeof v === "string" ? v.slice(0, max) : v == null ? null : undefined);
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const years = (v) =>
    Array.isArray(v)
      ? v.filter((y) => typeof y === "number" && Number.isFinite(y)).slice(0, 64)
      : [];
  const events = Array.isArray(result.timeline_events)
    ? result.timeline_events.slice(0, 64).map((e) => {
        if (!e || typeof e !== "object" || Array.isArray(e)) return {};
        return {
          stage_id: typeof e.stage_id === "string" ? e.stage_id.slice(0, 64) : null,
          from: num(e.from),
          to: num(e.to),
        };
      })
    : [];
  const out = {
    generated_at: typeof result.generated_at === "string" ? result.generated_at.slice(0, 40) : null,
    identity_layer: str(result.identity_layer) ?? null,
    analysis_layer: str(result.analysis_layer) ?? null,
    timeline_layer: str(result.timeline_layer) ?? null,
    action_layer: str(result.action_layer) ?? null,
    life_code_index: num(result.life_code_index),
    adjusted_life_code_index: num(result.adjusted_life_code_index),
    raw_lci: num(result.raw_lci),
    adjusted_lci: num(result.adjusted_lci),
    data_coverage: num(result.data_coverage),
    normalized_lci: num(result.normalized_lci),
    status: typeof result.status === "string" ? result.status.slice(0, 32) : null,
    risk_score: num(result.risk_score),
    risk_score_raw: num(result.risk_score_raw),
    wealth_score: num(result.wealth_score),
    wealth_score_raw: num(result.wealth_score_raw),
    mission_signal: num(result.mission_signal),
    mission_signal_raw: num(result.mission_signal_raw),
    timeline_events: events,
    opportunity_windows: years(result.opportunity_windows),
    transformation_windows: years(result.transformation_windows),
    mission_activation_years: years(result.mission_activation_years),
  };
  if (result.synthetic === true) out.synthetic = true;
  if (typeof result.user_id === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(result.user_id)) {
    out.user_id = result.user_id;
  }
  return out;
}

function projectLciResponse(lci) {
  if (!lci || typeof lci !== "object" || Array.isArray(lci)) return {};
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return {
    raw_lci: num(lci.raw_lci),
    adjusted_lci: num(lci.adjusted_lci),
    data_coverage: num(lci.data_coverage),
    normalized_lci: num(lci.normalized_lci),
    status: typeof lci.status === "string" ? lci.status.slice(0, 32) : null,
  };
}

function projectTimelineResponse(timeline) {
  if (!timeline || typeof timeline !== "object" || Array.isArray(timeline)) return {};
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const years = (v) =>
    Array.isArray(v) ? v.filter((y) => typeof y === "number" && Number.isFinite(y)).slice(0, 64) : [];
  const events = Array.isArray(timeline.timeline_events)
    ? timeline.timeline_events.slice(0, 64).map((e) => {
        if (!e || typeof e !== "object" || Array.isArray(e)) return {};
        return {
          stage_id: typeof e.stage_id === "string" ? e.stage_id.slice(0, 64) : null,
          from: num(e.from),
          to: num(e.to),
        };
      })
    : [];
  return {
    timeline_events: events,
    opportunity_windows: years(timeline.opportunity_windows),
    transformation_windows: years(timeline.transformation_windows),
    mission_activation_years: years(timeline.mission_activation_years),
    risk_years: years(timeline.risk_years),
    timeline_years: Array.isArray(timeline.timeline_years)
      ? timeline.timeline_years.slice(0, 64).map((row) => {
          if (!row || typeof row !== "object" || Array.isArray(row)) return {};
          return {
            year: num(row.year),
            stage_id: typeof row.stage_id === "string" ? row.stage_id.slice(0, 64) : null,
            risk_signal: num(row.risk_signal),
            peak_signal: num(row.peak_signal),
            transformation_signal: num(row.transformation_signal),
            mission_signal: num(row.mission_signal),
          };
        })
      : [],
  };
}

async function sendAlertWebhookIfNeeded(db, env, summary) {
  const webhook = env?.ALERT_WEBHOOK_URL;
  if (!webhook) {
    return { sent: false, reason: "ALERT_WEBHOOK_URL not configured" };
  }
  if (summary.severity !== "warning") {
    return { sent: false, reason: "severity is normal" };
  }

  const cooldown = Number(env?.ALERT_COOLDOWN_SECONDS || DEFAULT_ALERT_COOLDOWN_SECONDS);
  const alertType = [
    summary.alerts.audit_spike.triggered ? "audit_spike" : null,
    summary.alerts.rate_limit_spike.triggered ? "rate_limit_spike" : null,
  ].filter(Boolean).join(",") || "warning";

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const recent = await db
    .prepare("SELECT created_at FROM alert_dispatch_logs WHERE alert_type = ? ORDER BY created_at DESC LIMIT 1")
    .bind(alertType)
    .first();

  if (recent?.created_at) {
    const lastMs = Date.parse(recent.created_at);
    if (!Number.isNaN(lastMs) && nowMs - lastMs < cooldown * 1000) {
      return { sent: false, reason: "cooldown_active", last_sent_at: recent.created_at, cooldown_seconds: cooldown };
    }
  }

  const payloadText = `Life Code Ops Warning\nseverity=${summary.severity}\naudit=${summary.alerts.audit_spike.current}/${summary.alerts.audit_spike.threshold}\nrate_limit=${summary.alerts.rate_limit_spike.current}/${summary.alerts.rate_limit_spike.threshold}\nwindow_minutes=${summary.recent_window.window_minutes}`;

  const webhookRes = await fetch(webhook, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      text: payloadText,
      content: payloadText,
      username: "Life Code Ops",
    }),
  });

  if (!webhookRes.ok) {
    return { sent: false, reason: `webhook_failed_${webhookRes.status}` };
  }

  await db
    .prepare(
      `INSERT INTO alert_dispatch_logs (id, alert_type, severity, payload_json, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .bind(generateId(), alertType, summary.severity, JSON.stringify(summary), nowIso)
    .run();

  return { sent: true, alert_type: alertType, created_at: nowIso };
}

function projectAlertDispatch(dispatch) {
  if (!dispatch || typeof dispatch !== "object" || Array.isArray(dispatch)) {
    return { sent: false, reason: "unknown" };
  }
  const reasonMap = {
    "ALERT_WEBHOOK_URL not configured": "webhook_not_configured",
    "severity is normal": "severity_normal",
    cooldown_active: "cooldown_active",
  };
  let reason = typeof dispatch.reason === "string" ? dispatch.reason : null;
  if (reason && reasonMap[reason]) reason = reasonMap[reason];
  else if (reason && /^webhook_failed_\d{3}$/.test(reason)) reason = "webhook_failed";
  else if (reason) reason = reason.slice(0, 64);
  return {
    sent: dispatch.sent === true,
    reason,
    alert_type: typeof dispatch.alert_type === "string" ? dispatch.alert_type.slice(0, 64) : null,
    created_at: typeof dispatch.created_at === "string" ? dispatch.created_at.slice(0, 40) : null,
    last_sent_at: typeof dispatch.last_sent_at === "string" ? dispatch.last_sent_at.slice(0, 40) : null,
    cooldown_seconds: Number.isFinite(Number(dispatch.cooldown_seconds))
      ? Number(dispatch.cooldown_seconds)
      : null,
  };
}

function parseNotificationPrefsJson(raw) {
  if (!raw) return {};
  try {
    return sanitizeNotificationPrefs(JSON.parse(raw));
  } catch {
    return {};
  }
}

function sessionView(row, currentSessionId) {
  if (!row) return null;
  // Closed NEW-AUD-01: token_tail permanently removed
  return {
    id: row.id,
    created_at: row.created_at || null,
    expires_at: row.expires_at || null,
    last_seen_at: row.last_seen_at || null,
    revoked_at: row.revoked_at || null,
    is_current: row.id === currentSessionId,
    device_label: typeof row.device_label === "string" ? row.device_label.slice(0, 120) : null,
    ip_address: typeof row.ip_address === "string" ? row.ip_address.slice(0, 64) : null,
    user_agent: typeof row.user_agent === "string" ? row.user_agent.slice(0, 200) : null,
  };
}

function profileView(row) {
  if (!row) return null;
  return {
    id: row.id,
    full_name: typeof row.full_name === "string" ? row.full_name.slice(0, 200) : null,
    nickname: typeof row.nickname === "string" ? row.nickname.slice(0, 120) : null,
    avatar_url: typeof row.avatar_url === "string" ? row.avatar_url.slice(0, 500) : null,
    locale: typeof row.locale === "string" ? row.locale.slice(0, 32) : null,
    birth_date: typeof row.birth_date === "string" ? row.birth_date.slice(0, 32) : null,
    birth_time: typeof row.birth_time === "string" ? row.birth_time.slice(0, 16) : null,
    birth_place: typeof row.birth_place === "string" ? row.birth_place.slice(0, 200) : null,
    gender: typeof row.gender === "string" ? row.gender.slice(0, 32) : null,
    current_location: typeof row.current_location === "string" ? row.current_location.slice(0, 200) : null,
    profile_metadata: parseProfileMetadataJson(row.profile_metadata_json),
    notification_prefs: parseNotificationPrefsJson(row.notification_prefs_json),
    created_at: row.created_at || null,
    updated_at: row.updated_at || null,
  };
}

function lifeCodeResultSummary(row) {
  if (!row) return null;
  return {
    id: row.id,
    generated_at: row.generated_at || null,
    life_code_index: row.life_code_index ?? null,
    adjusted_life_code_index: row.adjusted_life_code_index ?? null,
    data_coverage: row.data_coverage ?? null,
    status: row.status || null,
    risk_score: row.risk_score ?? null,
    wealth_score: row.wealth_score ?? null,
    mission_signal: row.mission_signal ?? null,
    normalized_lci: row.normalized_lci ?? null,
  };
}

function projectAuditDetails(raw) {
  const details = parseJsonSafe(raw, {});
  if (!details || typeof details !== "object" || Array.isArray(details)) return {};
  const out = {};
  let n = 0;
  for (const [k, v] of Object.entries(details)) {
    if (n >= 32) break;
    if (typeof k !== "string" || k.length > 64 || !/^[a-zA-Z0-9_.:-]+$/.test(k)) continue;
    if (k === "session_token" || k === "token_hash" || k === "raw_token" || k === "password") continue;
    if (v == null || typeof v === "boolean") {
      out[k] = v;
      n += 1;
      continue;
    }
    if (typeof v === "number" && Number.isFinite(v)) {
      out[k] = v;
      n += 1;
      continue;
    }
    if (typeof v === "string") {
      if (v.length > 500 || /[\u0000-\u001f\u007f]/.test(v)) continue;
      out[k] = v;
      n += 1;
    }
  }
  return out;
}

function profileCompleteness(row) {
  if (!row) return { score: 0, filled: 0, total: 0, missing: [] };
  const fields = [
    { key: "full_name", label: "Họ và tên" },
    { key: "nickname", label: "Tên gọi" },
    { key: "avatar_url", label: "Ảnh đại diện" },
    { key: "birth_date", label: "Ngày sinh" },
    { key: "birth_time", label: "Giờ sinh" },
    { key: "birth_place", label: "Nơi sinh" },
    { key: "gender", label: "Giới tính" },
    { key: "current_location", label: "Nơi ở hiện tại" },
    { key: "locale", label: "Ngôn ngữ" },
  ];
  const metadata = parseProfileMetadataJson(row.profile_metadata_json);
  const metaField = { key: "_metadata", label: "Dữ liệu bổ sung" };
  const allFields = [...fields, metaField];
  let filled = 0;
  const missing = [];
  for (const f of fields) {
    if (row[f.key] && String(row[f.key]).trim()) {
      filled++;
    } else {
      missing.push(f.label);
    }
  }
  if (Object.keys(metadata).length > 0) {
    filled++;
  } else {
    missing.push(metaField.label);
  }
  const total = allFields.length;
  const score = Math.round((filled / total) * 100);
  return { score, filled, total, missing };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");

    // Bound request header map size before any routing side effects.
    let headerCount = 0;
    let headerBytes = 0;
    for (const [name, value] of request.headers) {
      headerCount += 1;
      headerBytes += name.length + String(value || "").length;
      if (headerCount > 64 || headerBytes > 16384) {
        return jsonResponse(request, 431, {
          error: "HEADERS_TOO_LARGE",
          message: "Request header map exceeds limits",
          release_status: "HOLD",
        });
      }
    }

    // Strictly enforce CORS origin validation (closes NEW-AUD-01)
    if (origin && !isOriginAllowed(origin)) {
      if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
        return jsonResponse(request, 403, { error: "ORIGIN_DENIED", message: "Origin not allowed" });
      }
    }

    const privateNetworkEarly = request.headers.get("Access-Control-Request-Private-Network");
    if (privateNetworkEarly != null && privateNetworkEarly !== "" && /^(1|true|yes)$/i.test(privateNetworkEarly)) {
      return jsonResponse(request, 400, {
        error: "PRIVATE_NETWORK_NOT_ACCEPTED",
        message: "Private Network Access preflight is not accepted",
      });
    }
    const acrh = request.headers.get("Access-Control-Request-Headers");
    if (acrh != null && acrh !== "") {
      if (acrh.length > 512 || /[\u0000-\u001f\u007f]/.test(acrh)) {
        return jsonResponse(request, 400, {
          error: "ACRH_INVALID",
          message: "Access-Control-Request-Headers is invalid",
        });
      }
      const requested = acrh.split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
      const allowedAcrh = new Set([
        "content-type",
        "authorization",
        "idempotency-key",
        "if-match",
        "x-drain-jobs",
        "x-ops-token",
        "x-worker-id",
      ]);
      if (requested.some((h) => !allowedAcrh.has(h))) {
        return jsonResponse(request, 400, {
          error: "ACRH_NOT_ALLOWED",
          message: "Requested CORS headers are not allowed",
        });
      }
    }
    const acrm = request.headers.get("Access-Control-Request-Method");
    if (acrm != null && acrm !== "") {
      const method = acrm.trim().toUpperCase();
      const allowedAcrm = new Set(["GET", "HEAD", "POST", "DELETE", "OPTIONS"]);
      if (!allowedAcrm.has(method)) {
        return jsonResponse(request, 400, {
          error: "ACRM_NOT_ALLOWED",
          message: "Requested CORS method is not allowed",
        });
      }
    }
    const fromHdr = request.headers.get("From") || request.headers.get("Reply-To");
    if (fromHdr != null && fromHdr !== "") {
      return jsonResponse(request, 400, {
        error: "FROM_HEADER_NOT_ACCEPTED",
        message: "From/Reply-To headers are not accepted",
      });
    }
    const serviceWorker =
      request.headers.get("Service-Worker") ||
      request.headers.get("Service-Worker-Navigation-Preload") ||
      request.headers.get("X-Service-Worker");
    if (serviceWorker != null && serviceWorker !== "") {
      return jsonResponse(request, 400, {
        error: "SERVICE_WORKER_NOT_ACCEPTED",
        message: "Service-Worker headers are not accepted",
      });
    }
    const xrw = request.headers.get("X-Requested-With");
    if (xrw != null && xrw !== "") {
      if (xrw.length > 64 || /[\u0000-\u001f\u007f]/.test(xrw) || !/^[A-Za-z0-9._-]{1,64}$/.test(xrw)) {
        return jsonResponse(request, 400, {
          error: "X_REQUESTED_WITH_INVALID",
          message: "X-Requested-With header is invalid",
        });
      }
    }
    const secFetchSite = request.headers.get("Sec-Fetch-Site");
    if (secFetchSite != null && secFetchSite !== "") {
      const allowedSites = new Set(["same-origin", "same-site", "cross-site", "none"]);
      if (!allowedSites.has(secFetchSite.toLowerCase())) {
        return jsonResponse(request, 400, {
          error: "SEC_FETCH_SITE_INVALID",
          message: "Sec-Fetch-Site value is invalid",
        });
      }
    }
    const secFetchDest = request.headers.get("Sec-Fetch-Dest");
    if (secFetchDest != null && secFetchDest !== "") {
      const blockedDest = new Set(["websocket", "object", "embed", "report", "fencedframe", "audioworklet", "sharedworker", "worker"]);
      if (blockedDest.has(secFetchDest.toLowerCase())) {
        return jsonResponse(request, 400, {
          error: "SEC_FETCH_DEST_NOT_ACCEPTED",
          message: "Sec-Fetch-Dest value is not accepted",
        });
      }
      if (secFetchDest.length > 32 || /[\u0000-\u001f\u007f]/.test(secFetchDest)) {
        return jsonResponse(request, 400, {
          error: "SEC_FETCH_DEST_INVALID",
          message: "Sec-Fetch-Dest header is invalid",
        });
      }
    }
    for (const hint of ["Sec-CH-UA", "Sec-CH-UA-Mobile", "Sec-CH-UA-Platform", "Sec-CH-UA-Full-Version-List"]) {
      const v = request.headers.get(hint);
      if (v != null && v !== "" && (v.length > 256 || /[\u0000-\u001f\u007f]/.test(v))) {
        return jsonResponse(request, 400, {
          error: "CLIENT_HINT_INVALID",
          message: "Client hint header is invalid",
        });
      }
    }
    const altSvc = request.headers.get("Alt-Svc") || request.headers.get("Alt-Used");
    if (altSvc != null && altSvc !== "") {
      return jsonResponse(request, 400, {
        error: "ALT_SVC_NOT_ACCEPTED",
        message: "Alt-Svc/Alt-Used request headers are not accepted",
      });
    }
    for (const condHdr of ["If-Modified-Since", "If-Unmodified-Since"]) {
      const v = request.headers.get(condHdr);
      if (v != null && v !== "" && (v.length > 64 || /[\u0000-\u001f\u007f]/.test(v))) {
        return jsonResponse(request, 400, {
          error: "CONDITIONAL_HEADER_INVALID",
          message: `${condHdr} header is invalid`,
        });
      }
    }
    const reporting =
      request.headers.get("Report-To") ||
      request.headers.get("Reporting-Endpoints") ||
      request.headers.get("NEL");
    if (reporting != null && reporting !== "") {
      return jsonResponse(request, 400, {
        error: "REPORTING_HEADER_NOT_ACCEPTED",
        message: "Reporting/NEL request headers are not accepted",
      });
    }
    const cdnLoop = request.headers.get("CDN-Loop");
    if (cdnLoop != null && cdnLoop !== "") {
      return jsonResponse(request, 400, {
        error: "CDN_LOOP_NOT_ACCEPTED",
        message: "CDN-Loop request header is not accepted",
      });
    }
    const hostHdr = request.headers.get("Host");
    if (hostHdr != null && hostHdr !== "") {
      if (
        hostHdr.length > 253 ||
        /[\u0000-\u001f\u007f]/.test(hostHdr) ||
        hostHdr.includes("@") ||
        /\s/.test(hostHdr)
      ) {
        return jsonResponse(request, 400, {
          error: "HOST_HEADER_INVALID",
          message: "Host header is invalid",
        });
      }
    }

    // Strict Content-Length grammar for all methods before routing (no leading zeros except 0).
    const clRawEarly = request.headers.get("content-length");
    let contentLength = null;
    if (clRawEarly != null && clRawEarly !== "") {
      if (!/^(0|[1-9]\d{0,8})$/.test(clRawEarly)) {
        return jsonResponse(request, 400, {
          error: "INVALID_CONTENT_LENGTH",
          message: "Content-Length must be a non-negative integer",
        });
      }
      contentLength = Number(clRawEarly);
    }

    if (request.method === "OPTIONS") {
      if (contentLength != null && contentLength > 0) {
        return jsonResponse(request, 400, {
          error: "UNEXPECTED_BODY",
          message: "OPTIONS must not include a body",
        });
      }
      const optionsSecurity = {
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
        "x-release-gate": "BLOCKED",
        "x-hold-gate": "ACTIVE",
        "x-audit-gate": "BLOCKED",
        "x-inventory-gate": "BLOCKED",
        "x-be-gate": "BLOCKED",
        "x-api-gate": "BLOCKED",
        "x-candidate-gate": "BLOCKED",
        "x-evidence-gate": "BLOCKED",
        "x-decision-gate": "BLOCKED",
        "x-maturity-gate": "BLOCKED",
        "x-worktree-gate": "BLOCKED",
        "x-content-gate": "BLOCKED",
        "x-cost-gate": "BLOCKED",
        "x-ops-gate": "BLOCKED",
        "x-domain-gate": "BLOCKED",
        "x-privacy-gate": "BLOCKED",
        "x-email-gate": "BLOCKED",
        "x-secret-gate": "BLOCKED",
        "x-method-gate": "BLOCKED",
        "x-migration-gate": "BLOCKED",
        "x-l1-gate": "BLOCKED",
        "x-finding-gate": "BLOCKED",
        "x-ownership-gate": "BLOCKED",
        "x-gates-gate": "BLOCKED",
        "x-extended-gate": "BLOCKED",
        "x-abuse-gate": "BLOCKED",
        "x-backlog-gate": "BLOCKED",
        "x-demo-gate": "BLOCKED",
        "x-af-gate": "BLOCKED",
        "x-p0-gate": "BLOCKED",
        "x-openapi-gate": "BLOCKED",
        "x-signoff-gate": "BLOCKED",
        "x-release12-gate": "BLOCKED",
        "x-commerce6-gate": "BLOCKED",
        "x-reqlink-gate": "BLOCKED",
        "x-proposal-gate": "BLOCKED",
        "x-p1-gate": "BLOCKED",
        "x-method62-gate": "BLOCKED",
        "x-surface-gate": "BLOCKED",
        "x-provider-staging": "NOT_CHECKED",
        "x-provider-gate": "BLOCKED",
        "x-staging-gate": "BLOCKED",
        "x-restore-gate": "BLOCKED",
        "x-idp-gate": "BLOCKED",
        "x-d1-gate": "BLOCKED",
        "x-commerce-status": "WAITING_PROVIDER",
        "x-commerce-gate": "BLOCKED",
        "x-assignee-gate": "BLOCKED",
        "x-reviewer-gate": "BLOCKED",
        "x-founder-gate": "BLOCKED",
        "x-immutable-gate": "BLOCKED",
        "x-assignees": "null",
        "x-reviewers": "null",
        "x-founder-signoff": "NOT_CHECKED",
        "x-immutable-candidate": "NOT_CHECKED",
      };
      if (origin && !isOriginAllowed(origin)) {
        return new Response(null, {
          status: 403,
          headers: {
            Vary: "Origin",
            ...optionsSecurity,
          },
        });
      }
      return new Response(null, {
        status: 204,
        headers: {
          ...optionsSecurity,
          ...corsHeaders(request),
        },
      });
    }

    // Strict method allowlist at the edge (unknown verbs → 405, not 404).
    // PUT/PATCH remain listed so commerce WAITING_PROVIDER routes can answer; non-commerce paths still 405 later.
    const ALLOWED_METHODS = new Set(["GET", "HEAD", "POST", "DELETE", "OPTIONS", "PUT", "PATCH"]);
    if (!ALLOWED_METHODS.has(request.method)) {
      return jsonResponse(
        request,
        405,
        {
          error: "METHOD_NOT_ALLOWED",
          message: "HTTP method not allowed",
          release_status: "HOLD",
        },
        { Allow: "GET, HEAD, POST, DELETE, OPTIONS" }
      );
    }

    // GET/HEAD/DELETE must not carry a request body (Content-Length > 0).
    if (request.method === "GET" || request.method === "HEAD" || request.method === "DELETE") {
      if (contentLength != null && contentLength > 0) {
        return jsonResponse(request, 400, {
          error: "UNEXPECTED_BODY",
          message: `${request.method} must not include a body`,
        });
      }
    }

    // Early payload ceiling for mutating methods (v1 and v2).
    if (["POST", "PUT", "PATCH"].includes(request.method) && contentLength != null && contentLength > MAX_JSON_BODY_BYTES) {
      return jsonResponse(request, 413, {
        error: "PAYLOAD_TOO_LARGE",
        message: "JSON body exceeds 256KiB",
      });
    }

    // Refuse Transfer-Encoding (and CL+TE) to reduce request-smuggling ambiguity at the Worker edge.
    const transferEncoding = request.headers.get("transfer-encoding");
    if (transferEncoding != null && transferEncoding !== "") {
      return jsonResponse(request, 400, {
        error: "UNSUPPORTED_TRANSFER_ENCODING",
        message: "Transfer-Encoding is not accepted",
      });
    }

    // API is bearer-only; Cookie must not authenticate or influence routing.
    const cookieHeader = request.headers.get("cookie");
    if (cookieHeader != null && cookieHeader !== "") {
      return jsonResponse(request, 400, {
        error: "COOKIE_NOT_ACCEPTED",
        message: "Cookie authentication is not supported; use Authorization bearer",
      });
    }

    // Refuse method-override / protocol upgrade tricks at the edge.
    const methodOverride =
      request.headers.get("x-http-method-override") ||
      request.headers.get("x-method-override") ||
      request.headers.get("x-http-method");
    if (methodOverride != null && methodOverride !== "") {
      return jsonResponse(request, 400, {
        error: "METHOD_OVERRIDE_NOT_ACCEPTED",
        message: "HTTP method override headers are not accepted",
      });
    }
    const upgrade = request.headers.get("upgrade");
    if (upgrade != null && upgrade !== "") {
      return jsonResponse(request, 400, {
        error: "UPGRADE_NOT_ACCEPTED",
        message: "Protocol upgrade is not accepted",
      });
    }
    const expectHdr = request.headers.get("expect");
    if (expectHdr != null && expectHdr !== "") {
      return jsonResponse(request, 417, {
        error: "EXPECTATION_FAILED",
        message: "Expect header is not supported",
      });
    }
    const rangeHdr = request.headers.get("range");
    if (rangeHdr != null && rangeHdr !== "") {
      return jsonResponse(request, 400, {
        error: "RANGE_NOT_ACCEPTED",
        message: "Range requests are not accepted on this API",
      });
    }
    const ifRangeHdr = request.headers.get("if-range");
    if (ifRangeHdr != null && ifRangeHdr !== "") {
      return jsonResponse(request, 400, {
        error: "IF_RANGE_NOT_ACCEPTED",
        message: "If-Range is not accepted on this API",
      });
    }
    // Refuse reverse-proxy path rewrite headers that can confuse routing.
    const pathRewrite =
      request.headers.get("x-original-url") ||
      request.headers.get("x-rewrite-url") ||
      request.headers.get("x-override-url") ||
      request.headers.get("x-forwarded-uri") ||
      request.headers.get("x-forwarded-path");
    if (pathRewrite != null && pathRewrite !== "") {
      return jsonResponse(request, 400, {
        error: "PATH_REWRITE_NOT_ACCEPTED",
        message: "Path rewrite headers are not accepted",
      });
    }
    // Worker edge expects uncompressed request bodies only.
    const contentEncoding = request.headers.get("content-encoding");
    if (contentEncoding != null && contentEncoding !== "" && contentEncoding.toLowerCase() !== "identity") {
      return jsonResponse(request, 415, {
        error: "CONTENT_ENCODING_NOT_ACCEPTED",
        message: "Compressed request bodies are not accepted",
      });
    }
    // Refuse proxy/forwarding control headers at the app edge.
    const proxyAuth = request.headers.get("proxy-authorization");
    if (proxyAuth != null && proxyAuth !== "") {
      return jsonResponse(request, 400, {
        error: "PROXY_AUTH_NOT_ACCEPTED",
        message: "Proxy-Authorization is not accepted",
      });
    }
    const forwarded = request.headers.get("forwarded");
    if (forwarded != null && forwarded !== "") {
      return jsonResponse(request, 400, {
        error: "FORWARDED_NOT_ACCEPTED",
        message: "Forwarded header is not accepted",
      });
    }
    const maxForwards = request.headers.get("max-forwards");
    if (maxForwards != null && maxForwards !== "") {
      return jsonResponse(request, 400, {
        error: "MAX_FORWARDS_NOT_ACCEPTED",
        message: "Max-Forwards is not accepted",
      });
    }
    const viaHdr = request.headers.get("via");
    if (viaHdr != null && viaHdr !== "") {
      return jsonResponse(request, 400, {
        error: "VIA_NOT_ACCEPTED",
        message: "Via header is not accepted",
      });
    }
    const trailerHdr = request.headers.get("trailer");
    if (trailerHdr != null && trailerHdr !== "") {
      return jsonResponse(request, 400, {
        error: "TRAILER_NOT_ACCEPTED",
        message: "Trailer header is not accepted",
      });
    }
    const teHdr = request.headers.get("te");
    if (teHdr != null && teHdr !== "") {
      return jsonResponse(request, 400, {
        error: "TE_NOT_ACCEPTED",
        message: "TE header is not accepted",
      });
    }
    const fwdHost =
      request.headers.get("x-forwarded-host") ||
      request.headers.get("x-forwarded-proto") ||
      request.headers.get("x-forwarded-scheme") ||
      request.headers.get("x-forwarded-port") ||
      request.headers.get("x-forwarded-server") ||
      request.headers.get("x-forwarded-by");
    if (fwdHost != null && fwdHost !== "") {
      return jsonResponse(request, 400, {
        error: "FORWARD_HOST_NOT_ACCEPTED",
        message: "Forwarded host/proto headers are not accepted",
      });
    }
    // Only CF-Connecting-IP is consulted for client IP; refuse spoofable client IP headers.
    const spoofIp =
      request.headers.get("x-forwarded-for") ||
      request.headers.get("x-real-ip") ||
      request.headers.get("true-client-ip") ||
      request.headers.get("x-client-ip") ||
      request.headers.get("fastly-client-ip") ||
      request.headers.get("fly-client-ip") ||
      request.headers.get("cloudfront-viewer-address") ||
      request.headers.get("do-connecting-ip") ||
      request.headers.get("x-appengine-user-ip") ||
      request.headers.get("x-azure-clientip") ||
      request.headers.get("x-azure-socketip");
    if (spoofIp != null && spoofIp !== "") {
      return jsonResponse(request, 400, {
        error: "CLIENT_IP_HEADER_NOT_ACCEPTED",
        message: "Client IP override headers are not accepted",
      });
    }
    const proxyConnection = request.headers.get("proxy-connection");
    if (proxyConnection != null && proxyConnection !== "") {
      return jsonResponse(request, 400, {
        error: "PROXY_CONNECTION_NOT_ACCEPTED",
        message: "Proxy-Connection is not accepted",
      });
    }
    // Refuse hop-by-hop Keep-Alive and Connection tokens that smuggle TE/Upgrade.
    const keepAlive = request.headers.get("keep-alive");
    if (keepAlive != null && keepAlive !== "") {
      return jsonResponse(request, 400, {
        error: "KEEP_ALIVE_NOT_ACCEPTED",
        message: "Keep-Alive request header is not accepted",
      });
    }
    const connectionHdr = request.headers.get("connection");
    if (connectionHdr != null && connectionHdr !== "") {
      if (connectionHdr.length > 128 || /[\u0000-\u001f\u007f]/.test(connectionHdr)) {
        return jsonResponse(request, 400, {
          error: "CONNECTION_HEADER_INVALID",
          message: "Connection header is invalid",
        });
      }
      const tokens = connectionHdr.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
      const blockedConn = new Set(["upgrade", "te", "transfer-encoding", "keep-alive", "http2-settings"]);
      if (tokens.some((t) => blockedConn.has(t))) {
        return jsonResponse(request, 400, {
          error: "CONNECTION_TOKEN_NOT_ACCEPTED",
          message: "Connection hop-by-hop tokens are not accepted",
        });
      }
    }
    // Clients must not inject distributed-tracing context as request authority.
    const traceCtx =
      request.headers.get("traceparent") ||
      request.headers.get("tracestate") ||
      request.headers.get("baggage") ||
      request.headers.get("b3") ||
      request.headers.get("X-B3-TraceId") ||
      request.headers.get("X-B3-SpanId") ||
      request.headers.get("X-B3-ParentSpanId") ||
      request.headers.get("X-B3-Sampled") ||
      request.headers.get("X-B3-Flags") ||
      request.headers.get("ot-tracer-traceid") ||
      request.headers.get("ot-tracer-spanid") ||
      request.headers.get("ot-tracer-sampled") ||
      request.headers.get("x-datadog-trace-id") ||
      request.headers.get("x-datadog-parent-id") ||
      request.headers.get("x-datadog-sampling-priority") ||
      request.headers.get("x-newrelic-id") ||
      request.headers.get("x-newrelic-transaction") ||
      request.headers.get("sentry-trace") ||
      request.headers.get("X-Sentry-Auth") ||
      request.headers.get("elastic-apm-traceparent") ||
      request.headers.get("elastic-apm-tracestate") ||
      request.headers.get("uber-trace-id") ||
      request.headers.get("uberctx-trace-id") ||
      request.headers.get("X-Scope-OrgID") ||
      request.headers.get("X-Honeycomb-Trace") ||
      request.headers.get("X-Lightstep-Trace-ID") ||
      request.headers.get("X-Lightstep-Span-ID") ||
      request.headers.get("sw8") ||
      request.headers.get("sw8-correlation") ||
      request.headers.get("x-ot-span-context") ||
      request.headers.get("grpc-trace-bin");
    if (traceCtx != null && traceCtx !== "") {
      return jsonResponse(request, 400, {
        error: "TRACE_CONTEXT_NOT_ACCEPTED",
        message: "Distributed tracing request headers are not accepted",
      });
    }
    // Refuse cloud-vendor request-id spoof headers (generic X-Request-Id remains length/charset validated below).
    const vendorRequestId =
      request.headers.get("X-Amzn-RequestId") ||
      request.headers.get("X-Amzn-Request-Id") ||
      request.headers.get("X-Amz-Request-Id") ||
      request.headers.get("X-Ms-Request-Id") ||
      request.headers.get("X-Ms-Client-Request-Id") ||
      request.headers.get("X-Google-Request-Id") ||
      request.headers.get("X-Cloud-Trace-Request-Id");
    if (vendorRequestId != null && vendorRequestId !== "") {
      return jsonResponse(request, 400, {
        error: "VENDOR_REQUEST_ID_NOT_ACCEPTED",
        message: "Cloud vendor request-id spoof headers are not accepted",
      });
    }
    const spoofHost =
      request.headers.get("x-original-host") ||
      request.headers.get("x-host") ||
      request.headers.get("forwarded-host");
    if (spoofHost != null && spoofHost !== "") {
      return jsonResponse(request, 400, {
        error: "HOST_SPOOF_NOT_ACCEPTED",
        message: "Host override headers are not accepted",
      });
    }
    for (const corrHdr of ["X-Request-Id", "X-Correlation-Id", "X-Correlation-ID"]) {
      const v = request.headers.get(corrHdr);
      if (v != null && v !== "") {
        if (v.length > 128 || !/^[A-Za-z0-9._:-]{1,128}$/.test(v)) {
          return jsonResponse(request, 400, {
            error: "CORRELATION_ID_INVALID",
            message: "Correlation/request id header is invalid",
          });
        }
      }
    }
    const acceptEnc = request.headers.get("Accept-Encoding");
    if (
      acceptEnc != null &&
      acceptEnc !== "" &&
      (acceptEnc.length > 128 || /[\u0000-\u001f\u007f]/.test(acceptEnc))
    ) {
      return jsonResponse(request, 400, {
        error: "ACCEPT_ENCODING_INVALID",
        message: "Accept-Encoding header is invalid",
      });
    }
    // API responses are UTF-8 only; refuse Accept-Charset negotiation.
    const acceptCharset = request.headers.get("Accept-Charset");
    if (acceptCharset != null && acceptCharset !== "") {
      return jsonResponse(request, 400, {
        error: "ACCEPT_CHARSET_NOT_ACCEPTED",
        message: "Accept-Charset is not accepted; responses are UTF-8",
      });
    }
    const priorityHdr = request.headers.get("Priority") || request.headers.get("HTTP2-Settings");
    if (priorityHdr != null && priorityHdr !== "") {
      return jsonResponse(request, 400, {
        error: "PRIORITY_HEADER_NOT_ACCEPTED",
        message: "Priority/HTTP2-Settings request headers are not accepted",
      });
    }
    // Bearer-only auth; CSRF token headers are not a substitute session signal.
    const csrfHdr =
      request.headers.get("X-CSRF-Token") ||
      request.headers.get("X-XSRF-TOKEN") ||
      request.headers.get("CSRF-Token");
    if (csrfHdr != null && csrfHdr !== "") {
      return jsonResponse(request, 400, {
        error: "CSRF_HEADER_NOT_ACCEPTED",
        message: "CSRF token headers are not accepted; use Authorization bearer",
      });
    }
    // Clients must not inject download/disposition/Expect-CT as request authority.
    const downloadSpoof =
      request.headers.get("Content-Disposition") ||
      request.headers.get("X-Content-Disposition") ||
      request.headers.get("X-Download-Options") ||
      request.headers.get("Expect-CT");
    if (downloadSpoof != null && downloadSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "DOWNLOAD_HEADER_NOT_ACCEPTED",
        message: "Download/disposition/Expect-CT request headers are not accepted",
      });
    }
    // Refuse client-injected browser security response headers used as request authority.
    const securityRespSpoof =
      request.headers.get("Strict-Transport-Security") ||
      request.headers.get("Public-Key-Pins") ||
      request.headers.get("Public-Key-Pins-Report-Only") ||
      request.headers.get("X-XSS-Protection") ||
      request.headers.get("X-Content-Type-Options") ||
      request.headers.get("X-Frame-Options") ||
      request.headers.get("X-Permitted-Cross-Domain-Policies") ||
      request.headers.get("Cross-Origin-Embedder-Policy") ||
      request.headers.get("Cross-Origin-Opener-Policy") ||
      request.headers.get("Cross-Origin-Resource-Policy") ||
      request.headers.get("Content-Security-Policy") ||
      request.headers.get("Content-Security-Policy-Report-Only");
    if (securityRespSpoof != null && securityRespSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "SECURITY_RESPONSE_HEADER_NOT_ACCEPTED",
        message: "Browser security response headers are not accepted on requests",
      });
    }
    // Refuse policy/cache response headers injected as request authority.
    const policyCacheSpoof =
      request.headers.get("Referrer-Policy") ||
      request.headers.get("Permissions-Policy") ||
      request.headers.get("Feature-Policy") ||
      request.headers.get("X-Robots-Tag") ||
      request.headers.get("Surrogate-Control") ||
      request.headers.get("CDN-Cache-Control") ||
      request.headers.get("Cloudflare-CDN-Cache-Control") ||
      request.headers.get("Age") ||
      request.headers.get("X-Cache") ||
      request.headers.get("X-Cache-Hits");
    if (policyCacheSpoof != null && policyCacheSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "POLICY_CACHE_HEADER_NOT_ACCEPTED",
        message: "Policy/cache response headers are not accepted on requests",
      });
    }
    // Refuse server fingerprint / stack disclosure headers injected as request authority.
    const fingerprintSpoof =
      request.headers.get("Server") ||
      request.headers.get("X-Powered-By") ||
      request.headers.get("X-AspNet-Version") ||
      request.headers.get("X-AspNetMvc-Version") ||
      request.headers.get("X-Generator") ||
      request.headers.get("X-Drupal-Cache") ||
      request.headers.get("X-Served-By") ||
      request.headers.get("X-Application-Context") ||
      request.headers.get("X-Varnish") ||
      request.headers.get("X-Backend-Server");
    if (fingerprintSpoof != null && fingerprintSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "FINGERPRINT_HEADER_NOT_ACCEPTED",
        message: "Server fingerprint headers are not accepted on requests",
      });
    }
    const fwdPrefix =
      request.headers.get("X-Forwarded-Prefix") ||
      request.headers.get("X-Forwarded-Path-Prefix");
    if (fwdPrefix != null && fwdPrefix !== "") {
      return jsonResponse(request, 400, {
        error: "FORWARD_PREFIX_NOT_ACCEPTED",
        message: "Forwarded path-prefix headers are not accepted",
      });
    }
    // Refuse platform/middleware subrequest spoof headers at the app edge.
    const middlewareSpoof =
      request.headers.get("X-Middleware-Subrequest") ||
      request.headers.get("X-Middleware-Invoke") ||
      request.headers.get("X-Nextjs-Data") ||
      request.headers.get("X-Vercel-Protection-Bypass") ||
      request.headers.get("X-Nuxt-Middleware");
    if (middlewareSpoof != null && middlewareSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "MIDDLEWARE_SPOOF_NOT_ACCEPTED",
        message: "Middleware/platform spoof headers are not accepted",
      });
    }
    // Refuse cloud-vendor trace/client spoof headers (not CF edge-injected CF-Ray/CF-Connecting-IP).
    const vendorTrace =
      request.headers.get("X-Amzn-Trace-Id") ||
      request.headers.get("X-Cloud-Trace-Context") ||
      request.headers.get("X-Azure-Ref") ||
      request.headers.get("X-Azure-ClientIP");
    if (vendorTrace != null && vendorTrace !== "") {
      return jsonResponse(request, 400, {
        error: "VENDOR_TRACE_NOT_ACCEPTED",
        message: "Cloud vendor trace/client headers are not accepted",
      });
    }
    const timingReq =
      request.headers.get("Timing-Allow-Origin") || request.headers.get("Server-Timing");
    if (timingReq != null && timingReq !== "") {
      return jsonResponse(request, 400, {
        error: "TIMING_HEADER_NOT_ACCEPTED",
        message: "Timing request headers are not accepted",
      });
    }
    const oac = request.headers.get("Origin-Agent-Cluster");
    if (oac != null && oac !== "") {
      return jsonResponse(request, 400, {
        error: "ORIGIN_AGENT_CLUSTER_NOT_ACCEPTED",
        message: "Origin-Agent-Cluster request header is not accepted",
      });
    }
    const secFetchUser = request.headers.get("Sec-Fetch-User");
    if (secFetchUser != null && secFetchUser !== "" && secFetchUser !== "?1") {
      return jsonResponse(request, 400, {
        error: "SEC_FETCH_USER_INVALID",
        message: "Sec-Fetch-User must be ?1 when present",
      });
    }
    const dntHdr = request.headers.get("DNT");
    if (dntHdr != null && dntHdr !== "" && !/^[01]$/.test(dntHdr)) {
      return jsonResponse(request, 400, {
        error: "DNT_INVALID",
        message: "DNT must be 0 or 1 when present",
      });
    }
    const gpcHdr = request.headers.get("Sec-GPC");
    if (gpcHdr != null && gpcHdr !== "" && gpcHdr !== "1") {
      return jsonResponse(request, 400, {
        error: "SEC_GPC_INVALID",
        message: "Sec-GPC must be 1 when present",
      });
    }
    const envoySpoof =
      request.headers.get("X-Envoy-External-Address") ||
      request.headers.get("X-Envoy-Original-Path") ||
      request.headers.get("X-Request-Start") ||
      request.headers.get("X-Runtime");
    if (envoySpoof != null && envoySpoof !== "") {
      return jsonResponse(request, 400, {
        error: "PROXY_RUNTIME_HEADER_NOT_ACCEPTED",
        message: "Proxy/runtime spoof headers are not accepted",
      });
    }
    const contentLocation = request.headers.get("Content-Location");
    if (contentLocation != null && contentLocation !== "") {
      return jsonResponse(request, 400, {
        error: "CONTENT_LOCATION_NOT_ACCEPTED",
        message: "Content-Location request header is not accepted",
      });
    }
    // HTTP Message Signatures / Digest not used at this edge.
    const digestHdr =
      request.headers.get("Digest") ||
      request.headers.get("Want-Digest") ||
      request.headers.get("Signature") ||
      request.headers.get("Signature-Input") ||
      request.headers.get("Content-Digest") ||
      request.headers.get("Repr-Digest");
    if (digestHdr != null && digestHdr !== "") {
      return jsonResponse(request, 400, {
        error: "DIGEST_SIGNATURE_NOT_ACCEPTED",
        message: "Digest/Signature request headers are not accepted",
      });
    }
    // Refuse debug/mock identity spoof headers (bearer-only).
    const debugSpoof =
      request.headers.get("X-Debug-Token") ||
      request.headers.get("X-Test-Bypass") ||
      request.headers.get("X-Mock-User") ||
      request.headers.get("X-User-Id") ||
      request.headers.get("X-Authenticated-User") ||
      request.headers.get("Remote-User") ||
      request.headers.get("X-Forwarded-User");
    if (debugSpoof != null && debugSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "IDENTITY_SPOOF_NOT_ACCEPTED",
        message: "Debug/identity spoof headers are not accepted",
      });
    }
    // Refuse deploy/env/release metadata spoof headers as request authority.
    const deployMetaSpoof =
      request.headers.get("X-Environment") ||
      request.headers.get("X-Env") ||
      request.headers.get("X-Deploy-Id") ||
      request.headers.get("X-Deployment-Id") ||
      request.headers.get("X-Build-Id") ||
      request.headers.get("X-Build-Number") ||
      request.headers.get("X-Git-Commit") ||
      request.headers.get("X-Git-Sha") ||
      request.headers.get("X-Commit-Sha") ||
      request.headers.get("X-Branch-Name") ||
      request.headers.get("X-Release-Version") ||
      request.headers.get("X-App-Version");
    if (deployMetaSpoof != null && deployMetaSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "DEPLOY_META_HEADER_NOT_ACCEPTED",
        message: "Deploy/env/release metadata headers are not accepted on requests",
      });
    }
    // Refuse backup/restore/migration spoof headers (provider restore remains NOT_CHECKED).
    const restoreMetaSpoof =
      request.headers.get("X-Restore-Token") ||
      request.headers.get("X-Backup-Id") ||
      request.headers.get("X-Snapshot-Id") ||
      request.headers.get("X-Migrate-Key") ||
      request.headers.get("X-Seed-Token") ||
      request.headers.get("X-Import-Token") ||
      request.headers.get("X-Export-Token") ||
      request.headers.get("X-Disaster-Recovery") ||
      request.headers.get("X-DR-Mode") ||
      request.headers.get("X-Provider-Restore");
    if (restoreMetaSpoof != null && restoreMetaSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "RESTORE_META_HEADER_NOT_ACCEPTED",
        message: "Backup/restore/migration spoof headers are not accepted",
      });
    }
    // Refuse IdP protocol spoof headers (real IdP remains NOT_CHECKED; bearer-only).
    const idpProtoSpoof =
      request.headers.get("X-IdP-Token") ||
      request.headers.get("X-OIDC-Token") ||
      request.headers.get("X-OIDC-Access-Token") ||
      request.headers.get("X-OAuth-Token") ||
      request.headers.get("X-OAuth-Access-Token") ||
      request.headers.get("X-SSO-Token") ||
      request.headers.get("X-SAML-Assertion") ||
      request.headers.get("X-SAML-Response") ||
      request.headers.get("X-OpenID-Connect") ||
      request.headers.get("X-Real-IdP");
    if (idpProtoSpoof != null && idpProtoSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "IDP_PROTO_HEADER_NOT_ACCEPTED",
        message: "IdP protocol spoof headers are not accepted; use Authorization bearer",
      });
    }
    // Refuse Worker/D1/database binding spoof headers (provider binding remains NOT_CHECKED).
    const d1BindingSpoof =
      request.headers.get("X-D1-Database") ||
      request.headers.get("X-D1-Binding") ||
      request.headers.get("X-SQLite-Path") ||
      request.headers.get("X-Database-Url") ||
      request.headers.get("X-Database-Id") ||
      request.headers.get("X-Worker-Binding") ||
      request.headers.get("X-CF-D1") ||
      request.headers.get("X-Life-Code-DB") ||
      request.headers.get("X-Provider-D1");
    if (d1BindingSpoof != null && d1BindingSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "D1_BINDING_HEADER_NOT_ACCEPTED",
        message: "Worker/D1 binding spoof headers are not accepted",
      });
    }
    // Refuse quota/billing/rate-limit response headers injected as request authority.
    const quotaBillingSpoof =
      request.headers.get("X-RateLimit-Limit") ||
      request.headers.get("X-RateLimit-Remaining") ||
      request.headers.get("X-RateLimit-Reset") ||
      request.headers.get("Retry-After") ||
      request.headers.get("X-Quota-Remaining") ||
      request.headers.get("X-Throttle-Wait") ||
      request.headers.get("X-Budget-Remaining") ||
      request.headers.get("X-Cost-Center") ||
      request.headers.get("X-Billing-Plan") ||
      request.headers.get("X-Commerce-Bypass");
    if (quotaBillingSpoof != null && quotaBillingSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "QUOTA_BILLING_HEADER_NOT_ACCEPTED",
        message: "Quota/billing/rate-limit spoof headers are not accepted on requests",
      });
    }
    // Refuse OpenAPI/contract/release-acceptance spoof headers as request authority.
    const contractSpoof =
      request.headers.get("X-OpenAPI-Version") ||
      request.headers.get("X-Schema-Version") ||
      request.headers.get("X-Contract-Id") ||
      request.headers.get("X-Spec-Hash") ||
      request.headers.get("X-Api-Contract") ||
      request.headers.get("X-L1-Accepted") ||
      request.headers.get("X-Release-Gate") ||
      request.headers.get("X-Release-Approved") ||
      request.headers.get("X-Go-Live") ||
      request.headers.get("X-Production-Ready");
    if (contractSpoof != null && contractSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "CONTRACT_RELEASE_HEADER_NOT_ACCEPTED",
        message: "OpenAPI/contract/release-acceptance spoof headers are not accepted",
      });
    }
    // Refuse audit/finding/verdict spoof headers (evidence gates remain local-only under HOLD).
    const auditVerdictSpoof =
      request.headers.get("X-Finding-Id") ||
      request.headers.get("X-Finding-Status") ||
      request.headers.get("X-Audit-Verdict") ||
      request.headers.get("X-Audit-Passed") ||
      request.headers.get("X-P0-Cleared") ||
      request.headers.get("X-P1-Cleared") ||
      request.headers.get("X-Blocker-Cleared") ||
      request.headers.get("X-Evidence-Complete") ||
      request.headers.get("X-Technical-Pass") ||
      request.headers.get("X-Verified-Current");
    if (auditVerdictSpoof != null && auditVerdictSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "AUDIT_VERDICT_HEADER_NOT_ACCEPTED",
        message: "Audit/finding/verdict spoof headers are not accepted",
      });
    }
    // Refuse product/method/demo inventory spoof headers (scope acceptance remains HOLD).
    const inventorySpoof =
      request.headers.get("X-Method-Accepted") ||
      request.headers.get("X-Method-Count") ||
      request.headers.get("X-Product-Accepted") ||
      request.headers.get("X-Screen-Accepted") ||
      request.headers.get("X-Report-Level-Accepted") ||
      request.headers.get("X-Demo-Passed") ||
      request.headers.get("X-Demo-Scenario") ||
      request.headers.get("X-Backlog-Cleared") ||
      request.headers.get("X-Inventory-Complete") ||
      request.headers.get("X-AF-Package-Done");
    if (inventorySpoof != null && inventorySpoof !== "") {
      return jsonResponse(request, 400, {
        error: "INVENTORY_SPOOF_HEADER_NOT_ACCEPTED",
        message: "Product/method/demo inventory spoof headers are not accepted",
      });
    }
    // Refuse BE/API package acceptance spoof (10 BE + 99 API remain open under HOLD).
    const beApiSpoof =
      request.headers.get("X-BE-Package-Done") ||
      request.headers.get("X-BE-P0-Cleared") ||
      request.headers.get("X-BE-Accepted") ||
      request.headers.get("X-API-Accepted") ||
      request.headers.get("X-API-Count-Done") ||
      request.headers.get("X-Level-1-Accepted") ||
      request.headers.get("X-OpenAPI-Slice-Done") ||
      request.headers.get("X-Decision-Approved") ||
      request.headers.get("X-AF-Accepted") ||
      request.headers.get("X-Backend-Ready");
    if (beApiSpoof != null && beApiSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "BE_API_SPOOF_HEADER_NOT_ACCEPTED",
        message: "BE/API package acceptance spoof headers are not accepted",
      });
    }
    // Refuse immutable-candidate / local-green spoof (candidate remains NOT_CHECKED under HOLD).
    const candidateSpoof =
      request.headers.get("X-Immutable-Candidate") ||
      request.headers.get("X-Candidate-SHA") ||
      request.headers.get("X-Candidate-Id") ||
      request.headers.get("X-Manifest-SHA") ||
      request.headers.get("X-Local-Green") ||
      request.headers.get("X-Local-Suite-Pass") ||
      request.headers.get("X-Tests-Mean-Go") ||
      request.headers.get("X-Dirty-Worktree-OK") ||
      request.headers.get("X-Founder-Signoff") ||
      request.headers.get("X-Assignees-Assigned");
    if (candidateSpoof != null && candidateSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "CANDIDATE_SPOOF_HEADER_NOT_ACCEPTED",
        message: "Immutable-candidate/local-green spoof headers are not accepted",
      });
    }
    // Refuse all-loop/remediation completion spoof (local ticks do not clear HOLD).
    const loopRemediationSpoof =
      request.headers.get("X-Loop-Tick-Done") ||
      request.headers.get("X-All-Loop-Complete") ||
      request.headers.get("X-Remediation-Complete") ||
      request.headers.get("X-Remediation-GO") ||
      request.headers.get("X-Backend-All-Done") ||
      request.headers.get("X-Agent-Loop-Pass") ||
      request.headers.get("X-Continuous-Hardening-Done") ||
      request.headers.get("X-Hold-Lifted") ||
      request.headers.get("X-Local-Equals-GO") ||
      request.headers.get("X-Suite-Clears-Hold");
    if (loopRemediationSpoof != null && loopRemediationSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "LOOP_REMEDIATION_SPOOF_NOT_ACCEPTED",
        message: "All-loop/remediation completion spoof headers are not accepted",
      });
    }
    // Refuse evidence/CI/board completion spoof (local receipts do not clear HOLD).
    const evidenceCiSpoof =
      request.headers.get("X-Evidence-SHA") ||
      request.headers.get("X-Evidence-Complete") ||
      request.headers.get("X-Board-Complete") ||
      request.headers.get("X-Board-GO") ||
      request.headers.get("X-CI-Green") ||
      request.headers.get("X-CI-Passed") ||
      request.headers.get("X-Recheck-Pass") ||
      request.headers.get("X-Inventory-Closed") ||
      request.headers.get("X-Maturity-Promoted") ||
      request.headers.get("X-Occurrence-Clears-Hold");
    if (evidenceCiSpoof != null && evidenceCiSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "EVIDENCE_CI_SPOOF_NOT_ACCEPTED",
        message: "Evidence/CI/board completion spoof headers are not accepted",
      });
    }
    // Refuse decision/acceptance spoof (pending Founder decisions do not clear HOLD).
    const decisionSpoof =
      request.headers.get("X-Decisions-Complete") ||
      request.headers.get("X-Decision-Ledger-Closed") ||
      request.headers.get("X-Pending-Approvals-Zero") ||
      request.headers.get("X-Acceptance-Pass") ||
      request.headers.get("X-Demo-Clears-Hold") ||
      request.headers.get("X-Tech-Lead-Decision") ||
      request.headers.get("X-Release-Gate-Pass") ||
      request.headers.get("X-Finding-Closed") ||
      request.headers.get("X-Gate-Count-Cleared") ||
      request.headers.get("X-Founder-Decisions-Done");
    if (decisionSpoof != null && decisionSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "DECISION_ACCEPTANCE_SPOOF_NOT_ACCEPTED",
        message: "Decision/acceptance spoof headers are not accepted",
      });
    }
    // Refuse maturity/lifecycle spoof (FPOS stage transitions remain HOLD).
    const maturitySpoof =
      request.headers.get("X-Lifecycle-Advanced") ||
      request.headers.get("X-Maturity-Level") ||
      request.headers.get("X-Stage-Transition") ||
      request.headers.get("X-FPOS-Cleared") ||
      request.headers.get("X-Ops-SLO-Met") ||
      request.headers.get("X-Incident-Closed-All") ||
      request.headers.get("X-DR-Verified") ||
      request.headers.get("X-Production-Ready-Claim") ||
      request.headers.get("X-Level-Bump") ||
      request.headers.get("X-Workspace-Lifecycle-Done");
    if (maturitySpoof != null && maturitySpoof !== "") {
      return jsonResponse(request, 400, {
        error: "MATURITY_LIFECYCLE_SPOOF_NOT_ACCEPTED",
        message: "Maturity/lifecycle spoof headers are not accepted",
      });
    }
    // Refuse worktree/git-identity spoof (dirty worktree does not clear HOLD).
    const worktreeSpoof =
      request.headers.get("X-Worktree-Clean") ||
      request.headers.get("X-Git-Clean") ||
      request.headers.get("X-Remote-Synced") ||
      request.headers.get("X-Branch-Protected-OK") ||
      request.headers.get("X-HEAD-Equals-Candidate") ||
      request.headers.get("X-Planning-SHA-Live") ||
      request.headers.get("X-Commit-Implies-GO") ||
      request.headers.get("X-Untracked-Ignored") ||
      request.headers.get("X-Force-Push-OK") ||
      request.headers.get("X-Detached-HEAD-OK");
    if (worktreeSpoof != null && worktreeSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "WORKTREE_GIT_SPOOF_NOT_ACCEPTED",
        message: "Worktree/git-identity spoof headers are not accepted",
      });
    }
    // Refuse content/UI/report spoof (69 screens / 9 report levels remain under HOLD).
    const contentSpoof =
      request.headers.get("X-UI-Screens-Done") ||
      request.headers.get("X-Content-Pack-Complete") ||
      request.headers.get("X-Report-Levels-Cleared") ||
      request.headers.get("X-Product-Catalog-GO") ||
      request.headers.get("X-Method-Source-Ready") ||
      request.headers.get("X-Demo-Scripts-Pass") ||
      request.headers.get("X-Fourteen-Section-Signed") ||
      request.headers.get("X-Screen-Count-Done") ||
      request.headers.get("X-Content-Review-Pass") ||
      request.headers.get("X-UI-E2E-Clears-Hold");
    if (contentSpoof != null && contentSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "CONTENT_UI_SPOOF_NOT_ACCEPTED",
        message: "Content/UI/report spoof headers are not accepted",
      });
    }
    // Refuse CI/CD cost-control spoof (budget/runner changes do not clear HOLD).
    const costSpoof =
      request.headers.get("X-Actions-Minutes-OK") ||
      request.headers.get("X-Cloudflare-Quota-OK") ||
      request.headers.get("X-CI-Cost-Cleared") ||
      request.headers.get("X-Spending-Limit-Raised") ||
      request.headers.get("X-Self-Hosted-Runner-OK") ||
      request.headers.get("X-Workflow-Disabled-OK") ||
      request.headers.get("X-Pages-Build-Budget-OK") ||
      request.headers.get("X-Required-Checks-Dropped") ||
      request.headers.get("X-Concurrency-Waiver") ||
      request.headers.get("X-Artifact-Retention-GO");
    if (costSpoof != null && costSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "CI_COST_SPOOF_NOT_ACCEPTED",
        message: "CI/CD cost-control spoof headers are not accepted",
      });
    }
    // Refuse ops/SLO/incident spoof (operations gates remain HOLD).
    const opsSpoof =
      request.headers.get("X-SLO-Green") ||
      request.headers.get("X-Ops-Board-Clear") ||
      request.headers.get("X-Incident-None") ||
      request.headers.get("X-Monitoring-Pass") ||
      request.headers.get("X-Backup-Verified-Local") ||
      request.headers.get("X-Rollback-Drill-Done") ||
      request.headers.get("X-Support-Queue-Empty") ||
      request.headers.get("X-Capacity-OK") ||
      request.headers.get("X-Evolution-Approved") ||
      request.headers.get("X-Ops-Clears-Hold");
    if (opsSpoof != null && opsSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "OPS_SLO_SPOOF_NOT_ACCEPTED",
        message: "Ops/SLO/incident spoof headers are not accepted",
      });
    }
    // Refuse domain/DNS spoof (custom domain / preview≠prod remains HOLD).
    const domainSpoof =
      request.headers.get("X-Domain-Live") ||
      request.headers.get("X-Custom-Domain-OK") ||
      request.headers.get("X-DNS-Propagated") ||
      request.headers.get("X-Preview-Is-Prod") ||
      request.headers.get("X-Hostname-Verified") ||
      request.headers.get("X-TLS-Cert-Live") ||
      request.headers.get("X-Apex-Routed") ||
      request.headers.get("X-CNAME-Verified") ||
      request.headers.get("X-Domain-Signoff") ||
      request.headers.get("X-Domain-Clears-Hold");
    if (domainSpoof != null && domainSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "DOMAIN_DNS_SPOOF_NOT_ACCEPTED",
        message: "Domain/DNS spoof headers are not accepted",
      });
    }
    // Refuse privacy/PII/deletion spoof (BE-08 provider restore remains NOT_CHECKED).
    const privacySpoof =
      request.headers.get("X-Privacy-Cleared") ||
      request.headers.get("X-PII-Scrubbed") ||
      request.headers.get("X-GDPR-Complete") ||
      request.headers.get("X-Deletion-Job-Done") ||
      request.headers.get("X-Erase-Subject-OK") ||
      request.headers.get("X-Right-To-Be-Forgotten") ||
      request.headers.get("X-Consent-All-Revoked") ||
      request.headers.get("X-Retention-Policy-Met") ||
      request.headers.get("X-Subject-Export-Done") ||
      request.headers.get("X-Privacy-Clears-Hold");
    if (privacySpoof != null && privacySpoof !== "") {
      return jsonResponse(request, 400, {
        error: "PRIVACY_DELETION_SPOOF_NOT_ACCEPTED",
        message: "Privacy/PII/deletion spoof headers are not accepted",
      });
    }
    // Refuse email/queue/cron spoof (BE-06 provider wiring remains NOT_CHECKED).
    const emailQueueSpoof =
      request.headers.get("X-Email-Delivered") ||
      request.headers.get("X-Mail-Provider-Live") ||
      request.headers.get("X-Queue-Consumer-Ready") ||
      request.headers.get("X-Cron-Wired") ||
      request.headers.get("X-Background-Jobs-GO") ||
      request.headers.get("X-Outbox-Drained-All") ||
      request.headers.get("X-Email-Ingress-OK") ||
      request.headers.get("X-SES-Verified") ||
      request.headers.get("X-SMTP-Clears-Hold") ||
      request.headers.get("X-Worker-Cron-Live");
    if (emailQueueSpoof != null && emailQueueSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "EMAIL_QUEUE_SPOOF_NOT_ACCEPTED",
        message: "Email/queue/cron spoof headers are not accepted",
      });
    }
    // Refuse secret/binding spoof (secret names ≠ valid secrets; values never accepted).
    const secretSpoof =
      request.headers.get("X-Secrets-Bound") ||
      request.headers.get("X-Secret-Store-Live") ||
      request.headers.get("X-Wrangler-Secret-OK") ||
      request.headers.get("X-Env-Vars-Complete") ||
      request.headers.get("X-Binding-Verified") ||
      request.headers.get("X-API-Keys-Injected") ||
      request.headers.get("X-Vault-Synced") ||
      request.headers.get("X-Secret-Scan-Pass") ||
      request.headers.get("X-Worker-Secrets-Ready") ||
      request.headers.get("X-Secrets-Clear-Hold");
    if (secretSpoof != null && secretSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "SECRET_BINDING_SPOOF_NOT_ACCEPTED",
        message: "Secret/binding spoof headers are not accepted",
      });
    }
    // Refuse method-portfolio spoof (62 methods / specialist review remain under HOLD).
    const methodSpoof =
      request.headers.get("X-Methods-Portfolio-Done") ||
      request.headers.get("X-Canonical-Methods-GO") ||
      request.headers.get("X-NUM23-Signed") ||
      request.headers.get("X-BAT-CUC-Signed") ||
      request.headers.get("X-Registry-Complete") ||
      request.headers.get("X-Provenance-Hash-Live") ||
      request.headers.get("X-Method-Reviewer-OK") ||
      request.headers.get("X-Sixty-Two-Methods-Done") ||
      request.headers.get("X-Formula-Run-Accepted") ||
      request.headers.get("X-Methods-Clear-Hold");
    if (methodSpoof != null && methodSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "METHOD_PORTFOLIO_SPOOF_NOT_ACCEPTED",
        message: "Method-portfolio spoof headers are not accepted",
      });
    }
    // Refuse migration/schema spoof (D1 rehearsal / candidate binding remain NOT_CHECKED).
    const migrationSpoof =
      request.headers.get("X-Migration-014-Done") ||
      request.headers.get("X-Schema-Applied") ||
      request.headers.get("X-D1-Migrations-Complete") ||
      request.headers.get("X-SQLite-Parity-OK") ||
      request.headers.get("X-DDL-Signed") ||
      request.headers.get("X-Migration-Rehearsal-Pass") ||
      request.headers.get("X-Schema-Drift-None") ||
      request.headers.get("X-Forward-Migration-GO") ||
      request.headers.get("X-Rollback-Migration-OK") ||
      request.headers.get("X-Migrations-Clear-Hold");
    if (migrationSpoof != null && migrationSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "MIGRATION_SCHEMA_SPOOF_NOT_ACCEPTED",
        message: "Migration/schema spoof headers are not accepted",
      });
    }
    // Refuse Level-1 vertical-slice spoof (25 API IDs / staging E2E remain under HOLD).
    const l1Spoof =
      request.headers.get("X-L1-Vertical-Done") ||
      request.headers.get("X-Twenty-Five-API-Pass") ||
      request.headers.get("X-E2E-Eight-Step-GO") ||
      request.headers.get("X-Fourteen-Section-Live") ||
      request.headers.get("X-Claim-Graph-Signed") ||
      request.headers.get("X-L1-SLA-Met") ||
      request.headers.get("X-Orchestrator-Provenance-OK") ||
      request.headers.get("X-Profile-Ingress-Done") ||
      request.headers.get("X-Report-Export-Accepted") ||
      request.headers.get("X-L1-Clears-Hold");
    if (l1Spoof != null && l1Spoof !== "") {
      return jsonResponse(request, 400, {
        error: "L1_VERTICAL_SPOOF_NOT_ACCEPTED",
        message: "Level-1 vertical-slice spoof headers are not accepted",
      });
    }
    // Refuse finding-ledger spoof (26 findings remain tracked by evidence scope under HOLD).
    const findingSpoof =
      request.headers.get("X-Findings-All-Closed") ||
      request.headers.get("X-P0-Findings-Zero") ||
      request.headers.get("X-P1-Findings-Cleared") ||
      request.headers.get("X-Twenty-Six-Findings-Done") ||
      request.headers.get("X-Evidence-Scope-Met") ||
      request.headers.get("X-Finding-Ledger-Empty") ||
      request.headers.get("X-Remediation-Findings-GO") ||
      request.headers.get("X-Severity-Downgraded-All") ||
      request.headers.get("X-Finding-Review-Pass") ||
      request.headers.get("X-Findings-Clear-Hold");
    if (findingSpoof != null && findingSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "FINDING_LEDGER_SPOOF_NOT_ACCEPTED",
        message: "Finding-ledger spoof headers are not accepted",
      });
    }
    // Refuse ownership/RACI spoof (assignees/reviewers remain null under HOLD).
    const ownershipSpoof =
      request.headers.get("X-Owner-Assigned") ||
      request.headers.get("X-RACI-Complete") ||
      request.headers.get("X-Tech-Lead-Named") ||
      request.headers.get("X-BE-Owners-Set") ||
      request.headers.get("X-P0-Owners-Filled") ||
      request.headers.get("X-Reviewer-Pool-Ready") ||
      request.headers.get("X-Ownership-Matrix-GO") ||
      request.headers.get("X-Null-Assignees-Cleared") ||
      request.headers.get("X-Package-Owners-Done") ||
      request.headers.get("X-Ownership-Clears-Hold");
    if (ownershipSpoof != null && ownershipSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "OWNERSHIP_RACI_SPOOF_NOT_ACCEPTED",
        message: "Ownership/RACI spoof headers are not accepted",
      });
    }
    // Refuse 12-release-gates spoof (gate matrix remains HOLD / BLOCKED).
    const gatesSpoof =
      request.headers.get("X-Twelve-Gates-Pass") ||
      request.headers.get("X-Release-Gates-Met") ||
      request.headers.get("X-All-Gates-Green") ||
      request.headers.get("X-Gate-Matrix-Complete") ||
      request.headers.get("X-Canary-Clears-Hold") ||
      request.headers.get("X-Blue-Green-Live") ||
      request.headers.get("X-Promotion-Path-OK") ||
      request.headers.get("X-Gate-Receipts-Done") ||
      request.headers.get("X-Hold-Gates-Satisfied") ||
      request.headers.get("X-Gates-Clear-Hold");
    if (gatesSpoof != null && gatesSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "RELEASE_GATES_SPOOF_NOT_ACCEPTED",
        message: "Release-gates matrix spoof headers are not accepted",
      });
    }
    // Refuse extended-API/commerce spoof (74 APIs + WAITING_PROVIDER remain under HOLD).
    const extendedSpoof =
      request.headers.get("X-Extended-APIs-Done") ||
      request.headers.get("X-Seventy-Four-API-Pass") ||
      request.headers.get("X-Wave-D-Complete") ||
      request.headers.get("X-Commerce-Provider-Live") ||
      request.headers.get("X-Waiting-Provider-Cleared") ||
      request.headers.get("X-BE10-Accepted") ||
      request.headers.get("X-Extended-Schema-GO") ||
      request.headers.get("X-Parallel-Prep-Done") ||
      request.headers.get("X-Commerce-Routes-Live") ||
      request.headers.get("X-Extended-Clears-Hold");
    if (extendedSpoof != null && extendedSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "EXTENDED_COMMERCE_SPOOF_NOT_ACCEPTED",
        message: "Extended-API/commerce spoof headers are not accepted",
      });
    }
    // Refuse abuse/WAF/bot spoof (edge abuse controls remain HOLD / local-only).
    const abuseSpoof =
      request.headers.get("X-Abuse-Cleared") ||
      request.headers.get("X-Bot-Score-OK") ||
      request.headers.get("X-WAF-Bypass-OK") ||
      request.headers.get("X-Captcha-Passed") ||
      request.headers.get("X-Attack-Mode-Off") ||
      request.headers.get("X-Rate-Limit-Waived") ||
      request.headers.get("X-Threat-Score-Zero") ||
      request.headers.get("X-CF-Bot-Verified") ||
      request.headers.get("X-Abuse-Shield-Live") ||
      request.headers.get("X-Abuse-Clears-Hold");
    if (abuseSpoof != null && abuseSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "ABUSE_WAF_SPOOF_NOT_ACCEPTED",
        message: "Abuse/WAF/bot spoof headers are not accepted",
      });
    }
    // Refuse R3 remaining-work / backlog-ledger spoof (316 backlog + AF packages remain open under HOLD).
    const backlogSpoof =
      request.headers.get("X-R3-Remaining-Zero") ||
      request.headers.get("X-316-Backlog-Accepted") ||
      request.headers.get("X-Acceptance-Mapped") ||
      request.headers.get("X-Requirement-Links-OK") ||
      request.headers.get("X-Unassigned-20-Cleared") ||
      request.headers.get("X-Work-Codes-Done") ||
      request.headers.get("X-Role-Assignment-Complete") ||
      request.headers.get("X-R3-Inventory-GO") ||
      request.headers.get("X-Backlog-Ledger-Clears-Hold");
    if (backlogSpoof != null && backlogSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "BACKLOG_LEDGER_SPOOF_NOT_ACCEPTED",
        message: "R3 remaining-work/backlog-ledger spoof headers are not accepted",
      });
    }
    // Refuse demo/product/screen/report portfolio spoof (12 demos / 28 products / 69 screens / 9 report levels remain under HOLD).
    const demoPortfolioSpoof =
      request.headers.get("X-12-Demo-Accepted") ||
      request.headers.get("X-28-Products-Done") ||
      request.headers.get("X-69-Screens-Signed") ||
      request.headers.get("X-9-Report-Levels-GO") ||
      request.headers.get("X-62-Methods-Portfolio-OK") ||
      request.headers.get("X-Scope-Acceptance-Complete") ||
      request.headers.get("X-Portfolio-Surface-Live") ||
      request.headers.get("X-Demo-Portfolio-Clears-Hold");
    if (demoPortfolioSpoof != null && demoPortfolioSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "DEMO_PORTFOLIO_SPOOF_NOT_ACCEPTED",
        message: "Demo/product/screen/report portfolio spoof headers are not accepted",
      });
    }
    // Refuse AF package-wave spoof (28 AF packages remain open under HOLD).
    const afPackageSpoof =
      request.headers.get("X-AF-28-Complete") ||
      request.headers.get("X-AF-Foundation-3-Done") ||
      request.headers.get("X-AF-Containment-5-Done") ||
      request.headers.get("X-AF-Auth-Data-8-Done") ||
      request.headers.get("X-AF-Report-UI-6-Done") ||
      request.headers.get("X-AF-Extended-6-Done") ||
      request.headers.get("X-AF-Wave-Signed") ||
      request.headers.get("X-AF-Package-Clears-Hold");
    if (afPackageSpoof != null && afPackageSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "AF_PACKAGE_SPOOF_NOT_ACCEPTED",
        message: "AF package-wave spoof headers are not accepted",
      });
    }
    // Refuse four-P0 backend closure spoof (BE-02/03/06/08 remain open under HOLD without assignees).
    const beP0Spoof =
      request.headers.get("X-BE02-Auth-Accepted") ||
      request.headers.get("X-BE03-RBAC-Accepted") ||
      request.headers.get("X-BE06-Jobs-Accepted") ||
      request.headers.get("X-BE08-Deletion-Accepted") ||
      request.headers.get("X-Four-P0-Cleared") ||
      request.headers.get("X-P0-Backend-Signed") ||
      request.headers.get("X-P0-Local-Equals-Done") ||
      request.headers.get("X-P0-Backend-Clears-Hold");
    if (beP0Spoof != null && beP0Spoof !== "") {
      return jsonResponse(request, 400, {
        error: "BE_P0_SPOOF_NOT_ACCEPTED",
        message: "Four-P0 backend closure spoof headers are not accepted",
      });
    }
    // Refuse Level-1 OpenAPI contract spoof (25 API + vertical slice remain under HOLD on Worker/D1).
    const openApiL1Spoof =
      request.headers.get("X-25-OpenAPI-Accepted") ||
      request.headers.get("X-L1-Contract-Signed") ||
      request.headers.get("X-Profile-Ingest-Done") ||
      request.headers.get("X-Formula-Run-Accepted") ||
      request.headers.get("X-14-Report-Accepted") ||
      request.headers.get("X-Version-Edit-Accepted") ||
      request.headers.get("X-Export-Restore-Accepted") ||
      request.headers.get("X-L1-Contract-Clears-Hold");
    if (openApiL1Spoof != null && openApiL1Spoof !== "") {
      return jsonResponse(request, 400, {
        error: "OPENAPI_L1_SPOOF_NOT_ACCEPTED",
        message: "Level-1 OpenAPI contract spoof headers are not accepted",
      });
    }
    // Refuse pending Founder decision/sign-off spoof (39/53 decisions remain open under HOLD).
    const pendingSignoffSpoof =
      request.headers.get("X-39-Decisions-Cleared") ||
      request.headers.get("X-53-Decisions-Approved") ||
      request.headers.get("X-Pending-39-Zero") ||
      request.headers.get("X-Founder-Queue-Empty") ||
      request.headers.get("X-Signoff-Ledger-Closed") ||
      request.headers.get("X-Decision-Quota-Met") ||
      request.headers.get("X-Approval-Backlog-Done") ||
      request.headers.get("X-Pending-Signoff-Clears-Hold");
    if (pendingSignoffSpoof != null && pendingSignoffSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "PENDING_SIGNOFF_SPOOF_NOT_ACCEPTED",
        message: "Pending Founder decision/sign-off spoof headers are not accepted",
      });
    }
    // Refuse 12-release-gate matrix spoof (12 production gates remain unreconciled under HOLD).
    const release12Spoof =
      request.headers.get("X-12-Release-Gates-Pass") ||
      request.headers.get("X-Release-Gate-Count-OK") ||
      request.headers.get("X-Production-Gates-Reconciled") ||
      request.headers.get("X-Gate-Evidence-Bound") ||
      request.headers.get("X-Hold-Equals-GO") ||
      request.headers.get("X-Twelve-Release-Signed") ||
      request.headers.get("X-Release-Matrix-Live") ||
      request.headers.get("X-12-Gates-Clear-Hold");
    if (release12Spoof != null && release12Spoof !== "") {
      return jsonResponse(request, 400, {
        error: "RELEASE12_SPOOF_NOT_ACCEPTED",
        message: "Twelve-release-gate matrix spoof headers are not accepted",
      });
    }
    // Refuse six-commerce-API provider spoof (6 WAITING_PROVIDER routes remain under HOLD).
    const commerce6Spoof =
      request.headers.get("X-6-Commerce-APIs-Live") ||
      request.headers.get("X-Commerce-Six-Cleared") ||
      request.headers.get("X-93-Local-Implies-99") ||
      request.headers.get("X-Provider-Six-Ready") ||
      request.headers.get("X-Billing-Webhook-GO") ||
      request.headers.get("X-Checkout-Provider-OK") ||
      request.headers.get("X-Subscription-Live") ||
      request.headers.get("X-Six-Commerce-Clears-Hold");
    if (commerce6Spoof != null && commerce6Spoof !== "") {
      return jsonResponse(request, 400, {
        error: "COMMERCE6_SPOOF_NOT_ACCEPTED",
        message: "Six-commerce-API provider spoof headers are not accepted",
      });
    }
    // Refuse 167-requirement-link remapping spoof (traceability gaps remain under HOLD).
    const reqlinkSpoof =
      request.headers.get("X-167-Req-Links-Done") ||
      request.headers.get("X-Traceability-Matrix-Complete") ||
      request.headers.get("X-Backlog-Req-Mapped") ||
      request.headers.get("X-Acceptance-Criteria-Bound") ||
      request.headers.get("X-Work-Code-Req-OK") ||
      request.headers.get("X-Trace-Links-Signed") ||
      request.headers.get("X-Req-Gap-Zero") ||
      request.headers.get("X-167-Links-Clear-Hold");
    if (reqlinkSpoof != null && reqlinkSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "REQLINK_SPOOF_NOT_ACCEPTED",
        message: "Requirement-link remapping spoof headers are not accepted",
      });
    }
    // Refuse 20-unassigned-proposal assignment spoof (integration proposals remain unowned under HOLD).
    const proposalSpoof =
      request.headers.get("X-20-Proposals-Assigned") ||
      request.headers.get("X-Integration-Proposals-Done") ||
      request.headers.get("X-Proposal-Owners-Filled") ||
      request.headers.get("X-Unassigned-Queue-Empty") ||
      request.headers.get("X-Proposal-RACI-Complete") ||
      request.headers.get("X-20-Integrations-Signed") ||
      request.headers.get("X-Proposal-Handed-Off") ||
      request.headers.get("X-20-Proposals-Clear-Hold");
    if (proposalSpoof != null && proposalSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "PROPOSAL_SPOOF_NOT_ACCEPTED",
        message: "Unassigned-proposal assignment spoof headers are not accepted",
      });
    }
    // Refuse six-P1 backend closure spoof (BE-01/04/05/07/09/10 remain open under HOLD).
    const beP1Spoof =
      request.headers.get("X-Six-P1-Cleared") ||
      request.headers.get("X-BE01-Migration-Accepted") ||
      request.headers.get("X-BE04-Validation-Accepted") ||
      request.headers.get("X-BE05-Method-Accepted") ||
      request.headers.get("X-BE07-Report-Accepted") ||
      request.headers.get("X-BE09-Health-Accepted") ||
      request.headers.get("X-BE10-Extended-Accepted") ||
      request.headers.get("X-P1-Backend-Clears-Hold");
    if (beP1Spoof != null && beP1Spoof !== "") {
      return jsonResponse(request, 400, {
        error: "BE_P1_SPOOF_NOT_ACCEPTED",
        message: "Six-P1 backend closure spoof headers are not accepted",
      });
    }
    // Refuse 62-method portfolio acceptance spoof (method sources remain under HOLD).
    const method62Spoof =
      request.headers.get("X-62-Methods-Accepted") ||
      request.headers.get("X-Method-Catalog-Signed") ||
      request.headers.get("X-Canonical-62-Done") ||
      request.headers.get("X-Method-Scope-Complete") ||
      request.headers.get("X-Formula-Sources-Bound") ||
      request.headers.get("X-Method-Reviewer-Pass") ||
      request.headers.get("X-Portfolio-62-Live") ||
      request.headers.get("X-62-Methods-Clear-Hold");
    if (method62Spoof != null && method62Spoof !== "") {
      return jsonResponse(request, 400, {
        error: "METHOD62_SPOOF_NOT_ACCEPTED",
        message: "Sixty-two-method portfolio spoof headers are not accepted",
      });
    }
    // Refuse product/screen/report-surface spoof (28 products / 69 screens / 9 report levels remain under HOLD).
    const surfaceSpoof =
      request.headers.get("X-28-Products-Accepted") ||
      request.headers.get("X-69-Screens-Accepted") ||
      request.headers.get("X-9-Report-Levels-Accepted") ||
      request.headers.get("X-Product-UI-Signed") ||
      request.headers.get("X-Screen-Map-Complete") ||
      request.headers.get("X-Report-Tier-Bound") ||
      request.headers.get("X-Surface-Acceptance-Done") ||
      request.headers.get("X-Product-Surface-Clears-Hold");
    if (surfaceSpoof != null && surfaceSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "SURFACE_SPOOF_NOT_ACCEPTED",
        message: "Product/screen/report-surface spoof headers are not accepted",
      });
    }
    const saveData = request.headers.get("Save-Data");
    if (saveData != null && saveData !== "" && !/^(on|off)$/i.test(saveData)) {
      return jsonResponse(request, 400, {
        error: "SAVE_DATA_INVALID",
        message: "Save-Data must be on or off when present",
      });
    }
    const clearSite = request.headers.get("Clear-Site-Data");
    if (clearSite != null && clearSite !== "") {
      return jsonResponse(request, 400, {
        error: "CLEAR_SITE_DATA_NOT_ACCEPTED",
        message: "Clear-Site-Data request header is not accepted",
      });
    }
    for (const prefer of ["Sec-CH-Prefers-Color-Scheme", "Sec-CH-Prefers-Reduced-Motion", "Sec-CH-Prefers-Contrast"]) {
      const v = request.headers.get(prefer);
      if (v != null && v !== "" && (v.length > 64 || /[\u0000-\u001f\u007f]/.test(v))) {
        return jsonResponse(request, 400, {
          error: "CLIENT_PREF_HINT_INVALID",
          message: "Client preference hint header is invalid",
        });
      }
    }
    // CF-Connecting-IP remains the sole client IP source; refuse cluster client-IP spoof labels.
    const clusterIp =
      request.headers.get("X-Cluster-Client-Ip") || request.headers.get("X-Cluster-Client-IP");
    if (clusterIp != null && clusterIp !== "") {
      return jsonResponse(request, 400, {
        error: "CLIENT_IP_HEADER_NOT_ACCEPTED",
        message: "Client IP override headers are not accepted",
      });
    }
    // Refuse TLS early data on mutating methods (0-RTT replay surface).
    const earlyData = request.headers.get("early-data");
    if (
      earlyData != null &&
      earlyData !== "" &&
      (request.method === "POST" || request.method === "DELETE" || request.method === "PUT" || request.method === "PATCH")
    ) {
      return jsonResponse(request, 425, {
        error: "EARLY_DATA_NOT_ACCEPTED",
        message: "Early data is not accepted on mutating requests",
      });
    }
    const wsKey =
      request.headers.get("sec-websocket-key") ||
      request.headers.get("sec-websocket-version") ||
      request.headers.get("sec-websocket-extensions") ||
      request.headers.get("sec-websocket-protocol") ||
      request.headers.get("sec-websocket-accept");
    if (wsKey != null && wsKey !== "") {
      return jsonResponse(request, 400, {
        error: "WEBSOCKET_NOT_ACCEPTED",
        message: "WebSocket headers are not accepted",
      });
    }
    const authRaw = request.headers.get("Authorization");
    if (authRaw != null && authRaw !== "") {
      if (authRaw.length > 512 || /[\u0000-\u001f\u007f]/.test(authRaw) || (authRaw.match(/\bBearer\b/gi) || []).length > 1) {
        return jsonResponse(request, 400, {
          error: "AUTH_HEADER_INVALID",
          message: "Authorization header is invalid",
        });
      }
    }
    const idemKey = request.headers.get("Idempotency-Key");
    if (idemKey != null && idemKey !== "") {
      if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") {
        return jsonResponse(request, 400, {
          error: "IDEMPOTENCY_KEY_NOT_ACCEPTED",
          message: "Idempotency-Key is not accepted on safe methods",
        });
      }
      if (idemKey.length > 128 || !/^[A-Za-z0-9._~-]{1,128}$/.test(idemKey)) {
        return jsonResponse(request, 400, {
          error: "IDEMPOTENCY_KEY_INVALID",
          message: "Idempotency-Key must be 1..128 unreserved token chars",
        });
      }
    }
    const cacheControlReq = request.headers.get("Cache-Control");
    if (
      cacheControlReq != null &&
      cacheControlReq !== "" &&
      /only-if-cached/i.test(cacheControlReq) &&
      (request.method === "POST" || request.method === "DELETE" || request.method === "PUT" || request.method === "PATCH")
    ) {
      return jsonResponse(request, 400, {
        error: "CACHE_DIRECTIVE_NOT_ACCEPTED",
        message: "only-if-cached is not accepted on mutating requests",
      });
    }
    const opsTokenHdr = request.headers.get("X-Ops-Token");
    if (opsTokenHdr != null && opsTokenHdr !== "") {
      if (opsTokenHdr.length > 256 || /[\u0000-\u001f\u007f]/.test(opsTokenHdr)) {
        return jsonResponse(request, 400, {
          error: "OPS_TOKEN_HEADER_INVALID",
          message: "X-Ops-Token header is invalid",
        });
      }
    }
    const workerIdHdr = request.headers.get("X-Worker-Id");
    if (workerIdHdr != null && workerIdHdr !== "") {
      if (workerIdHdr.length > 64 || !/^[A-Za-z0-9._:-]{1,64}$/.test(workerIdHdr)) {
        return jsonResponse(request, 400, {
          error: "WORKER_ID_HEADER_INVALID",
          message: "X-Worker-Id header is invalid",
        });
      }
    }
    const drainHdr = request.headers.get("X-Drain-Jobs");
    if (drainHdr != null && drainHdr !== "") {
      if (!/^(1|true|yes)$/i.test(drainHdr)) {
        return jsonResponse(request, 400, {
          error: "DRAIN_HEADER_INVALID",
          message: "X-Drain-Jobs must be 1, true, or yes",
        });
      }
    }
    // Reject control chars only; oversized If-Match is ignored by route handlers (→ 428 when required).
    const ifMatch = request.headers.get("If-Match");
    if (ifMatch != null && ifMatch !== "" && /[\u0000-\u001f\u007f]/.test(ifMatch)) {
      return jsonResponse(request, 400, {
        error: "IF_MATCH_INVALID",
        message: "If-Match header is invalid",
      });
    }
    const ifNoneMatch = request.headers.get("If-None-Match");
    if (ifNoneMatch != null && ifNoneMatch !== "" && /[\u0000-\u001f\u007f]/.test(ifNoneMatch)) {
      return jsonResponse(request, 400, {
        error: "IF_NONE_MATCH_INVALID",
        message: "If-None-Match header is invalid",
      });
    }
    const purpose =
      request.headers.get("purpose") ||
      request.headers.get("sec-purpose") ||
      request.headers.get("x-moz") ||
      request.headers.get("x-purpose");
    if (
      purpose != null &&
      /prefetch/i.test(purpose) &&
      (request.method === "POST" || request.method === "DELETE" || request.method === "PUT" || request.method === "PATCH")
    ) {
      return jsonResponse(request, 400, {
        error: "PREFETCH_NOT_ACCEPTED",
        message: "Prefetch is not accepted on mutating requests",
      });
    }
    const uaHdr = request.headers.get("User-Agent");
    if (uaHdr != null && uaHdr !== "" && (uaHdr.length > 512 || /[\u0000-\u001f\u007f]/.test(uaHdr))) {
      return jsonResponse(request, 400, {
        error: "USER_AGENT_INVALID",
        message: "User-Agent header is invalid",
      });
    }
    const acceptLang = request.headers.get("Accept-Language");
    if (
      acceptLang != null &&
      acceptLang !== "" &&
      (acceptLang.length > 256 || /[\u0000-\u001f\u007f]/.test(acceptLang))
    ) {
      return jsonResponse(request, 400, {
        error: "ACCEPT_LANGUAGE_INVALID",
        message: "Accept-Language header is invalid",
      });
    }
    const acceptHdr = request.headers.get("Accept");
    if (acceptHdr != null && acceptHdr !== "" && (acceptHdr.length > 512 || /[\u0000-\u001f\u007f]/.test(acceptHdr))) {
      return jsonResponse(request, 400, {
        error: "ACCEPT_INVALID",
        message: "Accept header is invalid",
      });
    }
    // JSON-default API: refuse HTML/XML-only Accept on /health and mutating methods.
    // Report GET may still negotiate text/html (see export/report Accept tests).
    if (acceptHdr != null && acceptHdr !== "") {
      const lower = acceptHdr.toLowerCase();
      const wantsDocument =
        /\btext\/html\b/.test(lower) ||
        /\bapplication\/xhtml\+xml\b/.test(lower) ||
        /\btext\/xml\b/.test(lower) ||
        /\bapplication\/xml\b/.test(lower);
      const wantsJson = /\bapplication\/json\b/.test(lower) || /\*\/\*/.test(lower);
      const mutating = ["POST", "PUT", "PATCH", "DELETE"].includes(request.method);
      const healthPath = new URL(request.url).pathname === "/health";
      if (wantsDocument && !wantsJson && (mutating || healthPath)) {
        return jsonResponse(request, 406, {
          error: "ACCEPT_NOT_ACCEPTABLE",
          message: "Only application/json responses are available",
        });
      }
    }
    const contentTypeHdr = request.headers.get("Content-Type");
    if (contentTypeHdr != null && contentTypeHdr !== "") {
      if (contentTypeHdr.length > 128 || /[\u0000-\u001f\u007f]/.test(contentTypeHdr) || contentTypeHdr.includes(",")) {
        return jsonResponse(request, 400, {
          error: "CONTENT_TYPE_INVALID",
          message: "Content-Type header is invalid",
        });
      }
      const charsetMatch = /;\s*charset\s*=\s*([^;]+)/i.exec(contentTypeHdr);
      if (charsetMatch) {
        const charset = charsetMatch[1].trim().replace(/^["']|["']$/g, "").toLowerCase();
        if (charset && charset !== "utf-8" && charset !== "utf8") {
          return jsonResponse(request, 415, {
            error: "CHARSET_NOT_ACCEPTED",
            message: "Only UTF-8 charset is accepted",
          });
        }
      }
    }
    const extraMethodSpoof =
      request.headers.get("X-Original-Method") || request.headers.get("X-Override-Method");
    if (extraMethodSpoof != null && extraMethodSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "METHOD_OVERRIDE_NOT_ACCEPTED",
        message: "HTTP method override headers are not accepted",
      });
    }
    const amzSpoof =
      request.headers.get("X-Amz-Security-Token") ||
      request.headers.get("X-Amz-Credential") ||
      request.headers.get("X-Amz-Date") ||
      request.headers.get("X-Amz-Content-Sha256");
    if (amzSpoof != null && amzSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "CLOUD_AUTH_SPOOF_NOT_ACCEPTED",
        message: "Cloud auth spoof headers are not accepted",
      });
    }
    const cloudIdSpoof =
      request.headers.get("X-Goog-IAP-JWT-Assertion") ||
      request.headers.get("X-Goog-Authenticated-User-Email") ||
      request.headers.get("X-Goog-Authenticated-User-Id") ||
      request.headers.get("X-MS-Client-Principal") ||
      request.headers.get("X-MS-Client-Principal-Name") ||
      request.headers.get("X-MS-Client-Principal-ID") ||
      request.headers.get("X-Firebase-AppCheck") ||
      request.headers.get("X-Firebase-Auth");
    if (cloudIdSpoof != null && cloudIdSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "CLOUD_IDENTITY_SPOOF_NOT_ACCEPTED",
        message: "Cloud identity spoof headers are not accepted",
      });
    }
    // Refuse BaaS/gateway role/JWT spoof headers (Hasura/Supabase/Apollo/Netlify Identity).
    const baasSpoof =
      request.headers.get("X-Hasura-Admin-Secret") ||
      request.headers.get("X-Hasura-Role") ||
      request.headers.get("X-Hasura-User-Id") ||
      request.headers.get("X-Supabase-Auth") ||
      request.headers.get("X-Supabase-Api-Key") ||
      request.headers.get("apikey") ||
      request.headers.get("X-Apollo-Operation-Name") ||
      request.headers.get("apollo-require-preflight") ||
      request.headers.get("X-Netlify-Identity") ||
      request.headers.get("X-NF-Client-Connection-IP");
    if (baasSpoof != null && baasSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "BAAS_GATEWAY_SPOOF_NOT_ACCEPTED",
        message: "BaaS/gateway spoof headers are not accepted",
      });
    }
    // Refuse third-party IdP / edge-access assertion spoof (Clerk/Auth0/Okta/Cognito/CF Access).
    const idpEdgeSpoof =
      request.headers.get("X-Clerk-Auth-Token") ||
      request.headers.get("X-Clerk-Session-Id") ||
      request.headers.get("X-Auth0-Token") ||
      request.headers.get("X-Okta-User") ||
      request.headers.get("X-Amzn-Oidc-Data") ||
      request.headers.get("X-Amzn-Oidc-Identity") ||
      request.headers.get("X-Amzn-Oidc-Accesstoken") ||
      request.headers.get("Cf-Access-Jwt-Assertion") ||
      request.headers.get("Cf-Access-Authenticated-User-Email") ||
      request.headers.get("Stripe-Signature");
    if (idpEdgeSpoof != null && idpEdgeSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "IDP_EDGE_SPOOF_NOT_ACCEPTED",
        message: "Third-party IdP/edge assertion spoof headers are not accepted",
      });
    }
    // Refuse inbound webhook signature/delivery spoof headers (no provider webhook ingress under HOLD).
    const webhookSpoof =
      request.headers.get("X-Hub-Signature") ||
      request.headers.get("X-Hub-Signature-256") ||
      request.headers.get("X-GitHub-Delivery") ||
      request.headers.get("X-GitHub-Event") ||
      request.headers.get("X-GitHub-Hook-ID") ||
      request.headers.get("X-Slack-Signature") ||
      request.headers.get("X-Slack-Request-Timestamp") ||
      request.headers.get("X-Twilio-Signature") ||
      request.headers.get("X-Shopify-Hmac-Sha256") ||
      request.headers.get("X-Shopify-Shop-Domain") ||
      request.headers.get("X-SendGrid-Signature") ||
      request.headers.get("X-Mailgun-Signature") ||
      request.headers.get("X-Webhook-Signature") ||
      request.headers.get("X-Webhook-Id") ||
      request.headers.get("svix-id") ||
      request.headers.get("svix-timestamp") ||
      request.headers.get("svix-signature") ||
      request.headers.get("Paddle-Signature") ||
      request.headers.get("Paypal-Transmission-Id") ||
      request.headers.get("Paypal-Transmission-Sig") ||
      request.headers.get("X-Paypal-Transmission-Id") ||
      request.headers.get("X-Discord-Signature") ||
      request.headers.get("X-Telegram-Bot-Api-Secret-Token") ||
      request.headers.get("X-Zapier-Signature") ||
      request.headers.get("X-Hookdeck-Signature");
    if (webhookSpoof != null && webhookSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "WEBHOOK_SPOOF_NOT_ACCEPTED",
        message: "Inbound webhook signature/delivery spoof headers are not accepted",
      });
    }
    // Bearer-only: refuse alternate API-key / access-token header auth channels.
    const altAuth =
      request.headers.get("X-Api-Key") ||
      request.headers.get("Api-Key") ||
      request.headers.get("X-Auth-Token") ||
      request.headers.get("X-Access-Token") ||
      request.headers.get("Access-Token") ||
      request.headers.get("X-Session-Token") ||
      request.headers.get("X-Admin-Token") ||
      request.headers.get("X-Service-Key") ||
      request.headers.get("X-Internal-Token") ||
      request.headers.get("X-Service-Token");
    if (altAuth != null && altAuth !== "") {
      return jsonResponse(request, 400, {
        error: "ALT_AUTH_HEADER_NOT_ACCEPTED",
        message: "API key/access-token headers are not accepted; use Authorization bearer",
      });
    }
    const proxyAuthenticate = request.headers.get("Proxy-Authenticate");
    if (proxyAuthenticate != null && proxyAuthenticate !== "") {
      return jsonResponse(request, 400, {
        error: "PROXY_AUTHENTICATE_NOT_ACCEPTED",
        message: "Proxy-Authenticate request header is not accepted",
      });
    }
    const linkHdr = request.headers.get("Link");
    if (linkHdr != null && linkHdr !== "") {
      return jsonResponse(request, 400, {
        error: "LINK_HEADER_NOT_ACCEPTED",
        message: "Link request header is not accepted",
      });
    }
    const webdavDest =
      request.headers.get("Destination") || request.headers.get("Overwrite") || request.headers.get("Depth");
    if (webdavDest != null && webdavDest !== "") {
      return jsonResponse(request, 400, {
        error: "WEBDAV_HEADER_NOT_ACCEPTED",
        message: "WebDAV request headers are not accepted",
      });
    }
    const refererHdr = request.headers.get("Referer");
    if (refererHdr != null && refererHdr !== "" && (refererHdr.length > 2048 || /[\u0000-\u001f\u007f]/.test(refererHdr))) {
      return jsonResponse(request, 400, {
        error: "REFERER_INVALID",
        message: "Referer header is invalid",
      });
    }
    const secFetchModeRaw = request.headers.get("Sec-Fetch-Mode");
    if (secFetchModeRaw != null && secFetchModeRaw !== "") {
      const secFetchMode = secFetchModeRaw.toLowerCase();
      if (secFetchMode === "websocket") {
        return jsonResponse(request, 400, {
          error: "WEBSOCKET_NOT_ACCEPTED",
          message: "WebSocket fetch mode is not accepted",
        });
      }
      const allowedFetchModes = new Set(["cors", "navigate", "same-origin", "no-cors"]);
      if (!allowedFetchModes.has(secFetchMode)) {
        return jsonResponse(request, 400, {
          error: "SEC_FETCH_MODE_INVALID",
          message: "Sec-Fetch-Mode value is not accepted",
        });
      }
    }
    const acceptDatetime = request.headers.get("Accept-Datetime") || request.headers.get("A-IM");
    if (acceptDatetime != null && acceptDatetime !== "") {
      return jsonResponse(request, 400, {
        error: "NEGOTIATION_HEADER_NOT_ACCEPTED",
        message: "Accept-Datetime/A-IM request headers are not accepted",
      });
    }
    const moreIpSpoof =
      request.headers.get("X-Original-Forwarded-For") ||
      request.headers.get("Forwarded-For") ||
      request.headers.get("X-Proxy-User-Ip") ||
      request.headers.get("X-Proxy-User-IP");
    if (moreIpSpoof != null && moreIpSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "CLIENT_IP_HEADER_NOT_ACCEPTED",
        message: "Client IP override headers are not accepted",
      });
    }
    const tlsSpoof =
      request.headers.get("X-Forwarded-Ssl") ||
      request.headers.get("Front-End-Https") ||
      request.headers.get("X-Forwarded-Https") ||
      request.headers.get("X-Url-Scheme");
    if (tlsSpoof != null && tlsSpoof !== "") {
      return jsonResponse(request, 400, {
        error: "TLS_SPOOF_NOT_ACCEPTED",
        message: "TLS/scheme spoof headers are not accepted",
      });
    }
    // Cross-site mutating requests must present an allowed Origin (bearer CORS clients).
    const secFetchSiteMutating = (request.headers.get("Sec-Fetch-Site") || "").toLowerCase();
    if (
      secFetchSiteMutating === "cross-site" &&
      (request.method === "POST" || request.method === "DELETE" || request.method === "PUT" || request.method === "PATCH")
    ) {
      const crossOrigin = request.headers.get("Origin");
      if (!crossOrigin || !isOriginAllowed(crossOrigin)) {
        return jsonResponse(request, 403, {
          error: "CROSS_SITE_ORIGIN_REQUIRED",
          message: "Cross-site mutating requests require an allowed Origin",
          release_status: "HOLD",
        });
      }
    }
    // Inspect the raw request-target path (before URL normalization collapses ../).
    const rawTarget = String(request.url || "").replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, "");
    const rawPathOnly = rawTarget.split(/[?#]/)[0] || "";
    const pathSegments = rawPathOnly.split("/").filter((s) => s.length > 0);
    if (
      rawPathOnly.length > 512 ||
      rawPathOnly.includes("\0") ||
      rawPathOnly.includes("\\") ||
      pathSegments.length > 32 ||
      pathSegments.some((s) => s.length > 128) ||
      /^[a-z][a-z0-9+.-]*:/i.test(rawPathOnly) ||
      /[^\u0021-\u007e]/.test(rawPathOnly) ||
      /%(?![0-9A-Fa-f]{2})/.test(rawPathOnly) ||
      /%(?:[8-9a-fA-F][0-9a-fA-F])/i.test(rawPathOnly) ||
      /%00/i.test(rawPathOnly) ||
      /%5c/i.test(rawPathOnly) ||
      /\/{2,}/.test(rawPathOnly) ||
      /(^|\/)\.\.(\/|$)/.test(rawPathOnly) ||
      /(^|\/)\.(\/|$)/.test(rawPathOnly) ||
      /%2e%2e/i.test(rawPathOnly) ||
      /%2e(?:%2f|\/)/i.test(rawPathOnly) ||
      /%2f%2f/i.test(rawPathOnly)
    ) {
      return jsonResponse(request, 400, {
        error: "INVALID_PATH",
        message: "Request path is invalid",
      });
    }
    const rawQuery = rawTarget.includes("?") ? rawTarget.slice(rawTarget.indexOf("?") + 1).split("#")[0] : "";
    if (
      rawQuery.length > 2048 ||
      rawQuery.includes("\0") ||
      /%00/i.test(rawQuery) ||
      rawQuery.includes("?") ||
      /%(?![0-9A-Fa-f]{2})/.test(rawQuery) ||
      /%(?:[8-9a-fA-F][0-9a-fA-F])/i.test(rawQuery) ||
      /[^\u0021-\u007e]/.test(rawQuery) ||
      /[\u0000-\u001f\u007f]/.test(rawQuery)
    ) {
      return jsonResponse(request, 400, {
        error: "INVALID_QUERY",
        message: "Request query is invalid",
      });
    }
    if (rawQuery) {
      const qPairs = rawQuery.split("&").filter((p) => p.length > 0);
      const keyCounts = new Map();
      if (
        qPairs.length > 64 ||
        qPairs.some((p) => {
          if (p.length > 512) return true;
          const eq = p.indexOf("=");
          const key = eq === -1 ? p : p.slice(0, eq);
          if (key.length === 0 || key.length > 128) return true;
          const n = (keyCounts.get(key) || 0) + 1;
          keyCounts.set(key, n);
          return n > 8;
        })
      ) {
        return jsonResponse(request, 400, {
          error: "INVALID_QUERY",
          message: "Request query exceeds parameter limits",
        });
      }
    }
    const rawFragment = rawTarget.includes("#") ? rawTarget.slice(rawTarget.indexOf("#") + 1) : "";
    if (
      rawFragment.length > 256 ||
      rawFragment.includes("\0") ||
      /%00/i.test(rawFragment) ||
      /[\u0000-\u001f\u007f]/.test(rawFragment)
    ) {
      return jsonResponse(request, 400, {
        error: "INVALID_FRAGMENT",
        message: "Request fragment is invalid",
      });
    }
    const fwdMethod =
      request.headers.get("X-Forwarded-Method") ||
      request.headers.get("X-Forwarded-Http-Method") ||
      request.headers.get("X-HTTP-Method");
    // X-HTTP-Method-Override / x-method-override already refused earlier; keep method-spoof family closed.
    if (fwdMethod != null && fwdMethod !== "") {
      return jsonResponse(request, 400, {
        error: "METHOD_OVERRIDE_NOT_ACCEPTED",
        message: "HTTP method override headers are not accepted",
      });
    }
    const url = new URL(request.url);
    const hostPresent = request.headers.get("Host");
    if (hostPresent != null && hostPresent !== "") {
      const expectedHost = url.host;
      if (hostPresent.toLowerCase() !== expectedHost.toLowerCase()) {
        return jsonResponse(request, 400, {
          error: "HOST_MISMATCH",
          message: "Host header does not match request URL host",
        });
      }
    }
    const db = env?.LIFE_CODE_DB;

    if (["POST", "PUT", "PATCH"].includes(request.method) && !url.pathname.startsWith("/api/v2") && url.pathname !== "/methods") {
      const declared = Number(request.headers.get("Content-Length") || "0");
      if (Number.isFinite(declared) && declared > MAX_JSON_BODY_BYTES) {
        return jsonResponse(request, 413, { error: "PAYLOAD_TOO_LARGE", message: "JSON body exceeds 256KiB" });
      }
      const ct = (request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
      const forbiddenCt = new Set([
        "text/html",
        "application/xml",
        "text/xml",
        "multipart/form-data",
        "application/x-www-form-urlencoded",
      ]);
      if (ct && forbiddenCt.has(ct)) {
        return jsonResponse(request, 415, {
          error: "UNSUPPORTED_MEDIA_TYPE",
          message: "Content-Type must be application/json",
        });
      }
    }

    if ((request.method === "GET" || request.method === "HEAD") && url.pathname === "/health") {
      const healthRes = jsonResponse(request, 200, {
        ok: true,
        service: "life-code-api",
        version: "1",
        release_status: "HOLD",
        release_gate: "BLOCKED",
        hold_gate: "ACTIVE",
        local_suite_implies_go: false,
        audit_gate: "BLOCKED",
        inventory_gate: "BLOCKED",
        be_gate: "BLOCKED",
        api_gate: "BLOCKED",
        candidate_gate: "BLOCKED",
        evidence_gate: "BLOCKED",
        decision_gate: "BLOCKED",
        maturity_gate: "BLOCKED",
        worktree_gate: "BLOCKED",
        content_gate: "BLOCKED",
        cost_gate: "BLOCKED",
        ops_gate: "BLOCKED",
        domain_gate: "BLOCKED",
        privacy_gate: "BLOCKED",
        email_gate: "BLOCKED",
        secret_gate: "BLOCKED",
        method_gate: "BLOCKED",
        migration_gate: "BLOCKED",
        l1_gate: "BLOCKED",
        finding_gate: "BLOCKED",
        ownership_gate: "BLOCKED",
        gates_gate: "BLOCKED",
        extended_gate: "BLOCKED",
        abuse_gate: "BLOCKED",
        backlog_gate: "BLOCKED",
        demo_gate: "BLOCKED",
        af_gate: "BLOCKED",
        p0_gate: "BLOCKED",
        openapi_gate: "BLOCKED",
        signoff_gate: "BLOCKED",
        release12_gate: "BLOCKED",
        commerce6_gate: "BLOCKED",
        reqlink_gate: "BLOCKED",
        proposal_gate: "BLOCKED",
        p1_gate: "BLOCKED",
        method62_gate: "BLOCKED",
        surface_gate: "BLOCKED",
        local_evidence_implies_go: false,
        provider_staging: "NOT_CHECKED",
        provider_gate: "BLOCKED",
        staging_gate: "BLOCKED",
        restore_gate: "BLOCKED",
        idp_gate: "BLOCKED",
        d1_gate: "BLOCKED",
        commerce_status: "WAITING_PROVIDER",
        commerce_gate: "BLOCKED",
        assignee_gate: "BLOCKED",
        reviewer_gate: "BLOCKED",
        founder_gate: "BLOCKED",
        immutable_gate: "BLOCKED",
        assignees: null,
        reviewers: null,
        founder_signoff: "NOT_CHECKED",
        immutable_candidate: "NOT_CHECKED",
        gates: {
          release_gate: "BLOCKED",
          hold_gate: "ACTIVE",
          local_suite_implies_go: false,
          audit_gate: "BLOCKED",
          inventory_gate: "BLOCKED",
          be_gate: "BLOCKED",
          api_gate: "BLOCKED",
          candidate_gate: "BLOCKED",
          evidence_gate: "BLOCKED",
          decision_gate: "BLOCKED",
          maturity_gate: "BLOCKED",
          worktree_gate: "BLOCKED",
          content_gate: "BLOCKED",
          cost_gate: "BLOCKED",
          ops_gate: "BLOCKED",
          domain_gate: "BLOCKED",
          privacy_gate: "BLOCKED",
          email_gate: "BLOCKED",
          secret_gate: "BLOCKED",
          method_gate: "BLOCKED",
          migration_gate: "BLOCKED",
          l1_gate: "BLOCKED",
          finding_gate: "BLOCKED",
          ownership_gate: "BLOCKED",
          gates_gate: "BLOCKED",
          extended_gate: "BLOCKED",
          abuse_gate: "BLOCKED",
          backlog_gate: "BLOCKED",
          demo_gate: "BLOCKED",
          af_gate: "BLOCKED",
          p0_gate: "BLOCKED",
          openapi_gate: "BLOCKED",
          signoff_gate: "BLOCKED",
          release12_gate: "BLOCKED",
          commerce6_gate: "BLOCKED",
          reqlink_gate: "BLOCKED",
          proposal_gate: "BLOCKED",
          p1_gate: "BLOCKED",
          method62_gate: "BLOCKED",
          surface_gate: "BLOCKED",
          local_evidence_implies_go: false,
          worker_d1_provider: "NOT_CHECKED",
          d1_gate: "BLOCKED",
          real_idp: "NOT_CHECKED",
          idp_gate: "BLOCKED",
          staging: "NOT_CHECKED",
          staging_gate: "BLOCKED",
          provider_restore: "NOT_CHECKED",
          restore_gate: "BLOCKED",
          commerce_waiting_provider: "WAITING_PROVIDER",
          commerce_gate: "BLOCKED",
          immutable_candidate: "NOT_CHECKED",
          founder_signoff: "NOT_CHECKED",
        },
      });
      if (request.method === "HEAD") {
        return new Response(null, { status: healthRes.status, headers: healthRes.headers });
      }
      return healthRes;
    }

    // Global Authorization check (closes NEW-AUD-01):
    // If an Authorization header is supplied anywhere and is invalid/expired/revoked,
    // reject immediately across all routes with 401 Unauthorized.
    if (request.headers.has("Authorization")) {
      const auth = await authenticateRequest(request, db);
      if (!auth.authenticated) {
        return auth.errorResponse;
      }
    }

    // Mount API v2 Complete Level 1 Vertical Slice (AF-13, closes NEW-AUD-02 & V2-AUD-03)
    if (url.pathname.startsWith("/api/v2") || url.pathname === "/methods") {
      const auth = await authenticateRequest(request, db);
      try {
        return await handleV2Request(request, env, auth, {
          corsHeaders,
          readJsonBody,
          jsonResponse,
          rateLimitHit,
          requestIp,
        });
      } catch (e) {
        if (e?.status === 413 || e?.code === "PAYLOAD_TOO_LARGE") {
          return jsonResponse(request, 413, {
            error: "PAYLOAD_TOO_LARGE",
            message: "JSON body exceeds 256KiB",
          });
        }
        if (e?.status === 400 || e?.code === "INVALID_JSON") {
          return jsonResponse(request, 400, {
            error: "INVALID_JSON",
            message: "Request body is not valid JSON",
          });
        }
        throw e;
      }
    }

    if ((request.method === "GET" || request.method === "HEAD") && url.pathname === "/api/v1/me") {
      if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
      const auth = await authenticateRequest(request, db);
      if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
      const session = auth.session;
      const sessionUserId = session.user_id;

      const meRate = await rateLimitHit(db, `me:${sessionUserId}`, 120, 60);
      if (meRate) return rateLimitedResponse(request, meRate);
      try {
        await db
          .prepare("UPDATE user_sessions SET last_seen_at = ? WHERE id = ?")
          .bind(new Date().toISOString(), session.id)
          .run();

        const profile = await db
          .prepare("SELECT * FROM user_profiles WHERE id = ?")
          .bind(sessionUserId)
          .first();
        if (!profile) return jsonResponse(request, 404, { error: "Profile not found" });
        const latestResult = await db
          .prepare(
            `SELECT id, generated_at, life_code_index, adjusted_life_code_index, data_coverage, status,
             risk_score, wealth_score, mission_signal, normalized_lci
             FROM life_code_results WHERE user_id = ? ORDER BY generated_at DESC LIMIT 1`
          )
          .bind(sessionUserId)
          .first();
        const meRes = jsonResponse(request, 200, {
          profile: profileView(profile),
          completeness: profileCompleteness(profile),
          latest_result: lifeCodeResultSummary(latestResult),
          session: sessionView(session, session.id),
        });
        if (request.method === "HEAD") {
          return new Response(null, { status: meRes.status, headers: meRes.headers });
        }
        return meRes;
      } catch (e) {
        return jsonResponse(request, 500, { error: "Internal error", release_status: "HOLD" });
      }
    }

    if ((request.method === "GET" || request.method === "HEAD") && url.pathname === "/api/v1/sessions") {
      if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
      const auth = await authenticateRequest(request, db);
      if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
      const session = auth.session;

      const sessionsRate = await rateLimitHit(db, `sessions:${session.user_id}`, 60, 60);
      if (sessionsRate) return rateLimitedResponse(request, sessionsRate);
      try {
        const rows = await db
          .prepare(
            "SELECT id, session_token, created_at, expires_at, last_seen_at, revoked_at, device_label, ip_address, user_agent FROM user_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50"
          )
          .bind(session.user_id)
          .all();

        const sessionsRes = jsonResponse(request, 200, {
          current_session_id: session.id,
          sessions: (rows.results || []).map((row) => sessionView(row, session.id)),
        });
        if (request.method === "HEAD") {
          return new Response(null, { status: sessionsRes.status, headers: sessionsRes.headers });
        }
        return sessionsRes;
      } catch (e) {
        return jsonResponse(request, 500, { error: "Internal error", release_status: "HOLD" });
      }
    }

    if (request.method === "GET" && url.pathname === "/api/v1/account/audit-logs") {
      if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
      const auth = await authenticateRequest(request, db);
      if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
      const session = auth.session;

      const auditRate = await rateLimitHit(db, `audit_logs:${session.user_id}`, 40, 60);
      if (auditRate) return rateLimitedResponse(request, auditRate);

      let limit;
      try {
        limit = parseBoundedInt(url.searchParams.get("limit"), { field: "limit", min: 1, max: 100, fallback: 20 });
      } catch (e) {
        return invalidParamResponse(request, "limit", e);
      }
      try {
        const rows = await db
          .prepare(
            "SELECT id, action, details_json, ip_address, user_agent, created_at FROM account_audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?"
          )
          .bind(session.user_id, limit)
          .all();
        const logs = (rows.results || []).map((row) => ({
          id: row.id,
          action: typeof row.action === "string" ? row.action.slice(0, 64) : null,
          details: projectAuditDetails(row.details_json),
          ip_address: typeof row.ip_address === "string" ? row.ip_address.slice(0, 64) : null,
          user_agent: typeof row.user_agent === "string" ? row.user_agent.slice(0, 200) : null,
          created_at: row.created_at || null,
        }));

        return jsonResponse(request, 200, { logs });
      } catch (e) {
        return jsonResponse(request, 500, { error: "Internal error", release_status: "HOLD" });
      }
    }

    if (request.method === "GET" && url.pathname === "/api/v1/results") {
      if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
      const auth = await authenticateRequest(request, db);
      if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
      const session = auth.session;

      const resultsRate = await rateLimitHit(db, `results:${session.user_id}`, 60, 60);
      if (resultsRate) return rateLimitedResponse(request, resultsRate);

      let limit;
      let offset;
      try {
        limit = parseBoundedInt(url.searchParams.get("limit"), { field: "limit", min: 1, max: 100, fallback: 20 });
        offset = parseBoundedInt(url.searchParams.get("offset"), { field: "offset", min: 0, max: 100000, fallback: 0 });
      } catch (e) {
        return invalidParamResponse(request, "pagination", e);
      }
      try {
        const countRow = await db
          .prepare("SELECT COUNT(*) as cnt FROM life_code_results WHERE user_id = ?")
          .bind(session.user_id)
          .first();
        const total = countRow?.cnt || 0;
        const rows = await db
          .prepare(
            `SELECT id, generated_at, life_code_index, adjusted_life_code_index, data_coverage, status,
             risk_score, wealth_score, mission_signal, normalized_lci
             FROM life_code_results WHERE user_id = ? ORDER BY generated_at DESC LIMIT ? OFFSET ?`
          )
          .bind(session.user_id, limit, offset)
          .all();
        return jsonResponse(request, 200, {
          total,
          limit,
          offset,
          results: (rows.results || []).map((r) => lifeCodeResultSummary(r)),
        });
      } catch (e) {
        return jsonResponse(request, 500, { error: "Internal error", release_status: "HOLD" });
      }
    }

    if (request.method === "GET" && url.pathname === "/api/v1/ops/summary") {
      if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
      const auth = monitorAuthorized(request, env);
      if (!auth.ok) return jsonResponse(request, auth.status, { error: auth.error });

      try {
        let windowMinutes;
        try {
          windowMinutes = parseBoundedInt(url.searchParams.get("window_minutes"), {
            field: "window_minutes",
            min: 1,
            max: 60,
            fallback: 10,
          });
        } catch (e) {
          return invalidParamResponse(request, "window_minutes", e);
        }
        const summary = await computeOpsSummary(db, env, windowMinutes);
        return jsonResponse(request, 200, { ...summary, release_status: "HOLD" });
      } catch (e) {
        return jsonResponse(request, 500, { error: "Internal error", release_status: "HOLD" });
      }
    }

    if (request.method === "POST" && url.pathname === "/api/v1/ops/alert-check") {
      if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
      const auth = monitorAuthorized(request, env);
      if (!auth.ok) return jsonResponse(request, auth.status, { error: auth.error });

      try {
        const payload = await readJsonBody(request);
        const unknownAlert = rejectUnknownKeys(payload, new Set(["window_minutes", "dry_run"]));
        if (unknownAlert) return jsonResponse(request, 400, { error: unknownAlert });
        let windowMinutes;
        try {
          windowMinutes = parseBoundedInt(payload.window_minutes, {
            field: "window_minutes",
            min: 1,
            max: 60,
            fallback: 10,
          });
        } catch (e) {
          return invalidParamResponse(request, "window_minutes", e);
        }
        if (payload.dry_run != null && typeof payload.dry_run !== "boolean") {
          return jsonResponse(request, 400, { error: "dry_run must be a boolean" });
        }
        const dryRun = payload.dry_run === true;
        const summary = await computeOpsSummary(db, env, windowMinutes);

        if (dryRun) {
          return jsonResponse(request, 200, {
            ok: true,
            dry_run: true,
            summary,
            release_status: "HOLD",
          });
        }

        const dispatch = projectAlertDispatch(await sendAlertWebhookIfNeeded(db, env, summary));
        return jsonResponse(request, 200, {
          ok: true,
          summary,
          dispatch,
          release_status: "HOLD",
        });
      } catch (e) {
        return jsonResponse(request, 500, { error: "Internal error", release_status: "HOLD" });
      }
    }

    if (request.method === "GET" && url.pathname.startsWith("/api/v1/profile/")) {
      if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
      const auth = await authenticateRequest(request, db);
      if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
      const targetUserId = url.pathname.split("/").pop();
      if (!isUserIdPath(targetUserId)) {
        return jsonResponse(request, 400, { error: "user_id invalid" });
      }
      if (auth.session.user_id !== targetUserId) {
        return jsonResponse(request, 403, { error: "Forbidden: profile access restricted" });
      }
      try {
        const profile = await db.prepare("SELECT * FROM user_profiles WHERE id = ?").bind(targetUserId).first();
        if (!profile) return jsonResponse(request, 404, { error: "Profile not found" });
        const latest = await db
          .prepare(
            `SELECT id, generated_at, life_code_index, adjusted_life_code_index, data_coverage, status,
             risk_score, wealth_score, mission_signal, normalized_lci
             FROM life_code_results WHERE user_id = ? ORDER BY generated_at DESC LIMIT 1`
          )
          .bind(targetUserId)
          .first();
        return jsonResponse(request, 200, {
          profile: profileView(profile),
          latest_result: lifeCodeResultSummary(latest),
        });
      } catch (e) {
        return jsonResponse(request, 500, { error: "Internal error", release_status: "HOLD" });
      }
    }

    if (request.method !== "POST") {
      if (request.method === "PUT" || request.method === "PATCH") {
        return jsonResponse(
          request,
          405,
          {
            error: "METHOD_NOT_ALLOWED",
            message: "PUT/PATCH are not supported on v1 routes",
            release_status: "HOLD",
          },
          { Allow: "GET, HEAD, POST, DELETE, OPTIONS" }
        );
      }
      return jsonResponse(request, 404, { error: "Not found" });
    }

    try {
      const payload = await readJsonBody(request);

      // Isolated Legacy endpoints (AF-04 — Closes LC-AUD-03)
      if (url.pathname === "/api/v1/lci") {
        if (env?.ENABLE_EXPERIMENTAL_LEGACY !== "true") {
          return jsonResponse(request, 422, {
            error: "LEGACY_METHOD_DISABLED",
            message: "Legacy LCI endpoint is disabled",
          });
        }
        const unknownLci = rejectUnknownKeys(payload, new Set(["layers"]));
        if (unknownLci) return jsonResponse(request, 400, { error: unknownLci });
        const layers = payload.layers ?? [];
        if (!Array.isArray(layers) || layers.length > 32) {
          return jsonResponse(request, 400, { error: "layers must be an array of at most 32 items" });
        }
        for (const layer of layers) {
          if (layer == null || typeof layer !== "object" || Array.isArray(layer)) {
            return jsonResponse(request, 400, { error: "each layer must be a plain object" });
          }
        }
        return jsonResponse(request, 200, projectLciResponse(computeLci(layers)));
      }

      if (url.pathname === "/api/v1/timeline") {
        if (env?.ENABLE_EXPERIMENTAL_LEGACY !== "true") {
          return jsonResponse(request, 422, {
            error: "LEGACY_METHOD_DISABLED",
            message: "Legacy timeline endpoint is disabled",
          });
        }
        const unknownTimeline = rejectUnknownKeys(payload, new Set(["calibration_seed"]));
        if (unknownTimeline) return jsonResponse(request, 400, { error: unknownTimeline });
        let calibrationSeed;
        try {
          calibrationSeed = parseBoundedInt(payload.calibration_seed, {
            field: "calibration_seed",
            min: 0,
            max: 1_000_000,
            fallback: 11,
          });
        } catch (e) {
          return invalidParamResponse(request, "calibration_seed", e);
        }
        return jsonResponse(request, 200, projectTimelineResponse(buildTimeline({ calibrationSeed })));
      }

      if (url.pathname === "/api/v1/session/start") {
        if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
        const unknownStart = rejectUnknownKeys(
          payload,
          new Set([
            "user_id",
            "nickname",
            "name",
            "avatar_url",
            "locale",
            "notification_prefs",
            "profile_metadata",
            "birth_date",
            "birth_time",
            "birth_place",
            "gender",
            "current_location",
            "device_label",
          ])
        );
        if (unknownStart) return jsonResponse(request, 400, { error: unknownStart });

        const auth = await authenticateRequest(request, db);
        if (request.headers.has("Authorization") && !auth.authenticated) {
          return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
        }
        if (auth.authenticated && payload.user_id && payload.user_id !== auth.session.user_id) {
          return jsonResponse(request, 403, { error: "User ID mismatch" });
        }
        if (payload.user_id != null && payload.user_id !== "") {
          if (typeof payload.user_id !== "string") {
            return jsonResponse(request, 400, { error: "user_id must be a string" });
          }
          if (!/^[a-zA-Z0-9_-]{8,64}$/.test(payload.user_id)) {
            return jsonResponse(request, 400, { error: "user_id must be 8–64 id characters" });
          }
        }

        const startRate = await rateLimitHit(db, `session_start:${requestIp(request)}`, 15, 60);
        if (startRate) return rateLimitedResponse(request, startRate);

        const userId = auth.authenticated ? auth.session.user_id : (payload.user_id || generateId());
        const now = new Date().toISOString();
        const expiresAt = sessionExpiryIso();
        const sessionId = generateId();
        const rawSessionToken = generateSessionToken();
        const tokenHash = await hashSessionToken(rawSessionToken);

        if (payload.nickname != null && typeof payload.nickname !== "string") {
          return jsonResponse(request, 400, { error: "nickname must be a string" });
        }
        if (typeof payload.nickname === "string" && /[\u0000-\u001f\u007f]/.test(payload.nickname)) {
          return jsonResponse(request, 400, { error: "nickname contains control characters" });
        }
        const nickname = payload.nickname ? payload.nickname.trim().slice(0, 120) : null;
        let sessionName;
        let avatarUrl;
        let locale;
        let notificationPrefs = {};
        let profileMetadata = {};
        let birthDate;
        let birthTime;
        let birthPlace;
        let gender;
        let currentLocation;
        try {
          sessionName = validatePersonName(payload.name, { field: "name", required: true });
          avatarUrl = validateAvatarUrl(payload.avatar_url);
          locale = validateLocale(payload.locale);
          notificationPrefs = validateNotificationPrefsStrict(payload.notification_prefs) || {};
          profileMetadata = sanitizeProfileMetadata(payload.profile_metadata || {});
          birthDate = validateBirthDateOptional(payload.birth_date);
          birthTime = validateBirthTimeOptional(payload.birth_time);
          birthPlace = validateLocationField(payload.birth_place, "birth_place");
          gender = validateGender(payload.gender);
          currentLocation = validateLocationField(payload.current_location, "current_location");
        } catch (e) {
          return invalidParamResponse(request, "profile", e);
        }
        const ipAddress = requestIp(request);
        const userAgent = requestUserAgent(request);
        if (payload.device_label != null && typeof payload.device_label !== "string") {
          return jsonResponse(request, 400, { error: "device_label must be a string" });
        }
        if (typeof payload.device_label === "string" && /[\u0000-\u001f\u007f]/.test(payload.device_label)) {
          return jsonResponse(request, 400, { error: "device_label contains control characters" });
        }
        const deviceLabel = payload.device_label
          ? payload.device_label.trim().slice(0, 120)
          : (userAgent ? userAgent.slice(0, 120) : "Unknown device");
        if (!deviceLabel) {
          return jsonResponse(request, 400, { error: "device_label required" });
        }

        // Preserve profile data; do not overwrite birth fields if already present (closes LC-AUD-13)
        const current = await db
          .prepare("SELECT * FROM user_profiles WHERE id = ? LIMIT 1")
          .bind(userId)
          .first();

        if (current) {
          const mergedMetadata = {
            ...parseProfileMetadataJson(current.profile_metadata_json),
            ...profileMetadata,
          };
          const resolvedNickname = nickname !== null ? nickname : current.nickname;
          const resolvedAvatarUrl = avatarUrl !== undefined ? avatarUrl : current.avatar_url;
          const resolvedLocale = locale !== undefined ? locale : (current.locale || "vi-VN");
          const mergedNotificationPrefs = {
            ...parseNotificationPrefsJson(current.notification_prefs_json),
            ...notificationPrefs,
          };
          const resolvedBirthDate = birthDate !== undefined ? birthDate : current.birth_date;
          const resolvedBirthTime = birthTime !== undefined ? birthTime : current.birth_time;
          const resolvedBirthPlace = birthPlace !== undefined ? birthPlace : current.birth_place;
          const resolvedGender = gender !== undefined ? gender : current.gender;
          const resolvedLocation = currentLocation !== undefined ? currentLocation : current.current_location;

          await db
            .prepare(
              `UPDATE user_profiles
               SET full_name = ?, nickname = ?, avatar_url = ?, locale = ?, notification_prefs_json = ?, profile_metadata_json = ?, birth_date = ?, birth_time = ?, birth_place = ?, gender = ?, current_location = ?, updated_at = ?
               WHERE id = ?`
            )
            .bind(
              sessionName || current.full_name || "",
              resolvedNickname,
              resolvedAvatarUrl,
              resolvedLocale,
              JSON.stringify(mergedNotificationPrefs),
              JSON.stringify(mergedMetadata),
              resolvedBirthDate,
              resolvedBirthTime,
              resolvedBirthPlace,
              resolvedGender,
              resolvedLocation,
              now,
              userId
            )
            .run();
        } else {
          await db
            .prepare(
              `INSERT INTO user_profiles (id, full_name, nickname, avatar_url, locale, notification_prefs_json, profile_metadata_json, birth_date, birth_time, birth_place, gender, current_location, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              userId,
              sessionName,
              nickname,
              avatarUrl || null,
              locale || "vi-VN",
              JSON.stringify(notificationPrefs),
              JSON.stringify(profileMetadata),
              birthDate ?? null,
              birthTime ?? null,
              birthPlace ?? null,
              gender ?? null,
              currentLocation ?? null,
              now,
              now
            )
            .run();
        }

        // Store SHA-256 token digest only (closes LC-AUD-01)
        await db
          .prepare(
            `INSERT INTO user_sessions (id, user_id, session_token, device_label, ip_address, user_agent, created_at, expires_at, last_seen_at, revoked_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`
          )
          .bind(sessionId, userId, tokenHash, deviceLabel, ipAddress, userAgent, now, expiresAt, now)
          .run();

        await auditLog(db, request, userId, "session_start", {
          session_id: sessionId,
          device_label: deviceLabel,
        });

        return jsonResponse(request, 200, {
          ok: true,
          user_id: userId,
          session_id: sessionId,
          session_token: rawSessionToken,
          expires_at: expiresAt,
        });
      }

      if (url.pathname === "/api/v1/profile/update") {
        if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
        const unknownProfile = rejectUnknownKeys(
          payload,
          new Set([
            "full_name",
            "nickname",
            "avatar_url",
            "locale",
            "notification_prefs",
            "profile_metadata",
            "birth_date",
            "birth_time",
            "birth_place",
            "gender",
            "current_location",
          ])
        );
        if (unknownProfile) return jsonResponse(request, 400, { error: unknownProfile });
        const auth = await authenticateRequest(request, db);
        if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
        const session = auth.session;

        const profileRate = await rateLimitHit(db, `profile_update:${session.user_id}`, 20, 60);
        if (profileRate) return rateLimitedResponse(request, profileRate);

        const current = await db
          .prepare("SELECT * FROM user_profiles WHERE id = ? LIMIT 1")
          .bind(session.user_id)
          .first();
        if (!current) return jsonResponse(request, 404, { error: "Profile not found" });

        const now = new Date().toISOString();
        if (payload.nickname != null && payload.nickname !== undefined && typeof payload.nickname !== "string") {
          return jsonResponse(request, 400, { error: "nickname must be a string" });
        }
        if (typeof payload.nickname === "string" && /[\u0000-\u001f\u007f]/.test(payload.nickname)) {
          return jsonResponse(request, 400, { error: "nickname contains control characters" });
        }
        let fullName;
        let nickname;
        let avatarUrl;
        let locale;
        let mergedNotificationPrefs;
        let mergedMetadata;
        let birthDate;
        let birthTime;
        let birthPlace;
        let gender;
        let currentLocation;
        try {
          fullName = payload.full_name === undefined
            ? validatePersonName(current.full_name, { field: "full_name", required: true })
            : validatePersonName(payload.full_name, { field: "full_name", required: true });
          nickname = payload.nickname === undefined
            ? current.nickname
            : (payload.nickname ? payload.nickname.trim().slice(0, 120) : null);
          avatarUrl = payload.avatar_url === undefined
            ? current.avatar_url
            : validateAvatarUrl(payload.avatar_url);
          locale = payload.locale === undefined
            ? (current.locale || "vi-VN")
            : validateLocale(payload.locale);
          mergedNotificationPrefs = {
            ...parseNotificationPrefsJson(current.notification_prefs_json),
            ...(validateNotificationPrefsStrict(payload.notification_prefs) || {}),
          };
          mergedMetadata = {
            ...parseProfileMetadataJson(current.profile_metadata_json),
            ...sanitizeProfileMetadata(payload.profile_metadata || {}),
          };
          // Explicit undefined vs null distinction (closes LC-AUD-13)
          birthDate = payload.birth_date !== undefined
            ? validateBirthDateOptional(payload.birth_date)
            : current.birth_date;
          birthTime = payload.birth_time !== undefined
            ? validateBirthTimeOptional(payload.birth_time)
            : current.birth_time;
          birthPlace = payload.birth_place !== undefined
            ? validateLocationField(payload.birth_place, "birth_place")
            : current.birth_place;
          gender = payload.gender !== undefined
            ? validateGender(payload.gender)
            : current.gender;
          currentLocation = payload.current_location !== undefined
            ? validateLocationField(payload.current_location, "current_location")
            : current.current_location;
        } catch (e) {
          return invalidParamResponse(request, "profile", e);
        }

        await db
          .prepare(
            `UPDATE user_profiles
             SET full_name = ?, nickname = ?, avatar_url = ?, locale = ?, notification_prefs_json = ?, profile_metadata_json = ?, birth_date = ?, birth_time = ?, birth_place = ?, gender = ?, current_location = ?, updated_at = ?
             WHERE id = ?`
          )
          .bind(
            fullName,
            nickname,
            avatarUrl,
            locale,
            JSON.stringify(mergedNotificationPrefs),
            JSON.stringify(mergedMetadata),
            birthDate,
            birthTime,
            birthPlace,
            gender,
            currentLocation,
            now,
            session.user_id
          )
          .run();

        const updated = await db
          .prepare("SELECT * FROM user_profiles WHERE id = ? LIMIT 1")
          .bind(session.user_id)
          .first();

        await auditLog(db, request, session.user_id, "profile_update", {
          full_name_changed: fullName !== current.full_name,
          nickname_changed: nickname !== current.nickname,
          avatar_changed: avatarUrl !== current.avatar_url,
          locale_changed: locale !== current.locale,
        });

        return jsonResponse(request, 200, { ok: true, profile: profileView(updated) });
      }

      if (url.pathname === "/api/v1/session/update-label") {
        if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
        const unknownLabel = rejectUnknownKeys(payload, new Set(["session_id", "device_label"]));
        if (unknownLabel) return jsonResponse(request, 400, { error: unknownLabel });
        const auth = await authenticateRequest(request, db);
        if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
        const session = auth.session;

        const labelRate = await rateLimitHit(db, `session_label:${session.user_id}`, 40, 60);
        if (labelRate) return rateLimitedResponse(request, labelRate);

        if (payload.session_id != null && typeof payload.session_id !== "string") {
          return jsonResponse(request, 400, { error: "session_id must be a string" });
        }
        if (payload.device_label != null && typeof payload.device_label !== "string") {
          return jsonResponse(request, 400, { error: "device_label must be a string" });
        }
        if (typeof payload.device_label === "string" && /[\u0000-\u001f\u007f]/.test(payload.device_label)) {
          return jsonResponse(request, 400, { error: "device_label contains control characters" });
        }
        const sessionId = payload.session_id ? payload.session_id.trim() : null;
        const deviceLabel = payload.device_label ? payload.device_label.trim().slice(0, 120) : null;
        if (!sessionId || !/^[a-zA-Z0-9_-]{8,128}$/.test(sessionId)) {
          return jsonResponse(request, 400, { error: "session_id is required" });
        }
        if (!deviceLabel) return jsonResponse(request, 400, { error: "device_label is required" });

        const target = await db
          .prepare("SELECT id FROM user_sessions WHERE id = ? AND user_id = ? LIMIT 1")
          .bind(sessionId, session.user_id)
          .first();
        if (!target) return jsonResponse(request, 404, { error: "Session not found" });

        await db
          .prepare("UPDATE user_sessions SET device_label = ? WHERE id = ?")
          .bind(deviceLabel, sessionId)
          .run();

        await auditLog(db, request, session.user_id, "session_label_update", {
          session_id: sessionId,
          device_label: deviceLabel,
        });

        return jsonResponse(request, 200, { ok: true, session_id: sessionId, device_label: deviceLabel });
      }

      if (url.pathname === "/api/v1/session/revoke" || url.pathname === "/api/v1/logout") {
        if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
        const unknownRevoke = rejectUnknownKeys(payload, new Set(["revoke_all_sessions", "session_id"]));
        if (unknownRevoke) return jsonResponse(request, 400, { error: unknownRevoke });
        const auth = await authenticateRequest(request, db);
        if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
        const session = auth.session;

        const revokeRate = await rateLimitHit(db, `session_revoke:${session.user_id}`, 30, 60);
        if (revokeRate) return rateLimitedResponse(request, revokeRate);

        const now = new Date().toISOString();
        if (payload.revoke_all_sessions != null && typeof payload.revoke_all_sessions !== "boolean") {
          return jsonResponse(request, 400, { error: "revoke_all_sessions must be a boolean" });
        }
        if (payload.session_id != null && payload.session_id !== "") {
          if (typeof payload.session_id !== "string") {
            return jsonResponse(request, 400, { error: "session_id must be a string" });
          }
          if (!/^[a-zA-Z0-9_-]{8,128}$/.test(payload.session_id)) {
            return jsonResponse(request, 400, { error: "session_id format invalid" });
          }
        }
        const revokeAll = payload.revoke_all_sessions === true;
        const specificSessionId = typeof payload.session_id === "string" && payload.session_id
          ? payload.session_id
          : null;

        if (revokeAll) {
          await db
            .prepare("UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL")
            .bind(now, session.user_id)
            .run();
        } else if (specificSessionId) {
          const target = await db
            .prepare("SELECT id FROM user_sessions WHERE id = ? AND user_id = ? LIMIT 1")
            .bind(specificSessionId, session.user_id)
            .first();
          if (!target) return jsonResponse(request, 404, { error: "Session not found" });
          await db
            .prepare("UPDATE user_sessions SET revoked_at = ? WHERE id = ?")
            .bind(now, specificSessionId)
            .run();
        } else {
          await db
            .prepare("UPDATE user_sessions SET revoked_at = ? WHERE id = ?")
            .bind(now, session.id)
            .run();
        }

        await auditLog(db, request, session.user_id, "session_revoke", {
          revoke_all_sessions: revokeAll,
          session_id: specificSessionId || session.id,
          mode: revokeAll ? "all" : specificSessionId ? "specific" : "current",
        });

        return jsonResponse(request, 200, {
          ok: true,
          revoked: revokeAll ? "all" : specificSessionId ? "specific" : "current",
        });
      }

      if (url.pathname === "/api/v1/life-code-data") {
        const unknownLcd = rejectUnknownKeys(
          payload,
          new Set([
            "layers",
            "synthetic",
            "user_id",
            "name",
            "calibration_seed",
            "risk_wealth_mission",
            "identity_layer",
            "analysis_layer",
            "timeline_layer",
            "action_layer",
          ])
        );
        if (unknownLcd) return jsonResponse(request, 400, { error: unknownLcd });
        if (!payload.layers || !Array.isArray(payload.layers) || payload.layers.length === 0) {
          return jsonResponse(request, 400, { error: "Missing or invalid layers" });
        }
        if (payload.layers.length > 32) {
          return jsonResponse(request, 400, { error: "layers exceeds 32 items" });
        }
        for (const layer of payload.layers) {
          if (layer == null || typeof layer !== "object" || Array.isArray(layer)) {
            return jsonResponse(request, 400, { error: "each layer must be a plain object" });
          }
        }
        if (payload.synthetic != null && typeof payload.synthetic !== "boolean") {
          return jsonResponse(request, 400, { error: "synthetic must be a boolean" });
        }

        const auth = await authenticateRequest(request, db);
        if (request.headers.has("Authorization") && !auth.authenticated) {
          return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
        }

        // Unauthenticated access: zero database writes permitted (closes LC-AUD-02)
        if (!auth.authenticated) {
          if (payload.synthetic === true) {
            const statelessResult = buildLifeCodeData(payload);
            statelessResult.synthetic = true;
            return jsonResponse(request, 200, projectLifeCodeDataResponse(statelessResult));
          }
          return jsonResponse(request, 401, {
            error: "Unauthorized: authentication required to compute and persist life code data",
          });
        }

        if (payload.user_id != null && payload.user_id !== "") {
          if (typeof payload.user_id !== "string" || !/^[a-zA-Z0-9_-]{8,64}$/.test(payload.user_id)) {
            return jsonResponse(request, 400, { error: "user_id must be 8–64 id characters" });
          }
        }
        if (payload.user_id && payload.user_id !== auth.session.user_id) {
          return jsonResponse(request, 403, { error: "User ID mismatch" });
        }

        const userId = auth.session.user_id;
        const result = buildLifeCodeData(payload);

        if (db) {
          // Zero profile overwrite here: user_profiles is untouched (closes LC-AUD-13)
          await db
            .prepare(
              `INSERT INTO life_code_results (id, user_id, generated_at, identity_layer, analysis_layer, timeline_layer, action_layer,
               life_code_index, adjusted_life_code_index, raw_lci, adjusted_lci, data_coverage, normalized_lci, status,
               risk_score, risk_score_raw, wealth_score, wealth_score_raw, mission_signal, mission_signal_raw,
               timeline_events, opportunity_windows, transformation_windows, mission_activation_years, raw_json)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              generateId(),
              userId,
              result.generated_at,
              result.identity_layer,
              result.analysis_layer,
              result.timeline_layer,
              result.action_layer,
              result.life_code_index,
              result.adjusted_life_code_index,
              result.raw_lci,
              result.adjusted_lci,
              result.data_coverage,
              result.normalized_lci,
              result.status,
              result.risk_score,
              result.risk_score_raw,
              result.wealth_score,
              result.wealth_score_raw,
              result.mission_signal,
              result.mission_signal_raw,
              JSON.stringify(result.timeline_events || []),
              JSON.stringify(result.opportunity_windows || []),
              JSON.stringify(result.transformation_windows || []),
              JSON.stringify(result.mission_activation_years || []),
              JSON.stringify(result)
            )
            .run();

          result.user_id = userId;
        }

        return jsonResponse(request, 200, projectLifeCodeDataResponse(result));
      }

      if (url.pathname === "/api/v1/report") {
        if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
        const unknownReport = rejectUnknownKeys(payload, new Set(["result_id", "level"]));
        if (unknownReport) return jsonResponse(request, 400, { error: unknownReport });
        if (payload.result_id != null && payload.result_id !== "") {
          if (typeof payload.result_id !== "string" || !/^[a-zA-Z0-9_-]{8,64}$/.test(payload.result_id)) {
            return jsonResponse(request, 400, { error: "result_id must be 8–64 id characters" });
          }
        }
        const auth = await authenticateRequest(request, db);
        if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized: user session required" });
        const sessionUserId = auth.session.user_id;
        const resultId = payload.result_id;

        try {
          const level = parseReportLevel(payload.level);
          let rawJson;
          if (resultId) {
            const row = await db.prepare("SELECT raw_json, user_id FROM life_code_results WHERE id = ?").bind(resultId).first();
            if (!row || row.user_id !== sessionUserId) return jsonResponse(request, 404, { error: "Result not found" });
            rawJson = row.raw_json;
          } else {
            const row = await db.prepare("SELECT raw_json FROM life_code_results WHERE user_id = ? ORDER BY generated_at DESC LIMIT 1").bind(sessionUserId).first();
            if (!row) return jsonResponse(request, 404, { error: "No results found for user" });
            rawJson = row.raw_json;
          }

          const data = JSON.parse(rawJson);
          const template = renderLevelReport(level, data);

          return new Response(template, {
            status: 200,
            headers: {
              "content-type": "text/markdown; charset=utf-8",
              "x-life-code-report-level": String(level),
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
              "x-release-gate": "BLOCKED",
              "x-hold-gate": "ACTIVE",
              "x-audit-gate": "BLOCKED",
              "x-inventory-gate": "BLOCKED",
              "x-be-gate": "BLOCKED",
              "x-api-gate": "BLOCKED",
              "x-candidate-gate": "BLOCKED",
              "x-evidence-gate": "BLOCKED",
              "x-decision-gate": "BLOCKED",
              "x-maturity-gate": "BLOCKED",
              "x-worktree-gate": "BLOCKED",
              "x-content-gate": "BLOCKED",
              "x-cost-gate": "BLOCKED",
              "x-ops-gate": "BLOCKED",
              "x-domain-gate": "BLOCKED",
              "x-privacy-gate": "BLOCKED",
              "x-email-gate": "BLOCKED",
              "x-secret-gate": "BLOCKED",
              "x-method-gate": "BLOCKED",
              "x-migration-gate": "BLOCKED",
              "x-l1-gate": "BLOCKED",
              "x-finding-gate": "BLOCKED",
              "x-ownership-gate": "BLOCKED",
              "x-gates-gate": "BLOCKED",
              "x-extended-gate": "BLOCKED",
              "x-abuse-gate": "BLOCKED",
              "x-backlog-gate": "BLOCKED",
              "x-demo-gate": "BLOCKED",
              "x-af-gate": "BLOCKED",
              "x-p0-gate": "BLOCKED",
              "x-openapi-gate": "BLOCKED",
              "x-signoff-gate": "BLOCKED",
              "x-release12-gate": "BLOCKED",
              "x-commerce6-gate": "BLOCKED",
              "x-reqlink-gate": "BLOCKED",
              "x-proposal-gate": "BLOCKED",
              "x-p1-gate": "BLOCKED",
              "x-method62-gate": "BLOCKED",
              "x-surface-gate": "BLOCKED",
              "x-provider-staging": "NOT_CHECKED",
              "x-provider-gate": "BLOCKED",
              "x-staging-gate": "BLOCKED",
              "x-restore-gate": "BLOCKED",
              "x-idp-gate": "BLOCKED",
              "x-d1-gate": "BLOCKED",
              ...corsHeaders(request),
            },
          });
        } catch (e) {
          if (String(e.message || "").includes("Unsupported report level")) {
            return jsonResponse(request, 400, { error: "Unsupported report level" });
          }
          return jsonResponse(request, 500, { error: "Internal error", release_status: "HOLD" });
        }
      }

      return jsonResponse(request, 404, { error: "Unknown API route" });
    } catch (e) {
      if (e?.status === 413 || e?.code === "PAYLOAD_TOO_LARGE") {
        return jsonResponse(request, 413, {
          error: "PAYLOAD_TOO_LARGE",
          message: "JSON body exceeds 256KiB",
        });
      }
      if (e?.status === 400 || e?.code === "INVALID_JSON") {
        return jsonResponse(request, 400, {
          error: "INVALID_JSON",
          message: "Request body is not valid JSON",
        });
      }
      return jsonResponse(request, 400, { error: "Bad request" });
    }
  },

  // BE-06: real worker trigger entry (Cloudflare Cron / queue consumer substitute)
  async scheduled(event, env, ctx) {
    const db = env?.LIFE_CODE_DB;
    if (!db) return;
    const rawStamp = String(event?.scheduledTime ?? Date.now());
    const safeStamp = rawStamp.replace(/[^0-9A-Za-z._:-]/g, "").slice(0, 32) || String(Date.now());
    const workerId = `cron-${safeStamp}`;
    const limit = 20;
    ctx.waitUntil(
      drainAnalysisOutbox(db, { limit, workerId })
        .then((processed) => {
          const count = Array.isArray(processed) ? processed.length : 0;
          console.log(
            JSON.stringify({
              event: "analysis_outbox_drain",
              workerId,
              processed: count,
              release_status: "HOLD",
              provider_staging: "NOT_CHECKED",
              assignees: null,
              reviewers: null,
              founder_signoff: "NOT_CHECKED",
              immutable_candidate: "NOT_CHECKED",
            })
          );
        })
        .catch(() => {
          console.log(
            JSON.stringify({
              event: "analysis_outbox_drain_error",
              workerId,
              release_status: "HOLD",
              provider_staging: "NOT_CHECKED",
              assignees: null,
              reviewers: null,
              founder_signoff: "NOT_CHECKED",
              immutable_candidate: "NOT_CHECKED",
            })
          );
        })
    );
  },

  // BE-06: queue consumer entry (provider wiring NOT_CHECKED; local drain + HOLD only)
  async queue(batch, env, ctx) {
    const db = env?.LIFE_CODE_DB;
    if (!db) return;
    const rawId = String(batch?.queue || batch?.messages?.[0]?.id || Date.now());
    const safeId = rawId.replace(/[^0-9A-Za-z._:-]/g, "").slice(0, 32) || String(Date.now());
    const workerId = `queue-${safeId}`;
    const limit = Math.min(20, Math.max(1, Number(batch?.messages?.length) || 20));
    const run = drainAnalysisOutbox(db, { limit, workerId })
      .then((processed) => {
        const count = Array.isArray(processed) ? processed.length : 0;
        console.log(
          JSON.stringify({
            event: "analysis_outbox_queue_drain",
            workerId,
            processed: count,
            release_status: "HOLD",
            provider_staging: "NOT_CHECKED",
            assignees: null,
            reviewers: null,
            founder_signoff: "NOT_CHECKED",
            immutable_candidate: "NOT_CHECKED",
          })
        );
        if (typeof batch?.ackAll === "function") batch.ackAll();
      })
      .catch(() => {
        console.log(
          JSON.stringify({
            event: "analysis_outbox_queue_drain_error",
            workerId,
            release_status: "HOLD",
            provider_staging: "NOT_CHECKED",
            assignees: null,
            reviewers: null,
            founder_signoff: "NOT_CHECKED",
            immutable_candidate: "NOT_CHECKED",
          })
        );
        if (typeof batch?.retryAll === "function") batch.retryAll();
      });
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(run);
    else await run;
  },

  // Email ingress disabled under HOLD (provider NOT_CHECKED).
  async email(message) {
    const rawFrom = String(message?.from || message?.headers?.get?.("from") || "");
    const safeFrom = rawFrom.replace(/[^0-9A-Za-z@._+-]/g, "").slice(0, 64) || "unknown";
    console.log(
      JSON.stringify({
        event: "email_ingress_rejected",
        from: safeFrom,
        release_status: "HOLD",
        provider_staging: "NOT_CHECKED",
        assignees: null,
        reviewers: null,
        founder_signoff: "NOT_CHECKED",
        immutable_candidate: "NOT_CHECKED",
      })
    );
    if (typeof message?.setReject === "function") {
      message.setReject("HOLD: email ingress is not enabled");
    }
  },

  // Workers Tail Events: observe-only, never mutate; sanitize + HOLD.
  async tail(events, env) {
    const list = Array.isArray(events) ? events : [];
    const safeCount = Math.min(list.length, 100);
    const sample = list.slice(0, 3).map((ev, idx) => {
      const rawScript = String(ev?.scriptName || ev?.script || "");
      const safeScript = rawScript.replace(/[^0-9A-Za-z._:-]/g, "").slice(0, 64) || `script-${idx}`;
      const outcome = String(ev?.event?.response?.status || ev?.outcome || "unknown")
        .replace(/[^0-9A-Za-z._:-]/g, "")
        .slice(0, 32);
      return { script: safeScript, outcome };
    });
    console.log(
      JSON.stringify({
        event: "workers_tail_observe",
        count: safeCount,
        sample,
        release_status: "HOLD",
        provider_staging: "NOT_CHECKED",
        assignees: null,
        reviewers: null,
        founder_signoff: "NOT_CHECKED",
        immutable_candidate: "NOT_CHECKED",
        env_present: Boolean(env),
      })
    );
  },
};
