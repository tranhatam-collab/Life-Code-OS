import { buildLifeCodeData, buildTimeline, computeLci } from "./engine.mjs";
import { getSupportedReportLevels, renderLevelReport } from "./report.mjs";
import { handleV2Request } from "./v2-router.mjs";

const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/lifecode\.iai\.one$/,
  /^https:\/\/[a-z0-9-]+\.life-code-os\.pages\.dev$/,
  /^http:\/\/localhost:\d+$/,
  /^http:\/\/127\.0\.0\.1:\d+$/,
];

const SESSION_TTL_DAYS = 30;
const AVATAR_URL_MAX = 2000;
const LOCALE_MAX = 40;
const DEFAULT_AUDIT_SPIKE_THRESHOLD = 25;
const DEFAULT_RATE_LIMIT_SPIKE_THRESHOLD = 120;
const DEFAULT_ALERT_COOLDOWN_SECONDS = 600;

const TOKEN_PREFIX = "lc_s2_";
const TOKEN_REGEX = /^lc_s2_[a-f0-9]{64}$/;

function isOriginAllowed(origin) {
  if (!origin) return false;
  return ALLOWED_ORIGIN_PATTERNS.some((re) => re.test(origin));
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const headers = {
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (origin && isOriginAllowed(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function jsonResponse(request, status, body) {
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...corsHeaders(request),
    },
  });
}

async function readJsonBody(request) {
  const text = await request.text();
  if (!text.trim()) return {};
  return JSON.parse(text);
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
  const token = bearerToken(request);
  if (!token) {
    return {
      authenticated: false,
      session: null,
      headerPresent: true,
      errorResponse: jsonResponse(request, 401, { error: "Unauthorized" }),
    };
  }
  const session = await lookupSessionByBearer(db, token);
  if (!session) {
    return {
      authenticated: false,
      session: null,
      headerPresent: true,
      errorResponse: jsonResponse(request, 401, { error: "Unauthorized" }),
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
  for (const [k, v] of Object.entries(value)) {
    if (!k) continue;
    if (v === undefined || v === null) continue;
    out[k] = String(v).slice(0, 4000);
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
  const str = String(value).trim();
  if (str.length > AVATAR_URL_MAX) {
    throw new Error("avatar_url is too long");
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
  return str;
}

function validateLocale(value) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return "vi-VN";
  const str = String(value).trim();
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

function requestIp(request) {
  return request.headers.get("CF-Connecting-IP") || "unknown";
}

function requestUserAgent(request) {
  return request.headers.get("User-Agent") || "unknown";
}

function monitorAuthorized(request, env) {
  const key = env?.MONITOR_KEY;
  if (!key) return { ok: false, status: 503, error: "Monitoring key not configured" };
  const received = request.headers.get("x-monitor-key") || "";
  if (received !== key) return { ok: false, status: 401, error: "Unauthorized" };
  return { ok: true };
}

async function rateLimitHit(db, bucketKey, limit, windowSeconds) {
  if (!db) return null;
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % windowSeconds);
  const id = `${bucketKey}:${windowStart}`;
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
      .bind(id, bucketKey, windowStart, windowSeconds, 1, createdAt)
      .run();
    return null;
  }

  const current = Number(row.request_count || 0);
  if (current >= limit) {
    return {
      retry_after_seconds: windowSeconds - (now - windowStart),
      limit,
      window_seconds: windowSeconds,
    };
  }

  await db
    .prepare("UPDATE rate_limits SET request_count = ? WHERE id = ?")
    .bind(current + 1, id)
    .run();
  return null;
}

async function auditLog(db, request, userId, action, details) {
  if (!db || !userId || !action) return;
  const createdAt = new Date().toISOString();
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
        JSON.stringify(details || {}),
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
        bucket_key: r.bucket_key,
        request_count: r.request_count,
        window_start: r.window_start,
        window_seconds: r.window_seconds,
      })),
    },
    alerts,
    latest_audit_at: latestAudit?.created_at || null,
    generated_at: new Date().toISOString(),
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
    created_at: row.created_at,
    expires_at: row.expires_at,
    last_seen_at: row.last_seen_at,
    revoked_at: row.revoked_at,
    is_current: row.id === currentSessionId,
    device_label: row.device_label || null,
    ip_address: row.ip_address || null,
    user_agent: row.user_agent || null,
  };
}

function profileView(row) {
  if (!row) return null;
  return {
    ...row,
    profile_metadata: parseProfileMetadataJson(row.profile_metadata_json),
    notification_prefs: parseNotificationPrefsJson(row.notification_prefs_json),
  };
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

    // Strictly enforce CORS origin validation (closes NEW-AUD-01)
    if (origin && !isOriginAllowed(origin)) {
      if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
        return jsonResponse(request, 403, { error: "ORIGIN_DENIED", message: "Origin not allowed" });
      }
    }

    if (request.method === "OPTIONS") {
      if (origin && !isOriginAllowed(origin)) {
        return new Response(null, { status: 403, headers: { Vary: "Origin" } });
      }
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    const url = new URL(request.url);
    const db = env?.LIFE_CODE_DB;

    if (request.method === "GET" && url.pathname === "/health") {
      return jsonResponse(request, 200, { ok: true, service: "life-code-api", version: "1" });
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
      return handleV2Request(request, env, auth, {
        corsHeaders,
        readJsonBody,
        jsonResponse,
      });
    }

    if (request.method === "GET" && url.pathname === "/api/v1/me") {
      if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
      const auth = await authenticateRequest(request, db);
      if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
      const session = auth.session;
      const sessionUserId = session.user_id;

      const meRate = await rateLimitHit(db, `me:${sessionUserId}`, 120, 60);
      if (meRate) return jsonResponse(request, 429, { error: "Rate limit exceeded", ...meRate });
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
            "SELECT * FROM life_code_results WHERE user_id = ? ORDER BY generated_at DESC LIMIT 1"
          )
          .bind(sessionUserId)
          .first();
        return jsonResponse(request, 200, {
          profile: profileView(profile),
          completeness: profileCompleteness(profile),
          latest_result: latestResult || null,
          session: sessionView(session, session.id),
        });
      } catch (e) {
        return jsonResponse(request, 500, { error: e.message || "Internal error" });
      }
    }

    if (request.method === "GET" && url.pathname === "/api/v1/sessions") {
      if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
      const auth = await authenticateRequest(request, db);
      if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
      const session = auth.session;

      const sessionsRate = await rateLimitHit(db, `sessions:${session.user_id}`, 60, 60);
      if (sessionsRate) return jsonResponse(request, 429, { error: "Rate limit exceeded", ...sessionsRate });
      try {
        const rows = await db
          .prepare(
            "SELECT id, session_token, created_at, expires_at, last_seen_at, revoked_at, device_label, ip_address, user_agent FROM user_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50"
          )
          .bind(session.user_id)
          .all();

        return jsonResponse(request, 200, {
          current_session_id: session.id,
          sessions: (rows.results || []).map((row) => sessionView(row, session.id)),
        });
      } catch (e) {
        return jsonResponse(request, 500, { error: e.message || "Internal error" });
      }
    }

    if (request.method === "GET" && url.pathname === "/api/v1/account/audit-logs") {
      if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
      const auth = await authenticateRequest(request, db);
      if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
      const session = auth.session;

      const auditRate = await rateLimitHit(db, `audit_logs:${session.user_id}`, 40, 60);
      if (auditRate) return jsonResponse(request, 429, { error: "Rate limit exceeded", ...auditRate });

      const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 20), 1), 100);
      try {
        const rows = await db
          .prepare(
            "SELECT id, action, details_json, ip_address, user_agent, created_at FROM account_audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?"
          )
          .bind(session.user_id, limit)
          .all();
        const logs = (rows.results || []).map((row) => ({
          id: row.id,
          action: row.action,
          details: parseJsonSafe(row.details_json, {}),
          ip_address: row.ip_address || null,
          user_agent: row.user_agent || null,
          created_at: row.created_at,
        }));

        return jsonResponse(request, 200, { logs });
      } catch (e) {
        return jsonResponse(request, 500, { error: e.message || "Internal error" });
      }
    }

    if (request.method === "GET" && url.pathname === "/api/v1/results") {
      if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
      const auth = await authenticateRequest(request, db);
      if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
      const session = auth.session;

      const resultsRate = await rateLimitHit(db, `results:${session.user_id}`, 60, 60);
      if (resultsRate) return jsonResponse(request, 429, { error: "Rate limit exceeded", ...resultsRate });

      const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 20), 1), 100);
      const offset = Math.max(Number(url.searchParams.get("offset") || 0), 0);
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
          results: rows.results || [],
        });
      } catch (e) {
        return jsonResponse(request, 500, { error: e.message || "Internal error" });
      }
    }

    if (request.method === "GET" && url.pathname === "/api/v1/ops/summary") {
      if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
      const auth = monitorAuthorized(request, env);
      if (!auth.ok) return jsonResponse(request, auth.status, { error: auth.error });

      try {
        const windowMinutes = Math.min(Math.max(Number(url.searchParams.get("window_minutes") || 10), 1), 60);
        const summary = await computeOpsSummary(db, env, windowMinutes);
        return jsonResponse(request, 200, summary);
      } catch (e) {
        return jsonResponse(request, 500, { error: e.message || "Internal error" });
      }
    }

    if (request.method === "POST" && url.pathname === "/api/v1/ops/alert-check") {
      if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
      const auth = monitorAuthorized(request, env);
      if (!auth.ok) return jsonResponse(request, auth.status, { error: auth.error });

      try {
        const payload = await readJsonBody(request);
        const windowMinutes = Math.min(Math.max(Number(payload.window_minutes || 10), 1), 60);
        const dryRun = Boolean(payload.dry_run);
        const summary = await computeOpsSummary(db, env, windowMinutes);

        if (dryRun) {
          return jsonResponse(request, 200, { ok: true, dry_run: true, summary });
        }

        const dispatch = await sendAlertWebhookIfNeeded(db, env, summary);
        return jsonResponse(request, 200, { ok: true, summary, dispatch });
      } catch (e) {
        return jsonResponse(request, 500, { error: e.message || "Internal error" });
      }
    }

    if (request.method === "GET" && url.pathname.startsWith("/api/v1/profile/")) {
      if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
      const auth = await authenticateRequest(request, db);
      if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
      const targetUserId = url.pathname.split("/").pop();
      if (auth.session.user_id !== targetUserId) {
        return jsonResponse(request, 403, { error: "Forbidden: profile access restricted" });
      }
      try {
        const profile = await db.prepare("SELECT * FROM user_profiles WHERE id = ?").bind(targetUserId).first();
        if (!profile) return jsonResponse(request, 404, { error: "Profile not found" });
        const results = await db.prepare("SELECT * FROM life_code_results WHERE user_id = ? ORDER BY generated_at DESC LIMIT 1").bind(targetUserId).all();
        return jsonResponse(request, 200, {
          profile: profileView(profile),
          latest_result: results.results[0] || null,
        });
      } catch (e) {
        return jsonResponse(request, 500, { error: e.message || "Internal error" });
      }
    }

    if (request.method !== "POST") {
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
        return jsonResponse(request, 200, computeLci(payload.layers ?? []));
      }

      if (url.pathname === "/api/v1/timeline") {
        if (env?.ENABLE_EXPERIMENTAL_LEGACY !== "true") {
          return jsonResponse(request, 422, {
            error: "LEGACY_METHOD_DISABLED",
            message: "Legacy timeline endpoint is disabled",
          });
        }
        return jsonResponse(
          request,
          200,
          buildTimeline({ calibrationSeed: payload.calibration_seed ?? 11 })
        );
      }

      if (url.pathname === "/api/v1/session/start") {
        if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
        if (!payload.name || !String(payload.name).trim()) {
          return jsonResponse(request, 400, { error: "name is required" });
        }

        const auth = await authenticateRequest(request, db);
        if (request.headers.has("Authorization") && !auth.authenticated) {
          return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
        }
        if (auth.authenticated && payload.user_id && payload.user_id !== auth.session.user_id) {
          return jsonResponse(request, 403, { error: "User ID mismatch" });
        }

        const startRate = await rateLimitHit(db, `session_start:${requestIp(request)}`, 15, 60);
        if (startRate) return jsonResponse(request, 429, { error: "Rate limit exceeded", ...startRate });

        const userId = auth.authenticated ? auth.session.user_id : (payload.user_id || generateId());
        const now = new Date().toISOString();
        const expiresAt = sessionExpiryIso();
        const sessionId = generateId();
        const rawSessionToken = generateSessionToken();
        const tokenHash = await hashSessionToken(rawSessionToken);

        const profileMetadata = sanitizeProfileMetadata(payload.profile_metadata);
        const nickname = payload.nickname ? String(payload.nickname).trim().slice(0, 120) : null;
        const avatarUrl = validateAvatarUrl(payload.avatar_url);
        const locale = validateLocale(payload.locale);
        const notificationPrefs = validateNotificationPrefsStrict(payload.notification_prefs) || {};
        const ipAddress = requestIp(request);
        const userAgent = requestUserAgent(request);
        const deviceLabel = payload.device_label
          ? String(payload.device_label).trim().slice(0, 120)
          : (userAgent ? userAgent.slice(0, 120) : "Unknown device");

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
          const birthDate = payload.birth_date !== undefined ? payload.birth_date : current.birth_date;
          const birthTime = payload.birth_time !== undefined ? payload.birth_time : current.birth_time;
          const birthPlace = payload.birth_place !== undefined ? payload.birth_place : current.birth_place;
          const gender = payload.gender !== undefined ? payload.gender : current.gender;
          const currentLocation = payload.current_location !== undefined ? payload.current_location : current.current_location;

          await db
            .prepare(
              `UPDATE user_profiles
               SET full_name = ?, nickname = ?, avatar_url = ?, locale = ?, notification_prefs_json = ?, profile_metadata_json = ?, birth_date = ?, birth_time = ?, birth_place = ?, gender = ?, current_location = ?, updated_at = ?
               WHERE id = ?`
            )
            .bind(
              String(payload.name || current.full_name || "").trim(),
              resolvedNickname,
              resolvedAvatarUrl,
              resolvedLocale,
              JSON.stringify(mergedNotificationPrefs),
              JSON.stringify(mergedMetadata),
              birthDate,
              birthTime,
              birthPlace,
              gender,
              currentLocation,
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
              String(payload.name || "").trim(),
              nickname,
              avatarUrl || null,
              locale || "vi-VN",
              JSON.stringify(notificationPrefs),
              JSON.stringify(profileMetadata),
              payload.birth_date || null,
              payload.birth_time || null,
              payload.birth_place || null,
              payload.gender || null,
              payload.current_location || null,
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
        const auth = await authenticateRequest(request, db);
        if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
        const session = auth.session;

        const profileRate = await rateLimitHit(db, `profile_update:${session.user_id}`, 20, 60);
        if (profileRate) return jsonResponse(request, 429, { error: "Rate limit exceeded", ...profileRate });

        const current = await db
          .prepare("SELECT * FROM user_profiles WHERE id = ? LIMIT 1")
          .bind(session.user_id)
          .first();
        if (!current) return jsonResponse(request, 404, { error: "Profile not found" });

        const now = new Date().toISOString();
        const fullName = String(payload.full_name || current.full_name || "").trim();
        if (!fullName) return jsonResponse(request, 400, { error: "full_name cannot be empty" });
        const nickname = payload.nickname === undefined
          ? current.nickname
          : (payload.nickname ? String(payload.nickname).trim().slice(0, 120) : null);
        const avatarUrl = payload.avatar_url === undefined
          ? current.avatar_url
          : validateAvatarUrl(payload.avatar_url);
        const locale = payload.locale === undefined
          ? (current.locale || "vi-VN")
          : validateLocale(payload.locale);
        const mergedNotificationPrefs = {
          ...parseNotificationPrefsJson(current.notification_prefs_json),
          ...(validateNotificationPrefsStrict(payload.notification_prefs) || {}),
        };
        const mergedMetadata = {
          ...parseProfileMetadataJson(current.profile_metadata_json),
          ...sanitizeProfileMetadata(payload.profile_metadata),
        };

        // Explicit undefined vs null distinction (closes LC-AUD-13)
        const birthDate = payload.birth_date !== undefined ? payload.birth_date : current.birth_date;
        const birthTime = payload.birth_time !== undefined ? payload.birth_time : current.birth_time;
        const birthPlace = payload.birth_place !== undefined ? payload.birth_place : current.birth_place;
        const gender = payload.gender !== undefined ? payload.gender : current.gender;
        const currentLocation = payload.current_location !== undefined ? payload.current_location : current.current_location;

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
        const auth = await authenticateRequest(request, db);
        if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
        const session = auth.session;

        const labelRate = await rateLimitHit(db, `session_label:${session.user_id}`, 40, 60);
        if (labelRate) return jsonResponse(request, 429, { error: "Rate limit exceeded", ...labelRate });

        const sessionId = payload.session_id ? String(payload.session_id) : null;
        const deviceLabel = payload.device_label ? String(payload.device_label).trim().slice(0, 120) : null;
        if (!sessionId) return jsonResponse(request, 400, { error: "session_id is required" });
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
        const auth = await authenticateRequest(request, db);
        if (!auth.authenticated) return auth.errorResponse || jsonResponse(request, 401, { error: "Unauthorized" });
        const session = auth.session;

        const revokeRate = await rateLimitHit(db, `session_revoke:${session.user_id}`, 30, 60);
        if (revokeRate) return jsonResponse(request, 429, { error: "Rate limit exceeded", ...revokeRate });

        const now = new Date().toISOString();
        const revokeAll = Boolean(payload.revoke_all_sessions);
        const specificSessionId = payload.session_id ? String(payload.session_id) : null;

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
        if (!payload.layers || !Array.isArray(payload.layers) || payload.layers.length === 0) {
          return jsonResponse(request, 400, { error: "Missing or invalid layers" });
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
            return jsonResponse(request, 200, statelessResult);
          }
          return jsonResponse(request, 401, {
            error: "Unauthorized: authentication required to compute and persist life code data",
          });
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

        return jsonResponse(request, 200, result);
      }

      if (url.pathname === "/api/v1/report") {
        if (!db) return jsonResponse(request, 503, { error: "Database not configured" });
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
              ...corsHeaders(request),
            },
          });
        } catch (e) {
          if (String(e.message || "").includes("Unsupported report level")) {
            return jsonResponse(request, 400, { error: "Unsupported report level" });
          }
          return jsonResponse(request, 500, { error: e.message || "Report generation failed" });
        }
      }

      return jsonResponse(request, 404, { error: "Unknown API route" });
    } catch (e) {
      return jsonResponse(request, 400, { error: e.message || "Bad request" });
    }
  },
};
