// Central resource policy helpers (BE-02 / BE-03)

export const IDP_MODE_ALLOWLIST = new Set(["disabled", "waiting_provider", "mock", "oidc"]);

export const ANALYSIS_CONSENT_PURPOSES = new Set([
  "analysis",
  "life_code_level_1_full",
  "life_code_level_1_analysis",
  "level_1_personal_analysis",
  "l1",
]);

export function resolveIdpMode(env) {
  const raw = env?.IDP_MODE;
  if (raw == null || raw === "") return "disabled";
  if (!IDP_MODE_ALLOWLIST.has(raw)) return "invalid";
  return raw;
}

export function mockIdpEnabled(env) {
  return resolveIdpMode(env) === "mock" && env?.ALLOW_MOCK_IDP === "1";
}

function validOidcEndpoint(value) {
  if (typeof value !== "string" || !value || value.length > 2048 || /[\u0000-\u001f\u007f]/.test(value)) {
    return false;
  }
  try {
    const parsed = new URL(value);
    if (parsed.username || parsed.password || parsed.hash) return false;
    if (parsed.protocol === "https:") return true;
    return (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    );
  } catch {
    return false;
  }
}

/** Real OIDC adapter is only ready when issuer, endpoints, and confidential client credentials are configured. */
export function oidcAdapterReady(env) {
  return Boolean(
    env?.OIDC_CLIENT_ID &&
      env?.OIDC_CLIENT_SECRET &&
      validOidcEndpoint(env?.OIDC_ISSUER) &&
      validOidcEndpoint(env?.OIDC_AUTH_URL) &&
      validOidcEndpoint(env?.OIDC_TOKEN_URL) &&
      validOidcEndpoint(env?.OIDC_JWKS_URL)
  );
}

export function idpCanVerify(env) {
  const mode = resolveIdpMode(env);
  if (mode === "invalid" || mode === "disabled" || mode === "waiting_provider") return false;
  if (mode === "mock") return mockIdpEnabled(env);
  if (mode === "oidc") return oidcAdapterReady(env);
  return false;
}

export async function isGrantActive(db, { userId, subjectId, resource, action, purpose = null }) {
  const now = new Date().toISOString();
  // Exact resource/action; expires_at REQUIRED (no open-ended grants)
  let sql = `SELECT * FROM user_grants
       WHERE user_id = ?
         AND revoked_at IS NULL
         AND expires_at IS NOT NULL
         AND expires_at > ?
         AND subject_id = ?
         AND resource = ?
         AND action = ?`;
  const params = [userId, now, subjectId, resource, action];
  if (purpose) {
    sql += ` AND (purpose IS NULL OR purpose = ?)`;
    params.push(purpose);
  }
  const rows = await db.prepare(sql).bind(...params).all();
  return (rows.results || []).length > 0;
}

export async function assertSubjectAccess(db, { callerUserId, subjectId, resource, action, purpose = null }) {
  const subject = await db.prepare("SELECT * FROM subjects WHERE id = ?").bind(subjectId).first();
  if (!subject || subject.status === "deleted") {
    return { ok: false, status: 404, title: "Subject Not Found", detail: "subject unavailable" };
  }
  if (subject.owner_user_id === callerUserId) {
    return { ok: true, subject, via: "owner" };
  }
  const granted = await isGrantActive(db, { userId: callerUserId, subjectId, resource, action, purpose });
  if (!granted) {
    return { ok: false, status: 403, title: "Forbidden", detail: `requires ownership or grant ${resource}:${action}` };
  }
  return { ok: true, subject, via: "grant" };
}

export async function assertRunAccess(db, { callerUserId, runId, action = "read" }) {
  const run = await db.prepare("SELECT * FROM analysis_runs WHERE id = ?").bind(runId).first();
  if (!run) {
    return { ok: false, status: 404, title: "Run Not Found", detail: `run ${runId} not found` };
  }
  const access = await assertSubjectAccess(db, {
    callerUserId,
    subjectId: run.subject_id,
    resource: "analysis",
    action,
  });
  if (!access.ok) return access;
  return { ok: true, run, subject: access.subject };
}

export async function assertReportAccess(db, { callerUserId, reportId }) {
  const report = await db.prepare("SELECT * FROM l1_reports WHERE id = ?").bind(reportId).first();
  if (!report) {
    return { ok: false, status: 404, title: "Report Not Found", detail: `report ${reportId} not found` };
  }
  const access = await assertSubjectAccess(db, {
    callerUserId,
    subjectId: report.subject_id,
    resource: "report",
    action: "read",
  });
  if (!access.ok) return access;
  return { ok: true, report, subject: access.subject };
}

export async function latestAnalysisConsent(db, subjectId) {
  const purposes = [...ANALYSIS_CONSENT_PURPOSES];
  const placeholders = purposes.map(() => "?").join(",");
  const row = await db
    .prepare(
      `SELECT * FROM subject_consents
       WHERE subject_id = ? AND granted = 1 AND revoked_at IS NULL
         AND purpose IN (${placeholders})
       ORDER BY granted_at DESC
       LIMIT 1`
    )
    .bind(subjectId, ...purposes)
    .first();
  return row || null;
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

export function requireOpsCredential(request, env) {
  const header = request.headers.get("X-Ops-Token") || "";
  const expected = env?.OPS_TOKEN || "";
  if (!expected || !header) return false;
  return timingSafeEqualString(header, expected);
}
