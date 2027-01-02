// BE-10 extended API handlers (Waves A–D) + Unified Synthesis & Universe.iai.one Federation
import { listAvailableMethods, executeMethod, getMethodRecord } from "./methods/method-registry.mjs";
import { assertSubjectAccess, requireOpsCredential, latestAnalysisConsent } from "./policy.mjs";
import { synthesizeFullLifeCode, computeMultiSubjectSynastry } from "./synthesis/life-code-synthesizer.mjs";
import { computeIpipBigFive, IPIP_MINI_20_SPEC } from "./methods/empirical-psychometrics.mjs";
import { mintReportExportToken, verifyReportExportToken, REPORT_EXPORT_TOKEN_TTL_SECONDS } from "./export-tokens.mjs";
import {
  buildUniverseBlueprint,
  buildUniverseCycleVector,
  buildCloudEvent,
  MCP_TOOLS_CATALOG,
  dispatchMcpTool,
} from "./federation/universe-bridge.mjs";

function problem(request, status, title, detail, corsHeaders, extraHeaders = {}) {
  return new Response(
    JSON.stringify(
      {
        type: `https://lifecode.iai.one/problems/${title.toLowerCase().replace(/\s+/g, "-")}`,
        title,
        status,
        detail: typeof detail === "string" ? detail.slice(0, 500) : title,
        release_status: "HOLD",
      },
      null,
      2
    ) + "\n",
    {
      status,
      headers: {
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
      },
    }
  );
}

function rateLimitedProblem(request, hit, detail, corsHeaders) {
  const retry = Math.max(1, Number(hit?.retry_after_seconds) || 1);
  return problem(request, 429, "Too Many Requests", detail, corsHeaders, {
    "Retry-After": String(retry),
  });
}

function json(request, status, data, corsHeaders, extra = {}) {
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
      ...extra,
    },
  });
}

function id() {
  return crypto.randomUUID();
}

const BIRTH_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidBirthDate(value) {
  if (typeof value !== "string" || !BIRTH_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function requireNameDate(fullName, birthDate) {
  if (typeof fullName !== "string" || !fullName.trim() || fullName.trim().length > 200) {
    return "full_name required (1–200 chars)";
  }
  if (/[\u0000-\u001f\u007f]/.test(fullName.trim())) {
    return "full_name contains control characters";
  }
  if (typeof birthDate !== "string") {
    return "birth_date must be a string";
  }
  if (!isValidBirthDate(birthDate)) {
    return "birth_date must be a real YYYY-MM-DD date";
  }
  return null;
}

function requireBatCucDigits(digits) {
  if (digits == null || digits === "") {
    return { ok: false, detail: "digits required (1–32 numeric chars)" };
  }
  if (typeof digits !== "string") {
    return { ok: false, detail: "digits must be a string" };
  }
  if (digits.length > 64) {
    return { ok: false, detail: "digits exceeds 64 characters" };
  }
  if (/[\u0000-\u001f\u007f]/.test(digits)) {
    return { ok: false, detail: "digits contains control characters" };
  }
  const cleaned = digits.replace(/\D/g, "");
  if (!cleaned || cleaned.length > 32) {
    return { ok: false, detail: "digits required (1–32 numeric chars)" };
  }
  return { ok: true, digits: cleaned };
}

function isPathId(value, { min = 2, max = 128 } = {}) {
  return typeof value === "string" && new RegExp(`^[a-zA-Z0-9_-]{${min},${max}}$`).test(value);
}

function sanitizeShallowScalars(raw, { label = "payload", maxKeys = 32, maxString = 2048 } = {}) {
  if (raw == null) return { ok: true, value: {} };
  if (typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, detail: `${label} must be a plain object` };
  }
  const keys = Object.keys(raw);
  if (keys.length > maxKeys) return { ok: false, detail: `${label} exceeds ${maxKeys} keys` };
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
    return { ok: false, detail: `${label} values must be scalar` };
  }
  return { ok: true, value: out };
}

/** Read-path projection: drop nested/invalid values instead of failing the response. */
function projectShallowScalars(raw, { maxKeys = 32, maxString = 2048 } = {}) {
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

function projectMilestones(raw, { maxItems = 50, maxString = 500 } = {}) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw.slice(0, maxItems)) {
    if (typeof item === "string") {
      if (item.length <= maxString && !/[\u0000-\u001f\u007f]/.test(item)) out.push(item);
      continue;
    }
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const projected = projectShallowScalars(item, { maxKeys: 16, maxString });
      if (Object.keys(projected).length > 0) out.push(projected);
    }
  }
  return out;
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

function safeExecute(methodId, input) {
  try {
    return { ok: true, result: executeMethod(methodId, input) };
  } catch (e) {
    const detail = typeof e?.message === "string" ? e.message.slice(0, 200) : "method execution failed";
    return { ok: false, detail };
  }
}

function jsonBodyErrorDetail(err, fallback) {
  if (err?.status === 413) return "JSON body exceeds size limit";
  if (err?.status === 400 || err?.code === "INVALID_JSON") return "Request body is not valid JSON";
  return fallback;
}

function artifactDownloadResponse(request, artifactId, artifact, corsHeaders) {
  const kind = typeof artifact.kind === "string" ? artifact.kind : "txt";
  const contentType =
    kind === "html"
      ? "text/html; charset=utf-8"
      : kind === "markdown"
        ? "text/markdown; charset=utf-8"
        : "text/plain; charset=utf-8";
  const body = typeof artifact.body === "string" ? artifact.body.slice(0, 524288) : "";
  const ext = kind === "html" ? "html" : kind === "markdown" ? "md" : "txt";
  const safeName = String(artifactId).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "artifact";
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": contentType,
      "content-disposition": `attachment; filename="${safeName}.${ext}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "x-frame-options": "DENY",
      "content-security-policy":
        kind === "html"
          ? "default-src 'none'; style-src 'self'; img-src 'none'; script-src 'none'; base-uri 'none'"
          : "default-src 'none'; sandbox",
      "cross-origin-resource-policy": "same-site",
      "cross-origin-opener-policy": "same-origin",
      "cross-origin-embedder-policy": "require-corp",
      "x-robots-tag": "noindex, nofollow",
      "x-release-status": "HOLD",
      ...corsHeaders(request),
    },
  });
}

function timestampExpired(value, nowMs = Date.now()) {
  if (typeof value !== "string" || !value) return true;
  const ms = Date.parse(value);
  return Number.isNaN(ms) || ms <= nowMs;
}

/**
 * Re-check the live authorization and withdrawal/revocation/deletion state of a
 * report artifact immediately before streaming it. This is deliberately done at
 * download time rather than trusting the state at export creation time.
 */
async function authorizeArtifactDownload(db, request, callerUserId, artifact, corsHeaders) {
  if (!artifact.subject_id) {
    return { ok: false, response: problem(request, 403, "Forbidden", "artifact missing subject scope", corsHeaders) };
  }
  let report = null;
  if (artifact.report_id) {
    report = await db.prepare("SELECT * FROM l1_reports WHERE id = ?").bind(artifact.report_id).first();
    if (!report) {
      return { ok: false, response: problem(request, 410, "Gone", "artifact report is no longer available", corsHeaders) };
    }
    if (["withdrawn", "revoked", "deleted"].includes(String(report.status || ""))) {
      return { ok: false, response: problem(request, 410, "Gone", `report is ${report.status}`, corsHeaders) };
    }
  }
  const access = await assertSubjectAccess(db, {
    callerUserId,
    subjectId: artifact.subject_id,
    resource: "report",
    action: "read",
  });
  if (!access.ok) {
    return { ok: false, response: problem(request, access.status, access.title, access.detail, corsHeaders) };
  }
  if (access.subject.status === "deleted") {
    return { ok: false, response: problem(request, 404, "Subject Not Found", "subject unavailable", corsHeaders) };
  }
  if (report) {
    const consent = await latestAnalysisConsent(db, artifact.subject_id);
    if (!consent) {
      return { ok: false, response: problem(request, 403, "Consent Required", "active analysis consent is required for report export download", corsHeaders) };
    }
  }
  return { ok: true, report, access };
}

function exportRowUnavailable(request, exportRow, corsHeaders) {
  if (!exportRow) return problem(request, 404, "Not Found", "report export", corsHeaders);
  if (exportRow.revoked_at || exportRow.status === "revoked" || exportRow.status !== "ready") {
    return problem(request, 410, "Gone", "report export has been revoked", corsHeaders);
  }
  if (timestampExpired(exportRow.expires_at)) {
    return problem(request, 410, "Gone", "signed export link has expired", corsHeaders);
  }
  return null;
}

async function validateSignedTokenForArtifact(request, env, token, artifact, corsHeaders) {
  const verified = await verifyReportExportToken(env, token);
  if (!verified.ok) {
    if (verified.reason === "expired") {
      return { ok: false, response: problem(request, 410, "Gone", "signed export link has expired", corsHeaders) };
    }
    if (verified.reason === "signing_unavailable") {
      return { ok: false, response: problem(request, 503, "Signing Unavailable", "export signing key is not configured", corsHeaders) };
    }
    return { ok: false, response: problem(request, 401, "Invalid Export Token", "signed export token is invalid", corsHeaders) };
  }
  if (verified.payload.rid !== artifact.report_id || verified.payload.sid !== artifact.subject_id) {
    return { ok: false, response: problem(request, 401, "Invalid Export Token", "signed export token does not match artifact", corsHeaders) };
  }
  return { ok: true, payload: verified.payload };
}

const COMMERCE_PATHS = [
  /^\/orders/,
  /^\/webhooks\/payments\//,
  /^\/entitlements$/,
];

function isCommerce(path) {
  return COMMERCE_PATHS.some((re) => re.test(path));
}

/**
 * @returns {Promise<Response|null>} null = not handled
 */
export async function handleExtendedV2(request, env, authResult, helpers) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/v2/, "");
  const db = env?.LIFE_CODE_DB;
  const { corsHeaders, readJsonBody } = helpers;
  const method = request.method;

  if (!db) return problem(request, 503, "Database Unavailable", "DB missing", corsHeaders);

  if (isCommerce(path)) {
    const { rateLimitHit: commerceRate } = helpers;
    if (typeof commerceRate === "function") {
      const bucket = `v2_commerce:${authResult?.session?.user_id || "anon"}`;
      const hit = await commerceRate(db, bucket, 30, 60);
      if (hit) return rateLimitedProblem(request, hit, "commerce rate limit exceeded", corsHeaders);
    }
    // Drain body so oversized/invalid payloads cannot linger as open requests.
    if (method === "POST" || method === "PUT" || method === "PATCH") {
      try {
        const commerceBody = await readJsonBody(request);
        const unknownCommerce = rejectUnknownKeys(commerceBody, new Set());
        if (unknownCommerce) return problem(request, 400, "Bad Request", unknownCommerce, corsHeaders);
      } catch (e) {
        if (e?.status === 413) {
          return problem(request, 413, "Payload Too Large", jsonBodyErrorDetail(e, "payload too large"), corsHeaders);
        }
        if (e?.status === 400) {
          return problem(request, 400, "Bad Request", jsonBodyErrorDetail(e, "invalid JSON"), corsHeaders);
        }
      }
    } else if (method === "GET" || method === "DELETE" || method === "HEAD") {
      // Commerce reads also refuse unexpected bodies when Content-Length is present.
      const cl = request.headers.get("content-length");
      if (cl != null && cl !== "" && cl !== "0") {
        try {
          await readJsonBody(request);
          return problem(request, 400, "Bad Request", "commerce read must not include a body", corsHeaders);
        } catch (e) {
          if (e?.status === 413) {
            return problem(request, 413, "Payload Too Large", jsonBodyErrorDetail(e, "payload too large"), corsHeaders);
          }
          if (e?.status === 400) {
            return problem(request, 400, "Bad Request", jsonBodyErrorDetail(e, "invalid JSON"), corsHeaders);
          }
        }
      }
    }
    return new Response(
      JSON.stringify(
        {
          type: "https://lifecode.iai.one/problems/waiting-provider",
          title: "Waiting Provider",
          status: 503,
          detail: "Commerce integration waiting for payment provider sandbox; offline ledger schema available",
          provider_status: "WAITING_PROVIDER",
          release_status: "HOLD",
        },
        null,
        2
      ) + "\n",
      {
        status: 503,
        headers: {
          "content-type": "application/problem+json; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
          "referrer-policy": "no-referrer",
          "x-frame-options": "DENY",
          "permissions-policy":
            "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()",
          "cross-origin-resource-policy": "same-site",
          "cross-origin-opener-policy": "same-origin",
          "cross-origin-embedder-policy": "require-corp",
          "x-dns-prefetch-control": "off",
          "x-robots-tag": "noindex, nofollow",
          "x-release-status": "HOLD",
          ...corsHeaders(request),
        },
      }
    );
  }

  // Public-ish catalog (still after auth for protected; health/methods already handled)
  if (method === "GET" && path === "/catalog") {
    const methods = listAvailableMethods().map((m) =>
      projectBoundedJson(m, { depth: 3, maxKeys: 16, maxString: 2048, maxItems: 32 })
    );
    return json(
      request,
      200,
      {
        catalog: methods,
        locales: ["vi", "en"],
        draft_merge: false,
        release_status: "HOLD",
        provider_staging: "NOT_CHECKED",
      },
      corsHeaders
    );
  }

  if (method === "GET" && path === "/lifetime/domains") {
    return json(
      request,
      200,
      {
        domains: [
          { id: "identity", label: "Bản thể" },
          { id: "career", label: "Sự nghiệp" },
          { id: "relationship", label: "Quan hệ" },
          { id: "wealth", label: "Tài chính" },
        ],
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  // GET /methods/{methodId} — public like /methods list
  const methodDetail = path.match(/^\/methods\/([^/]+)$/);
  if (method === "GET" && methodDetail) {
    const methodId = methodDetail[1];
    if (!isPathId(methodId, { min: 2, max: 64 })) {
      return problem(request, 400, "Bad Request", "method_id invalid", corsHeaders);
    }
    const methods = listAvailableMethods();
    const found = methods.find((m) => m.id === methodId || m.method_id === methodId);
    if (!found) return problem(request, 404, "Not Found", `method ${methodId}`, corsHeaders);
    return json(
      request,
      200,
      {
        method: projectBoundedJson(found, { depth: 3, maxKeys: 32, maxString: 2048, maxItems: 32 }),
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  if (!authResult?.authenticated) {
    return null; // let main router emit 401 for unknown protected paths
  }
  const callerUserId = authResult.session.user_id;

  // Admin / ops surfaces — fail closed if OPS_TOKEN unset or header mismatch
  if (path.startsWith("/admin/") || path.startsWith("/operations/")) {
    if (!requireOpsCredential(request, env)) {
      return problem(request, 403, "Forbidden", "ops credential required", corsHeaders);
    }
  }

  if (method === "GET" && path === "/admin/quality") {
    const failedRuns = await db.prepare(`SELECT COUNT(*) AS c FROM analysis_runs WHERE status = 'failed'`).first();
    const failedDeletes = await db.prepare(`SELECT COUNT(*) AS c FROM deletion_jobs WHERE status = 'failed'`).first();
    const openFindings = Number(failedRuns?.c || 0) + Number(failedDeletes?.c || 0);
    return json(
      request,
      200,
      {
        status: openFindings > 0 ? "degraded" : "ok",
        open_findings: openFindings,
        sources: {
          analysis_runs_failed: Number(failedRuns?.c || 0),
          deletion_jobs_failed: Number(failedDeletes?.c || 0),
        },
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  if (method === "GET" && path === "/admin/operations") {
    const queued = await db.prepare(`SELECT COUNT(*) AS c FROM analysis_jobs_outbox WHERE status = 'queued'`).first();
    const leased = await db
      .prepare(`SELECT COUNT(*) AS c FROM analysis_jobs_outbox WHERE lease_owner IS NOT NULL AND status = 'queued'`)
      .first();
    const pendingDeletes = await db.prepare(`SELECT COUNT(*) AS c FROM deletion_jobs WHERE status IN ('pending','running')`).first();
    return json(
      request,
      200,
      {
        queues: {
          analysis_outbox: {
            mode: "leased_consumer",
            queued: Number(queued?.c || 0),
            leased: Number(leased?.c || 0),
          },
          deletion_jobs_open: Number(pendingDeletes?.c || 0),
        },
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  if (method === "POST" && path === "/admin/method-releases") {
    const { rateLimitHit: adminRate } = helpers;
    if (typeof adminRate === "function") {
      const hit = await adminRate(db, `v2_admin_writes:${callerUserId}`, 20, 60);
      if (hit) return rateLimitedProblem(request, hit, "admin write rate limit exceeded", corsHeaders);
    }
    const body = await readJsonBody(request);
    const unknownRelease = rejectUnknownKeys(body, new Set(["method_id", "note"]));
    if (unknownRelease) return problem(request, 400, "Bad Request", unknownRelease, corsHeaders);
    if (body.note != null && (typeof body.note !== "string" || body.note.length > 500 || /[\u0000-\u001f\u007f]/.test(body.note))) {
      return problem(request, 400, "Bad Request", "note must be a string up to 500 chars without control characters", corsHeaders);
    }
    let methodId = null;
    if (body.method_id != null && body.method_id !== "") {
      if (typeof body.method_id !== "string") {
        return problem(request, 400, "Bad Request", "method_id must be a string", corsHeaders);
      }
      methodId = body.method_id.trim();
      if (!/^[a-zA-Z0-9_-]{2,64}$/.test(methodId)) {
        return problem(request, 400, "Bad Request", "method_id must be 2–64 id characters", corsHeaders);
      }
      if (!getMethodRecord(methodId)) {
        return problem(request, 404, "Not Found", `method ${methodId}`, corsHeaders);
      }
    }
    const releaseId = id();
    return json(
      request,
      201,
      {
        id: releaseId,
        status: "draft",
        method_id: methodId,
        persisted: false,
        release_status: "HOLD",
        evidence: "NOT_CHECKED",
        note: "Draft ack only; durable release ledger pending provider governance store",
      },
      corsHeaders
    );
  }
  if (method === "POST" && path === "/admin/country-packs") {
    const { rateLimitHit: adminRate } = helpers;
    if (typeof adminRate === "function") {
      const hit = await adminRate(db, `v2_admin_writes:${callerUserId}`, 20, 60);
      if (hit) return rateLimitedProblem(request, hit, "admin write rate limit exceeded", corsHeaders);
    }
    const body = await readJsonBody(request);
    const unknownPack = rejectUnknownKeys(body, new Set(["country_id", "note"]));
    if (unknownPack) return problem(request, 400, "Bad Request", unknownPack, corsHeaders);
    if (body.note != null && (typeof body.note !== "string" || body.note.length > 500 || /[\u0000-\u001f\u007f]/.test(body.note))) {
      return problem(request, 400, "Bad Request", "note must be a string up to 500 chars without control characters", corsHeaders);
    }
    let countryId = null;
    if (body.country_id != null && body.country_id !== "") {
      if (typeof body.country_id !== "string") {
        return problem(request, 400, "Bad Request", "country_id must be a string", corsHeaders);
      }
      countryId = body.country_id.trim();
      if (!/^[a-zA-Z0-9_-]{2,32}$/.test(countryId)) {
        return problem(request, 400, "Bad Request", "country_id must be 2–32 id characters", corsHeaders);
      }
    }
    return json(
      request,
      202,
      {
        id: id(),
        country_id: countryId,
        status: "review",
        persisted: false,
        release_status: "HOLD",
        evidence: "NOT_CHECKED",
      },
      corsHeaders
    );
  }

  const freeze = path.match(/^\/operations\/method-releases\/([^/]+)\/freeze$/);
  if (method === "POST" && freeze) {
    const { rateLimitHit: freezeRate } = helpers;
    if (typeof freezeRate === "function") {
      const hit = await freezeRate(db, `v2_ops_freeze:${callerUserId}`, 20, 60);
      if (hit) return rateLimitedProblem(request, hit, "freeze rate limit exceeded", corsHeaders);
    }
    if (!/^[a-zA-Z0-9_-]{2,128}$/.test(freeze[1])) {
      return problem(request, 400, "Bad Request", "release_id must be 2–128 id characters", corsHeaders);
    }
    const freezeBody = await readJsonBody(request);
    const unknownFreeze = rejectUnknownKeys(freezeBody, new Set(["reason"]));
    if (unknownFreeze) return problem(request, 400, "Bad Request", unknownFreeze, corsHeaders);
    if (
      freezeBody.reason != null &&
      (typeof freezeBody.reason !== "string" || freezeBody.reason.length > 200 || /[\u0000-\u001f\u007f]/.test(freezeBody.reason))
    ) {
      return problem(request, 400, "Bad Request", "reason must be a string up to 200 chars without control characters", corsHeaders);
    }
    return json(
      request,
      200,
      {
        release_id: freeze[1],
        status: "frozen_ack",
        persisted: false,
        release_status: "HOLD",
        evidence: "NOT_CHECKED",
        note: "Freeze ack only; no durable release ledger in local runtime",
      },
      corsHeaders
    );
  }
  const impact = path.match(/^\/operations\/method-releases\/([^/]+)\/impact$/);
  if (method === "GET" && impact) {
    if (!/^[a-zA-Z0-9_-]{2,128}$/.test(impact[1])) {
      return problem(request, 400, "Bad Request", "release_id must be 2–128 id characters", corsHeaders);
    }
    // Refuse inventory-wide counts as "impacted" — binding release→subject is NOT_CHECKED.
    return json(
      request,
      200,
      {
        release_id: impact[1],
        impacted_subjects: null,
        impacted_reports: null,
        estimate_status: "NOT_CHECKED",
        release_status: "HOLD",
        evidence: "NOT_CHECKED",
        note: "Impact estimate withheld until release→subject binding exists",
      },
      corsHeaders
    );
  }

  // Method governance helpers
  const preview = path.match(/^\/methods\/([^/]+)\/preview$/);
  if (method === "POST" && preview) {
    const { rateLimitHit: previewRate } = helpers;
    if (typeof previewRate === "function") {
      const hit = await previewRate(db, `v2_method_preview:${callerUserId}`, 40, 60);
      if (hit) return rateLimitedProblem(request, hit, "method preview rate limit exceeded", corsHeaders);
    }
    const methodId = preview[1];
    if (!isPathId(methodId, { min: 2, max: 64 })) {
      return problem(request, 400, "Bad Request", "method_id invalid", corsHeaders);
    }
    if (!getMethodRecord(methodId)) {
      return problem(request, 404, "Not Found", `method ${methodId}`, corsHeaders);
    }
    const body = await readJsonBody(request);
    const unknownPreview = rejectUnknownKeys(body, new Set(["input"]));
    if (unknownPreview) return problem(request, 400, "Bad Request", unknownPreview, corsHeaders);
    // Require explicit `input` — never treat the whole request body as method input.
    if (body.input == null || typeof body.input !== "object" || Array.isArray(body.input)) {
      return problem(request, 400, "Bad Request", "preview requires a plain object `input`", corsHeaders);
    }
    const inputSan = sanitizeShallowScalars(body.input, { label: "preview input", maxKeys: 32, maxString: 2048 });
    if (!inputSan.ok) return problem(request, 400, "Bad Request", inputSan.detail, corsHeaders);
    const encoded = JSON.stringify(inputSan.value);
    if (encoded.length > 16384) {
      return problem(request, 413, "Payload Too Large", "preview input exceeds 16KiB", corsHeaders);
    }
    const exec = safeExecute(methodId, inputSan.value);
    if (!exec.ok) return problem(request, 400, "Bad Request", exec.detail, corsHeaders);
    return json(
      request,
      200,
      {
        method_id: methodId,
        preview: projectBoundedJson(exec.result, { depth: 5, maxKeys: 64, maxString: 8192, maxItems: 64 }),
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  const deps = path.match(/^\/methods\/([^/]+)\/dependencies$/);
  if (method === "GET" && deps) {
    if (!isPathId(deps[1], { min: 2, max: 64 })) {
      return problem(request, 400, "Bad Request", "method_id invalid", corsHeaders);
    }
    const rec = getMethodRecord(deps[1]);
    if (!rec) return problem(request, 404, "Not Found", `method ${deps[1]}`, corsHeaders);
    return json(
      request,
      200,
      {
        method_id: deps[1],
        dependencies: projectBoundedJson(rec.dependencies || [], { depth: 3, maxKeys: 16, maxString: 128, maxItems: 32 }),
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  const vectors = path.match(/^\/methods\/([^/]+)\/test-vectors$/);
  if (method === "GET" && vectors) {
    if (!isPathId(vectors[1], { min: 2, max: 64 })) {
      return problem(request, 400, "Bad Request", "method_id invalid", corsHeaders);
    }
    const rec = getMethodRecord(vectors[1]);
    if (!rec) return problem(request, 404, "Not Found", `method ${vectors[1]}`, corsHeaders);
    return json(
      request,
      200,
      {
        method_id: vectors[1],
        vectors: projectBoundedJson(rec.test_vectors || [], { depth: 4, maxKeys: 16, maxString: 2048, maxItems: 32 }),
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  const conflicts = path.match(/^\/methods\/([^/]+)\/source-conflicts$/);
  if (method === "GET" && conflicts) {
    if (!isPathId(conflicts[1], { min: 2, max: 64 })) {
      return problem(request, 400, "Bad Request", "method_id invalid", corsHeaders);
    }
    const rec = getMethodRecord(conflicts[1]);
    if (!rec) return problem(request, 404, "Not Found", `method ${conflicts[1]}`, corsHeaders);
    return json(
      request,
      200,
      {
        method_id: conflicts[1],
        conflicts: projectBoundedJson(rec.source_conflicts || [], { depth: 3, maxKeys: 16, maxString: 2048, maxItems: 32 }),
        review_status: "HOLD",
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  const versions = path.match(/^\/methods\/([^/]+)\/versions$/);
  if (method === "GET" && versions) {
    if (!isPathId(versions[1], { min: 2, max: 64 })) {
      return problem(request, 400, "Bad Request", "method_id invalid", corsHeaders);
    }
    const rec = getMethodRecord(versions[1]);
    if (!rec) return problem(request, 404, "Not Found", `method ${versions[1]}`, corsHeaders);
    return json(
      request,
      200,
      {
        method_id: versions[1],
        versions: [{ id: rec.version, status: "active", tier: rec.tier, release_status: "HOLD" }],
      },
      corsHeaders
    );
  }

  // Numbers / symbolic
  if (method === "GET" && path === "/numbers/bat-cuc/table") {
    return json(
      request,
      200,
      {
        table: "bat_cuc_8_stars",
        stars: ["SINH_KHI", "THIEN_Y", "DIEN_NIEN", "PHUC_VI", "HOA_HAI", "LUC_SAT", "NGU_QUY", "TUYET_MENH"],
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  if (
    method === "POST" &&
    (path === "/numbers/numerology-full" ||
      path === "/numbers/bat-cuc" ||
      path === "/numbers/psychomatrix" ||
      path === "/numbers/compare" ||
      path === "/names/compare" ||
      path === "/lifetime/compose")
  ) {
    const { rateLimitHit: computeRate } = helpers;
    if (typeof computeRate === "function") {
      const hit = await computeRate(db, `v2_compute:${callerUserId}`, 60, 60);
      if (hit) return rateLimitedProblem(request, hit, "compute rate limit exceeded", corsHeaders);
    }
  }

  if (method === "POST" && path === "/numbers/numerology-full") {
    const body = await readJsonBody(request);
    const unknownNum = rejectUnknownKeys(body, new Set(["full_name", "fullName", "birth_date", "birthDate", "y_policy"]));
    if (unknownNum) return problem(request, 400, "Bad Request", unknownNum, corsHeaders);
    const fullName = body.full_name || body.fullName;
    const birthDate = body.birth_date || body.birthDate;
    const bad = requireNameDate(fullName, birthDate);
    if (bad) return problem(request, 400, "Bad Request", bad, corsHeaders);
    const yPolicy = body.y_policy == null || body.y_policy === "" ? "auto" : body.y_policy;
    if (typeof yPolicy !== "string" || !["auto", "vowel", "consonant"].includes(yPolicy)) {
      return problem(request, 400, "Bad Request", "y_policy must be auto|vowel|consonant", corsHeaders);
    }
    const exec = safeExecute("NUM23", {
      full_name: String(fullName).trim(),
      birth_date: birthDate,
      y_policy: yPolicy,
    });
    if (!exec.ok) return problem(request, 400, "Bad Request", exec.detail, corsHeaders);
    return json(
      request,
      200,
      {
        result: projectBoundedJson(exec.result, { depth: 5, maxKeys: 64, maxString: 8192, maxItems: 64 }),
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  if (method === "POST" && path === "/numbers/bat-cuc") {
    const body = await readJsonBody(request);
    const unknownBat = rejectUnknownKeys(body, new Set(["digits"]));
    if (unknownBat) return problem(request, 400, "Bad Request", unknownBat, corsHeaders);
    const digits = requireBatCucDigits(body.digits);
    if (!digits.ok) return problem(request, 400, "Bad Request", digits.detail, corsHeaders);
    const exec = safeExecute("BAT_CUC", { digits: digits.digits });
    if (!exec.ok) return problem(request, 400, "Bad Request", exec.detail, corsHeaders);
    return json(
      request,
      200,
      {
        result: projectBoundedJson(exec.result, { depth: 5, maxKeys: 64, maxString: 8192, maxItems: 64 }),
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  if (method === "POST" && path === "/numbers/psychomatrix") {
    const psychoBody = await readJsonBody(request);
    const unknownPsycho = rejectUnknownKeys(psychoBody, new Set());
    if (unknownPsycho) return problem(request, 400, "Bad Request", unknownPsycho, corsHeaders);
    return problem(
      request,
      501,
      "Waiting Method Source",
      "Psychomatrix not in L1 closed registry; refuse fabricated output",
      corsHeaders
    );
  }
  if (method === "POST" && path === "/numbers/compare") {
    const body = await readJsonBody(request);
    const unknownNumCmp = rejectUnknownKeys(body, new Set(["left", "right", "a", "b"]));
    if (unknownNumCmp) return problem(request, 400, "Bad Request", unknownNumCmp, corsHeaders);
    const leftSide = body.left || body.a;
    const rightSide = body.right || body.b;
    if (leftSide == null || typeof leftSide !== "object" || Array.isArray(leftSide)) {
      return problem(request, 400, "Bad Request", "left must be an object with full_name and birth_date", corsHeaders);
    }
    if (rightSide == null || typeof rightSide !== "object" || Array.isArray(rightSide)) {
      return problem(request, 400, "Bad Request", "right must be an object with full_name and birth_date", corsHeaders);
    }
    const unknownLeft = rejectUnknownKeys(leftSide, new Set(["full_name", "birth_date"]));
    if (unknownLeft) return problem(request, 400, "Bad Request", `left: ${unknownLeft}`, corsHeaders);
    const unknownRight = rejectUnknownKeys(rightSide, new Set(["full_name", "birth_date"]));
    if (unknownRight) return problem(request, 400, "Bad Request", `right: ${unknownRight}`, corsHeaders);
    const leftName = leftSide.full_name;
    const leftBirth = leftSide.birth_date;
    const rightName = rightSide.full_name;
    const rightBirth = rightSide.birth_date;
    const leftBad = requireNameDate(leftName, leftBirth);
    if (leftBad) return problem(request, 400, "Bad Request", `left: ${leftBad}`, corsHeaders);
    const rightBad = requireNameDate(rightName, rightBirth);
    if (rightBad) return problem(request, 400, "Bad Request", `right: ${rightBad}`, corsHeaders);
    const leftExec = safeExecute("NUM23", { full_name: leftName.trim(), birth_date: leftBirth });
    const rightExec = safeExecute("NUM23", { full_name: rightName.trim(), birth_date: rightBirth });
    if (!leftExec.ok) return problem(request, 400, "Bad Request", leftExec.detail, corsHeaders);
    if (!rightExec.ok) return problem(request, 400, "Bad Request", rightExec.detail, corsHeaders);
    const left = leftExec.result;
    const right = rightExec.result;
    const leftComponents = projectBoundedJson(left.components, { depth: 4, maxKeys: 64, maxString: 2048, maxItems: 32 });
    const rightComponents = projectBoundedJson(right.components, { depth: 4, maxKeys: 64, maxString: 2048, maxItems: 32 });
    return json(
      request,
      200,
      {
        comparison_id: id(),
        method_id: "NUM23",
        left: leftComponents,
        right: rightComponents,
        delta: {
          life_path: left.components?.life_path !== right.components?.life_path,
          destiny_expression: left.components?.destiny_expression !== right.components?.destiny_expression,
        },
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  if (method === "POST" && path === "/names/compare") {
    const body = await readJsonBody(request);
    const unknownNameCmp = rejectUnknownKeys(
      body,
      new Set(["birth_date", "birthDate", "left", "right", "a", "b", "name_a", "name_b"])
    );
    if (unknownNameCmp) return problem(request, 400, "Bad Request", unknownNameCmp, corsHeaders);
    const birth = body.birth_date || body.birthDate;
    const leftName = body.left || body.a || body.name_a;
    const rightName = body.right || body.b || body.name_b;
    if (typeof leftName !== "string") {
      return problem(request, 400, "Bad Request", "left must be a string name", corsHeaders);
    }
    if (typeof rightName !== "string") {
      return problem(request, 400, "Bad Request", "right must be a string name", corsHeaders);
    }
    const leftBad = requireNameDate(leftName, birth);
    if (leftBad) return problem(request, 400, "Bad Request", `left: ${leftBad}`, corsHeaders);
    const rightBad = requireNameDate(rightName, birth);
    if (rightBad) return problem(request, 400, "Bad Request", `right: ${rightBad}`, corsHeaders);
    const leftExec = safeExecute("NUM23", { full_name: leftName.trim(), birth_date: birth });
    const rightExec = safeExecute("NUM23", { full_name: rightName.trim(), birth_date: birth });
    if (!leftExec.ok) return problem(request, 400, "Bad Request", leftExec.detail, corsHeaders);
    if (!rightExec.ok) return problem(request, 400, "Bad Request", rightExec.detail, corsHeaders);
    const left = leftExec.result;
    const right = rightExec.result;
    return json(
      request,
      200,
      {
        comparison_id: id(),
        method_id: "NUM23",
        left: { destiny_expression: left.components.destiny_expression, soul_urge: left.components.soul_urge },
        right: { destiny_expression: right.components.destiny_expression, soul_urge: right.components.soul_urge },
        same_destiny: left.components.destiny_expression === right.components.destiny_expression,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  if (method === "POST" && path === "/lifetime/compose") {
    const body = await readJsonBody(request);
    const unknownCompose = rejectUnknownKeys(
      body,
      new Set(["full_name", "fullName", "birth_date", "birthDate", "y_policy", "digits"])
    );
    if (unknownCompose) return problem(request, 400, "Bad Request", unknownCompose, corsHeaders);
    const fullName = body.full_name || body.fullName;
    const birthDate = body.birth_date || body.birthDate;
    const bad = requireNameDate(fullName, birthDate);
    if (bad) return problem(request, 400, "Bad Request", bad, corsHeaders);
    const yPolicy = body.y_policy == null || body.y_policy === "" ? "auto" : body.y_policy;
    if (typeof yPolicy !== "string" || !["auto", "vowel", "consonant"].includes(yPolicy)) {
      return problem(request, 400, "Bad Request", "y_policy must be auto|vowel|consonant", corsHeaders);
    }
    const num23Exec = safeExecute("NUM23", {
      full_name: String(fullName).trim(),
      birth_date: birthDate,
      y_policy: yPolicy,
    });
    if (!num23Exec.ok) return problem(request, 400, "Bad Request", num23Exec.detail, corsHeaders);
    const digits = requireBatCucDigits(body.digits || birthDate);
    if (!digits.ok) return problem(request, 400, "Bad Request", digits.detail, corsHeaders);
    const batExec = safeExecute("BAT_CUC", { digits: digits.digits });
    if (!batExec.ok) return problem(request, 400, "Bad Request", batExec.detail, corsHeaders);
    return json(
      request,
      200,
      {
        composition_id: id(),
        methods: ["NUM23", "BAT_CUC"],
        num23: projectBoundedJson(num23Exec.result.components, { depth: 4, maxKeys: 64, maxString: 2048, maxItems: 32 }),
        bat_cuc: projectBoundedJson(batExec.result.summary, { depth: 4, maxKeys: 32, maxString: 2048, maxItems: 32 }),
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  // Support / automation / academy / practice / org / territory (non-commerce)
  if (method === "GET" && path === "/support/tickets") {
    const rows = await db
      .prepare(`SELECT id, subject, status, created_at FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`)
      .bind(callerUserId)
      .all();
    return json(
      request,
      200,
      {
        tickets: (rows.results || []).map((t) => ({
          id: t.id,
          subject: typeof t.subject === "string" ? t.subject.slice(0, 200) : null,
          status: t.status || null,
          created_at: t.created_at || null,
        })),
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  if (method === "POST" && path === "/support/tickets") {
    const { rateLimitHit } = helpers;
    if (typeof rateLimitHit === "function") {
      const hit = await rateLimitHit(db, `v2_support_tickets:${callerUserId}`, 20, 60);
      if (hit) return rateLimitedProblem(request, hit, "support ticket rate limit exceeded", corsHeaders);
    }
    const body = await readJsonBody(request);
    const unknownTicket = rejectUnknownKeys(body, new Set(["subject"]));
    if (unknownTicket) return problem(request, 400, "Bad Request", unknownTicket, corsHeaders);
    if (body.subject != null && typeof body.subject !== "string") {
      return problem(request, 400, "Bad Request", "ticket subject must be a string", corsHeaders);
    }
    const subjectText = typeof body.subject === "string" && body.subject.trim() ? body.subject.trim() : "support";
    if (!subjectText || subjectText.length > 200) {
      return problem(request, 400, "Bad Request", "ticket subject required (1–200 chars)", corsHeaders);
    }
    if (/[\u0000-\u001f\u007f]/.test(subjectText)) {
      return problem(request, 400, "Bad Request", "ticket subject contains control characters", corsHeaders);
    }
    const ticketId = id();
    const now = new Date().toISOString();
    await db
      .prepare(`INSERT INTO support_tickets (id, user_id, subject, status, created_at) VALUES (?, ?, ?, 'open', ?)`)
      .bind(ticketId, callerUserId, subjectText, now)
      .run();
    return json(request, 201, { id: ticketId, status: "open", release_status: "HOLD" }, corsHeaders);
  }
  const ticketGet = path.match(/^\/support\/tickets\/([^/]+)$/);
  if (method === "GET" && ticketGet) {
    if (!isPathId(ticketGet[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "ticket_id invalid", corsHeaders);
    }
    const row = await db.prepare("SELECT * FROM support_tickets WHERE id = ?").bind(ticketGet[1]).first();
    if (!row) return problem(request, 404, "Not Found", "ticket", corsHeaders);
    if (row.user_id !== callerUserId) {
      return problem(request, 403, "Forbidden", "ticket owner only", corsHeaders);
    }
    return json(
      request,
      200,
      {
        id: row.id,
        subject: typeof row.subject === "string" ? row.subject.slice(0, 200) : null,
        status: typeof row.status === "string" ? row.status.slice(0, 32) : null,
        created_at: row.created_at || null,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  if (method === "POST" && path === "/automations") {
    const { rateLimitHit } = helpers;
    if (typeof rateLimitHit === "function") {
      const hit = await rateLimitHit(db, `v2_automations:${callerUserId}`, 20, 60);
      if (hit) return rateLimitedProblem(request, hit, "automation create rate limit exceeded", corsHeaders);
    }
    const body = await readJsonBody(request);
    const unknownAuto = rejectUnknownKeys(body, new Set(["name"]));
    if (unknownAuto) return problem(request, 400, "Bad Request", unknownAuto, corsHeaders);
    if (body.name != null && typeof body.name !== "string") {
      return problem(request, 400, "Bad Request", "automation name must be a string", corsHeaders);
    }
    const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : "automation";
    if (!name || name.length > 120) {
      return problem(request, 400, "Bad Request", "automation name required (1–120 chars)", corsHeaders);
    }
    if (/[\u0000-\u001f\u007f]/.test(name)) {
      return problem(request, 400, "Bad Request", "automation name contains control characters", corsHeaders);
    }
    const autoId = id();
    const now = new Date().toISOString();
    await db
      .prepare(`INSERT INTO automations (id, user_id, name, status, created_at, stopped_at) VALUES (?, ?, ?, 'active', ?, NULL)`)
      .bind(autoId, callerUserId, name, now)
      .run();
    return json(request, 201, { id: autoId, status: "active", release_status: "HOLD" }, corsHeaders);
  }
  const autoOne = path.match(/^\/automations\/([^/]+)$/);
  if ((method === "GET" || method === "DELETE") && autoOne) {
    if (!isPathId(autoOne[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "automation_id invalid", corsHeaders);
    }
  }
  if (method === "GET" && autoOne) {
    const row = await db.prepare("SELECT * FROM automations WHERE id = ?").bind(autoOne[1]).first();
    if (!row) return problem(request, 404, "Not Found", "automation", corsHeaders);
    if (row.user_id !== callerUserId) {
      return problem(request, 403, "Forbidden", "automation owner only", corsHeaders);
    }
    return json(
      request,
      200,
      {
        id: row.id,
        name: typeof row.name === "string" ? row.name.slice(0, 120) : null,
        status: row.status || null,
        created_at: row.created_at || null,
        stopped_at: row.stopped_at || null,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  if (method === "DELETE" && autoOne) {
    const row = await db.prepare("SELECT * FROM automations WHERE id = ?").bind(autoOne[1]).first();
    if (!row) return problem(request, 404, "Not Found", "automation", corsHeaders);
    if (row.user_id !== callerUserId) {
      return problem(request, 403, "Forbidden", "automation owner only", corsHeaders);
    }
    const now = new Date().toISOString();
    await db.prepare(`UPDATE automations SET status = 'stopped', stopped_at = ? WHERE id = ?`).bind(now, autoOne[1]).run();
    return json(request, 200, { id: autoOne[1], status: "stopped", release_status: "HOLD" }, corsHeaders);
  }
  if (method === "GET" && path === "/practice/cases") {
    return json(
      request,
      200,
      { cases: [], release_status: "HOLD", evidence: "NOT_CHECKED", note: "Practice case catalog not seeded locally" },
      corsHeaders
    );
  }
  const caseDetail = path.match(/^\/practice\/cases\/([^/]+)$/);
  if (method === "GET" && caseDetail) {
    if (!isPathId(caseDetail[1])) return problem(request, 400, "Bad Request", "case_id invalid", corsHeaders);
    return problem(request, 404, "Not Found", "case not seeded", corsHeaders);
  }
  if (method === "GET" && path === "/academy/courses") {
    return json(
      request,
      200,
      { courses: [], release_status: "HOLD", evidence: "NOT_CHECKED", note: "Academy course catalog not seeded locally" },
      corsHeaders
    );
  }
  if (method === "POST" && path === "/academy/assignments") {
    const { rateLimitHit: academyRate } = helpers;
    if (typeof academyRate === "function") {
      const hit = await academyRate(db, `v2_academy:${callerUserId}`, 20, 60);
      if (hit) return rateLimitedProblem(request, hit, "academy assignment rate limit exceeded", corsHeaders);
    }
    const body = await readJsonBody(request);
    const unknownAssign = rejectUnknownKeys(body, new Set(["course_id"]));
    if (unknownAssign) return problem(request, 400, "Bad Request", unknownAssign, corsHeaders);
    let courseId = null;
    if (body.course_id != null && body.course_id !== "") {
      if (typeof body.course_id !== "string") {
        return problem(request, 400, "Bad Request", "course_id must be a string", corsHeaders);
      }
      courseId = body.course_id.trim();
      if (!/^[a-zA-Z0-9_-]{2,64}$/.test(courseId)) {
        return problem(request, 400, "Bad Request", "course_id must be 2–64 id characters", corsHeaders);
      }
    }
    const assignmentId = id();
    return json(
      request,
      201,
      {
        id: assignmentId,
        status: "assigned",
        requested_by: callerUserId,
        course_id: courseId,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  if (method === "GET" && path === "/automations") {
    const rows = await db
      .prepare(
        `SELECT id, name, status, created_at, stopped_at FROM automations WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`
      )
      .bind(callerUserId)
      .all();
    return json(
      request,
      200,
      {
        automations: (rows.results || []).map((a) => ({
          id: a.id,
          name: typeof a.name === "string" ? a.name.slice(0, 120) : null,
          status: a.status || null,
          created_at: a.created_at || null,
          stopped_at: a.stopped_at || null,
        })),
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  const cert = path.match(/^\/certificates\/([^/]+)$/);
  if (method === "GET" && cert) {
    if (!isPathId(cert[1])) return problem(request, 400, "Bad Request", "certificate_id invalid", corsHeaders);
    return json(
      request,
      200,
      {
        certificate_id: cert[1],
        valid: false,
        reason: "not_issued",
        release_status: "HOLD",
        evidence: "NOT_CHECKED",
        note: "Certificate ledger pending academy domain; do not treat as issuance proof",
      },
      corsHeaders
    );
  }
  const org = path.match(/^\/organizations\/([^/]+)\/overview$/);
  if (method === "GET" && org) {
    if (!isPathId(org[1])) return problem(request, 400, "Bad Request", "organization_id invalid", corsHeaders);
    return json(
      request,
      200,
      {
        organization_id: org[1],
        membership: "unverified",
        members: null,
        release_status: "HOLD",
        evidence: "NOT_CHECKED",
        note: "Organization domain pending AF-24; no membership proof in local runtime",
      },
      corsHeaders
    );
  }
  const partner = path.match(/^\/partners\/([^/]+)$/);
  if (method === "GET" && partner) {
    if (!isPathId(partner[1])) return problem(request, 400, "Bad Request", "partner_id invalid", corsHeaders);
    return json(
      request,
      200,
      {
        partner_id: partner[1],
        status: "unknown",
        membership: "unverified",
        release_status: "HOLD",
        evidence: "NOT_CHECKED",
      },
      corsHeaders
    );
  }
  const countryElig = path.match(/^\/country-packs\/([^/]+)\/eligibility$/);
  if (method === "GET" && countryElig) {
    if (!isPathId(countryElig[1], { min: 2, max: 32 })) {
      return problem(request, 400, "Bad Request", "country_id invalid", corsHeaders);
    }
    return json(
      request,
      200,
      {
        country_id: countryElig[1],
        eligible: false,
        release_status: "HOLD",
        evidence: "NOT_CHECKED",
        note: "Eligibility engine pending territory/legal pack binding",
      },
      corsHeaders
    );
  }
  const productElig = path.match(/^\/products\/([^/]+)\/eligibility$/);
  if (method === "GET" && productElig) {
    if (!isPathId(productElig[1])) return problem(request, 400, "Bad Request", "product_id invalid", corsHeaders);
    return json(
      request,
      200,
      {
        product_id: productElig[1],
        eligible: false,
        release_status: "HOLD",
        evidence: "NOT_CHECKED",
        note: "Product eligibility pending commerce + pack binding",
      },
      corsHeaders
    );
  }
  const territory = path.match(/^\/territories\/([^/]+)\/release-gates$/);
  if (method === "GET" && territory) {
    if (!isPathId(territory[1])) return problem(request, 400, "Bad Request", "territory_id invalid", corsHeaders);
    return json(
      request,
      200,
      {
        territory_id: territory[1],
        gates: [
          { id: "legal", status: "HOLD", evidence: "NOT_CHECKED" },
          { id: "method", status: "HOLD", evidence: "NOT_CHECKED" },
          { id: "privacy", status: "HOLD", evidence: "NOT_CHECKED" },
        ],
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  if (method === "POST" && path === "/legacy-transfers") {
    const { rateLimitHit: legacyRate } = helpers;
    if (typeof legacyRate === "function") {
      const hit = await legacyRate(db, `v2_legacy_transfers:${callerUserId}`, 5, 60);
      if (hit) return rateLimitedProblem(request, hit, "legacy transfer rate limit exceeded", corsHeaders);
    }
    const body = await readJsonBody(request);
    const tid = id();
    const now = new Date().toISOString();
    const reserved = new Set(["requested_by", "received_at", "payload"]);
    let rawUser = body.payload;
    if (rawUser == null) {
      rawUser = {};
      for (const [k, v] of Object.entries(body || {})) {
        if (reserved.has(k)) continue;
        rawUser[k] = v;
      }
    }
    if (typeof rawUser !== "object" || Array.isArray(rawUser)) {
      return problem(request, 400, "Bad Request", "legacy transfer payload must be a plain object", corsHeaders);
    }
    const keys = Object.keys(rawUser);
    if (keys.length > 64) {
      return problem(request, 400, "Bad Request", "legacy transfer payload exceeds 64 keys", corsHeaders);
    }
    const userPayload = {};
    for (const k of keys) {
      if (typeof k !== "string" || k.length > 64 || !/^[a-zA-Z0-9_.:-]+$/.test(k)) {
        return problem(request, 400, "Bad Request", "legacy transfer payload key invalid", corsHeaders);
      }
      const v = rawUser[k];
      if (v == null || typeof v === "number" || typeof v === "boolean") {
        userPayload[k] = v;
        continue;
      }
      if (typeof v === "string") {
        if (v.length > 4096) {
          return problem(request, 413, "Payload Too Large", "legacy transfer field exceeds 4KiB", corsHeaders);
        }
        if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)) {
          return problem(request, 400, "Bad Request", "legacy transfer field contains control characters", corsHeaders);
        }
        userPayload[k] = v;
        continue;
      }
      return problem(request, 400, "Bad Request", "legacy transfer payload values must be scalar", corsHeaders);
    }
    const sealed = { payload: userPayload, requested_by: callerUserId, received_at: now };
    const encoded = JSON.stringify(sealed);
    if (encoded.length > 65536) {
      return problem(request, 413, "Payload Too Large", "legacy transfer exceeds 64KiB", corsHeaders);
    }
    await db
      .prepare(`INSERT INTO legacy_transfers (id, payload_json, status, created_at) VALUES (?, ?, 'received', ?)`)
      .bind(tid, encoded, now)
      .run();
    return json(
      request,
      201,
      { id: tid, status: "received", requested_by: callerUserId, release_status: "HOLD" },
      corsHeaders
    );
  }
  const legacyGet = path.match(/^\/legacy-transfers\/([^/]+)$/);
  if (method === "GET" && legacyGet) {
    if (!isPathId(legacyGet[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "legacy_transfer_id invalid", corsHeaders);
    }
    const row = await db.prepare("SELECT * FROM legacy_transfers WHERE id = ?").bind(legacyGet[1]).first();
    if (!row) return problem(request, 404, "Not Found", "legacy transfer", corsHeaders);
    let sealed = {};
    try {
      sealed = JSON.parse(row.payload_json || "{}");
    } catch {
      sealed = {};
    }
    if (sealed.requested_by !== callerUserId) {
      return problem(request, 403, "Forbidden", "legacy transfer owner only", corsHeaders);
    }
    const rawUserPayload =
      sealed.payload && typeof sealed.payload === "object" && !Array.isArray(sealed.payload)
        ? sealed.payload
        : Object.fromEntries(
            Object.entries(sealed).filter(([k]) => k !== "requested_by" && k !== "received_at" && k !== "payload")
          );
    return json(
      request,
      200,
      {
        id: row.id,
        status: row.status,
        created_at: row.created_at,
        requested_by: sealed.requested_by,
        payload: projectShallowScalars(rawUserPayload, { maxKeys: 64, maxString: 2048 }),
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  // Jobs / results / bundles
  const jobStatus = path.match(/^\/jobs\/([^/]+)$/);
  if (method === "GET" && jobStatus) {
    if (!isPathId(jobStatus[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "job_id invalid", corsHeaders);
    }
    const outbox = await db.prepare("SELECT * FROM analysis_jobs_outbox WHERE id = ? OR run_id = ?").bind(jobStatus[1], jobStatus[1]).first();
    if (!outbox) return problem(request, 404, "Not Found", "job", corsHeaders);
    const run = await db.prepare("SELECT * FROM analysis_runs WHERE id = ?").bind(outbox.run_id).first();
    if (!run) return problem(request, 404, "Not Found", "job run", corsHeaders);
    const jobAccess = await assertSubjectAccess(db, {
      callerUserId,
      subjectId: run.subject_id,
      resource: "analysis",
      action: "read",
    });
    if (!jobAccess.ok) return problem(request, jobAccess.status, jobAccess.title, jobAccess.detail, corsHeaders);
    // Redact lease/payload internals — clients only need status timeline fields.
    return json(
      request,
      200,
      {
        id: outbox.id,
        run_id: outbox.run_id,
        event_type: outbox.event_type || null,
        status: outbox.status,
        attempt_count: outbox.attempt_count ?? null,
        created_at: outbox.created_at,
        processed_at: outbox.processed_at || null,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  const resultGet = path.match(/^\/results\/([^/]+)$/);
  if (method === "GET" && resultGet) {
    if (!isPathId(resultGet[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "result_id invalid", corsHeaders);
    }
    const run = await db.prepare("SELECT * FROM analysis_runs WHERE id = ?").bind(resultGet[1]).first();
    if (!run) return problem(request, 404, "Not Found", "result", corsHeaders);
    const access = await assertSubjectAccess(db, { callerUserId, subjectId: run.subject_id, resource: "analysis", action: "read" });
    if (!access.ok) return problem(request, access.status, access.title, access.detail, corsHeaders);
    if (run.status !== "completed") {
      return problem(request, 409, "Not Ready", `Run status is ${run.status}`, corsHeaders);
    }
    let parsedResults = null;
    try {
      parsedResults = run.results_json ? JSON.parse(run.results_json) : null;
    } catch {
      parsedResults = null;
    }
    const results = projectL1ResultsEnvelope(parsedResults);
    return json(
      request,
      200,
      {
        id: run.id,
        status: run.status,
        subject_id: run.subject_id,
        completed_at: run.completed_at || null,
        results,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  if (method === "POST" && path === "/analysis-runs/compare") {
    const { rateLimitHit: cmpRate } = helpers;
    if (typeof cmpRate === "function") {
      const hit = await cmpRate(db, `v2_analysis_compare:${callerUserId}`, 30, 60);
      if (hit) return rateLimitedProblem(request, hit, "analysis compare rate limit exceeded", corsHeaders);
    }
    const body = await readJsonBody(request);
    const unknownCompare = rejectUnknownKeys(body, new Set(["left_run_id", "right_run_id", "left", "right"]));
    if (unknownCompare) return problem(request, 400, "Bad Request", unknownCompare, corsHeaders);
    const leftId = body.left_run_id || body.left;
    const rightId = body.right_run_id || body.right;
    if (!leftId || !rightId) {
      return problem(request, 400, "Bad Request", "left_run_id and right_run_id required", corsHeaders);
    }
    if (
      typeof leftId !== "string" ||
      typeof rightId !== "string" ||
      !/^[a-zA-Z0-9_-]{8,128}$/.test(leftId) ||
      !/^[a-zA-Z0-9_-]{8,128}$/.test(rightId)
    ) {
      return problem(request, 400, "Bad Request", "left_run_id and right_run_id must be id strings", corsHeaders);
    }
    const leftRun = await db.prepare("SELECT * FROM analysis_runs WHERE id = ?").bind(leftId).first();
    const rightRun = await db.prepare("SELECT * FROM analysis_runs WHERE id = ?").bind(rightId).first();
    if (!leftRun || !rightRun) return problem(request, 404, "Not Found", "run", corsHeaders);
    const leftAccess = await assertSubjectAccess(db, {
      callerUserId,
      subjectId: leftRun.subject_id,
      resource: "analysis",
      action: "read",
    });
    if (!leftAccess.ok) return problem(request, leftAccess.status, leftAccess.title, leftAccess.detail, corsHeaders);
    const rightAccess = await assertSubjectAccess(db, {
      callerUserId,
      subjectId: rightRun.subject_id,
      resource: "analysis",
      action: "read",
    });
    if (!rightAccess.ok) return problem(request, rightAccess.status, rightAccess.title, rightAccess.detail, corsHeaders);
    if (leftRun.subject_id !== rightRun.subject_id) {
      return problem(request, 400, "Bad Request", "compare requires runs on the same subject", corsHeaders);
    }
    const parseMethods = (run) => {
      try {
        const parsed = JSON.parse(run.method_ids_json || "[]");
        if (!Array.isArray(parsed)) return [];
        return parsed
          .filter((m) => typeof m === "string" && /^[a-zA-Z0-9_-]{2,64}$/.test(m))
          .slice(0, 32);
      } catch {
        return [];
      }
    };
    const claimCount = async (runId) => {
      const row = await db.prepare("SELECT COUNT(*) AS c FROM claim_graph_entries WHERE run_id = ?").bind(runId).first();
      return Number(row?.c || 0);
    };
    const leftMethods = parseMethods(leftRun);
    const rightMethods = parseMethods(rightRun);
    const leftClaims = await claimCount(leftId);
    const rightClaims = await claimCount(rightId);
    return json(
      request,
      200,
      {
        compare_id: id(),
        left: leftId,
        right: rightId,
        diff: {
          status_changed: leftRun.status !== rightRun.status,
          status: { left: leftRun.status, right: rightRun.status },
          profile_version_changed: leftRun.profile_version_id !== rightRun.profile_version_id,
          methods: {
            left: leftMethods,
            right: rightMethods,
            only_left: leftMethods.filter((m) => !rightMethods.includes(m)),
            only_right: rightMethods.filter((m) => !leftMethods.includes(m)),
          },
          claims: { left: leftClaims, right: rightClaims, delta: rightClaims - leftClaims },
        },
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  const runTrace = path.match(/^\/analysis-runs\/([^/]+)\/trace$/);
  if (method === "GET" && runTrace) {
    if (!isPathId(runTrace[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "run_id invalid", corsHeaders);
    }
    const run = await db.prepare("SELECT * FROM analysis_runs WHERE id = ?").bind(runTrace[1]).first();
    if (!run) return problem(request, 404, "Not Found", "run", corsHeaders);
    const a = await assertSubjectAccess(db, { callerUserId, subjectId: run.subject_id, resource: "analysis", action: "read" });
    if (!a.ok) return problem(request, a.status, a.title, a.detail, corsHeaders);
    const outbox = await db.prepare("SELECT id, status, created_at, processed_at FROM analysis_jobs_outbox WHERE run_id = ?").bind(run.id).first();
    const shapeTrace = (at, event, status) => ({
      at: typeof at === "string" ? at.slice(0, 40) : null,
      event: typeof event === "string" ? event.slice(0, 32) : null,
      status: typeof status === "string" ? status.slice(0, 32) : null,
    });
    const trace = [shapeTrace(run.created_at, "queued", "queued")];
    if (outbox?.processed_at || run.status === "completed" || run.status === "failed" || run.status === "cancelled") {
      trace.push(shapeTrace(outbox?.processed_at || run.completed_at || run.created_at, "processed", run.status));
    }
    if (run.completed_at) {
      trace.push(shapeTrace(run.completed_at, "terminal", run.status));
    }
    return json(
      request,
      200,
      {
        run_id: run.id,
        status: typeof run.status === "string" ? run.status.slice(0, 32) : null,
        trace,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  const runDeps = path.match(/^\/analysis-runs\/([^/]+)\/dependencies$/);
  if (method === "GET" && runDeps) {
    if (!isPathId(runDeps[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "run_id invalid", corsHeaders);
    }
    const run = await db.prepare("SELECT * FROM analysis_runs WHERE id = ?").bind(runDeps[1]).first();
    if (!run) return problem(request, 404, "Not Found", "run", corsHeaders);
    const a = await assertSubjectAccess(db, { callerUserId, subjectId: run.subject_id, resource: "analysis", action: "read" });
    if (!a.ok) return problem(request, a.status, a.title, a.detail, corsHeaders);
    const consent = await db
      .prepare(
        `SELECT id, purpose, granted_at FROM subject_consents
         WHERE subject_id = ? AND granted = 1 AND revoked_at IS NULL
         ORDER BY granted_at DESC LIMIT 1`
      )
      .bind(run.subject_id)
      .first();
    return json(
      request,
      200,
      {
        run_id: run.id,
        dependencies: {
          profile_version_id: run.profile_version_id || null,
          consent: consent
            ? {
                id: consent.id,
                purpose: typeof consent.purpose === "string" ? consent.purpose.slice(0, 64) : null,
                granted_at: consent.granted_at || null,
              }
            : null,
          hypothesis_id: run.hypothesis_id || null,
        },
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  const claimProv = path.match(/^\/claims\/([^/]+)\/provenance$/);
  if (method === "GET" && claimProv) {
    if (!isPathId(claimProv[1], { min: 8, max: 128 })) {
      return problem(request, 400, "Bad Request", "claim_id must be an id string", corsHeaders);
    }
    // Lookup by claim id only — claim_type is not unique across subjects.
    const claim = await db.prepare("SELECT * FROM claim_graph_entries WHERE id = ?").bind(claimProv[1]).first();
    if (!claim) return problem(request, 404, "Not Found", "claim", corsHeaders);
    const run = await db.prepare("SELECT subject_id FROM analysis_runs WHERE id = ?").bind(claim.run_id).first();
    if (!run) return problem(request, 404, "Not Found", "claim run", corsHeaders);
    const a = await assertSubjectAccess(db, { callerUserId, subjectId: run.subject_id, resource: "analysis", action: "read" });
    if (!a.ok) return problem(request, a.status, a.title, a.detail, corsHeaders);
    const statement =
      typeof claim.statement === "string" ? claim.statement.slice(0, 2000) : null;
    const evidenceRef =
      typeof claim.evidence_ref === "string" ? claim.evidence_ref.slice(0, 200) : null;
    return json(
      request,
      200,
      {
        claim_id: claimProv[1],
        evidence_ref: evidenceRef,
        claim: {
          id: claim.id,
          run_id: claim.run_id,
          claim_type: typeof claim.claim_type === "string" ? claim.claim_type.slice(0, 64) : null,
          source_method: typeof claim.source_method === "string" ? claim.source_method.slice(0, 64) : null,
          component_key: typeof claim.component_key === "string" ? claim.component_key.slice(0, 64) : null,
          statement,
          confidence: typeof claim.confidence === "number" && Number.isFinite(claim.confidence) ? claim.confidence : null,
          evidence_ref: evidenceRef,
          created_at: claim.created_at || null,
        },
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  if (method === "POST" && path === "/analysis-bundles") {
    const { rateLimitHit: bundleRate } = helpers;
    if (typeof bundleRate === "function") {
      const hit = await bundleRate(db, `v2_analysis_bundles:${callerUserId}`, 20, 60);
      if (hit) return rateLimitedProblem(request, hit, "analysis bundle rate limit exceeded", corsHeaders);
    }
    const body = await readJsonBody(request);
    const unknownBundle = rejectUnknownKeys(body, new Set(["subject_id", "run_ids"]));
    if (unknownBundle) return problem(request, 400, "Bad Request", unknownBundle, corsHeaders);
    if (!body.subject_id || typeof body.subject_id !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(body.subject_id)) {
      return problem(request, 400, "Bad Request", "subject_id must be an id string", corsHeaders);
    }
    const a = await assertSubjectAccess(db, { callerUserId, subjectId: body.subject_id, resource: "analysis", action: "run" });
    if (!a.ok) return problem(request, a.status, a.title, a.detail, corsHeaders);
    if (body.run_ids != null && !Array.isArray(body.run_ids)) {
      return problem(request, 400, "Bad Request", "run_ids must be an array", corsHeaders);
    }
    const runIds = Array.isArray(body.run_ids) ? body.run_ids : [];
    if (runIds.length < 1 || runIds.length > 20) {
      return problem(request, 400, "Bad Request", "run_ids must contain 1–20 ids", corsHeaders);
    }
    for (const rid of runIds) {
      if (typeof rid !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(rid)) {
        return problem(request, 400, "Bad Request", "run_ids entries must be id strings", corsHeaders);
      }
      const run = await db.prepare("SELECT subject_id FROM analysis_runs WHERE id = ?").bind(rid).first();
      if (!run || run.subject_id !== body.subject_id) {
        return problem(request, 400, "Bad Request", `run ${rid} not in subject`, corsHeaders);
      }
    }
    const bid = id();
    const now = new Date().toISOString();
    await db
      .prepare(`INSERT INTO analysis_bundles (id, subject_id, status, run_ids_json, created_at, cancelled_at) VALUES (?, ?, 'queued', ?, ?, NULL)`)
      .bind(bid, body.subject_id, JSON.stringify(runIds), now)
      .run();
    return json(
      request,
      202,
      { id: bid, status: "queued", run_count: runIds.length, release_status: "HOLD" },
      corsHeaders
    );
  }
  const bundleGet = path.match(/^\/analysis-bundles\/([^/]+)$/);
  if (method === "GET" && bundleGet) {
    if (!isPathId(bundleGet[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "bundle_id invalid", corsHeaders);
    }
    const row = await db.prepare("SELECT * FROM analysis_bundles WHERE id = ?").bind(bundleGet[1]).first();
    if (!row) return problem(request, 404, "Not Found", "bundle", corsHeaders);
    const a = await assertSubjectAccess(db, { callerUserId, subjectId: row.subject_id, resource: "analysis", action: "read" });
    if (!a.ok) return problem(request, a.status, a.title, a.detail, corsHeaders);
    let runIds = [];
    try {
      const parsed = JSON.parse(row.run_ids_json || "[]");
      runIds = Array.isArray(parsed)
        ? parsed.filter((rid) => typeof rid === "string" && /^[a-zA-Z0-9_-]{8,128}$/.test(rid)).slice(0, 20)
        : [];
    } catch {
      runIds = [];
    }
    return json(
      request,
      200,
      {
        id: row.id,
        subject_id: row.subject_id,
        status: row.status || null,
        run_ids: runIds,
        created_at: row.created_at || null,
        cancelled_at: row.cancelled_at || null,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  const bundleCancel = path.match(/^\/analysis-bundles\/([^/]+)\/cancel$/);
  if (method === "POST" && bundleCancel) {
    if (!isPathId(bundleCancel[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "bundle_id invalid", corsHeaders);
    }
    const { rateLimitHit: cancelRate } = helpers;
    if (typeof cancelRate === "function") {
      const hit = await cancelRate(db, `v2_analysis_bundles:${callerUserId}`, 20, 60);
      if (hit) return rateLimitedProblem(request, hit, "analysis bundle rate limit exceeded", corsHeaders);
    }
    const cancelBody = await readJsonBody(request);
    const unknownBundleCancel = rejectUnknownKeys(cancelBody, new Set());
    if (unknownBundleCancel) return problem(request, 400, "Bad Request", unknownBundleCancel, corsHeaders);
    const row = await db.prepare("SELECT * FROM analysis_bundles WHERE id = ?").bind(bundleCancel[1]).first();
    if (!row) return problem(request, 404, "Not Found", "bundle", corsHeaders);
    const a = await assertSubjectAccess(db, { callerUserId, subjectId: row.subject_id, resource: "analysis", action: "run" });
    if (!a.ok) return problem(request, a.status, a.title, a.detail, corsHeaders);
    if (row.status === "cancelled") {
      return json(
        request,
        200,
        { id: bundleCancel[1], status: "cancelled", idempotent: true, release_status: "HOLD" },
        corsHeaders
      );
    }
    const now = new Date().toISOString();
    await db.prepare(`UPDATE analysis_bundles SET status = 'cancelled', cancelled_at = ? WHERE id = ?`).bind(now, bundleCancel[1]).run();
    return json(
      request,
      200,
      { id: bundleCancel[1], status: "cancelled", release_status: "HOLD" },
      corsHeaders
    );
  }

  // Privacy
  if (method === "POST" && path === "/privacy/deletion-requests") {
    const { rateLimitHit } = helpers;
    if (typeof rateLimitHit === "function") {
      const hit = await rateLimitHit(db, `v2_privacy_deletion:${callerUserId}`, 10, 60);
      if (hit) return rateLimitedProblem(request, hit, "privacy deletion rate limit exceeded", corsHeaders);
    }
    const body = await readJsonBody(request);
    const unknownDeletion = rejectUnknownKeys(body, new Set(["subject_id"]));
    if (unknownDeletion) return problem(request, 400, "Bad Request", unknownDeletion, corsHeaders);
    if (!body.subject_id || typeof body.subject_id !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(body.subject_id)) {
      return problem(request, 400, "Bad Request", "subject_id must be an id string", corsHeaders);
    }
    const access = await assertSubjectAccess(db, {
      callerUserId,
      subjectId: body.subject_id,
      resource: "subject",
      action: "read",
    });
    if (!access.ok || access.subject.owner_user_id !== callerUserId) {
      return problem(request, 403, "Forbidden", "only owner may request privacy deletion", corsHeaders);
    }
    const rid = id();
    const now = new Date().toISOString();
    await db
      .prepare(`INSERT INTO privacy_deletion_requests (id, subject_id, status, created_at, completed_at) VALUES (?, ?, 'pending', ?, NULL)`)
      .bind(rid, body.subject_id, now)
      .run();
    return json(request, 202, { id: rid, status: "pending", release_status: "HOLD" }, corsHeaders);
  }
  const delV2 = path.match(/^\/privacy\/deletion-requests\/([^/]+)$/);
  if (method === "GET" && delV2) {
    if (!isPathId(delV2[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "deletion_request_id invalid", corsHeaders);
    }
    const row = await db.prepare("SELECT * FROM privacy_deletion_requests WHERE id = ?").bind(delV2[1]).first();
    if (!row) return problem(request, 404, "Not Found", "deletion request", corsHeaders);
    if (!row.subject_id) {
      return problem(request, 403, "Forbidden", "deletion request missing subject scope", corsHeaders);
    }
    // May be tombstoned; bind visibility to owner_user_id directly.
    const subject = await db.prepare("SELECT id, owner_user_id FROM subjects WHERE id = ?").bind(row.subject_id).first();
    if (!subject || subject.owner_user_id !== callerUserId) {
      return problem(request, 403, "Forbidden", "deletion request owner only", corsHeaders);
    }
    return json(
      request,
      200,
      {
        id: row.id,
        subject_id: row.subject_id,
        status: typeof row.status === "string" ? row.status.slice(0, 32) : null,
        created_at: row.created_at || null,
        completed_at: row.completed_at || null,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }

  // Report extensions
  const reviews = path.match(/^\/reports\/([^/]+)\/reviews$/);
  if (method === "POST" && reviews) {
    if (!isPathId(reviews[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "report_id invalid", corsHeaders);
    }
    const { rateLimitHit: reportRate } = helpers;
    if (typeof reportRate === "function") {
      const hit = await reportRate(db, `v2_report_lifecycle:${callerUserId}`, 40, 60);
      if (hit) return rateLimitedProblem(request, hit, "report lifecycle rate limit exceeded", corsHeaders);
    }
    const report = await db.prepare("SELECT * FROM l1_reports WHERE id = ?").bind(reviews[1]).first();
    if (!report) return problem(request, 404, "Not Found", "report", corsHeaders);
    if (report.status === "withdrawn") {
      return problem(request, 409, "Conflict", "withdrawn report is immutable", corsHeaders);
    }
    const access = await assertSubjectAccess(db, {
      callerUserId,
      subjectId: report.subject_id,
      resource: "report",
      action: "read",
    });
    if (!access.ok) return problem(request, access.status, access.title, access.detail, corsHeaders);
    const body = await readJsonBody(request);
    const unknownReview = rejectUnknownKeys(body, new Set(["decision", "notes"]));
    if (unknownReview) return problem(request, 400, "Bad Request", unknownReview, corsHeaders);
    const decision = body.decision == null || body.decision === "" ? "comment" : body.decision;
    if (typeof decision !== "string") {
      return problem(request, 400, "Bad Request", "decision must be a string", corsHeaders);
    }
    const allowedDecisions = new Set(["comment", "approve", "request_changes", "reject"]);
    if (!allowedDecisions.has(decision)) {
      return problem(request, 400, "Bad Request", "decision must be comment|approve|request_changes|reject", corsHeaders);
    }
    if (body.notes != null && typeof body.notes !== "string") {
      return problem(request, 400, "Bad Request", "review notes must be a string", corsHeaders);
    }
    const notes = body.notes == null ? "" : body.notes;
    if (notes.length > 4000) {
      return problem(request, 400, "Bad Request", "review notes exceed 4000 characters", corsHeaders);
    }
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(notes)) {
      return problem(request, 400, "Bad Request", "review notes contain control characters", corsHeaders);
    }
    const rid = id();
    const now = new Date().toISOString();
    await db
      .prepare(`INSERT INTO report_reviews (id, report_id, decision, notes, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(rid, reviews[1], decision, notes, now, callerUserId)
      .run();
    return json(request, 201, { id: rid, release_status: "HOLD" }, corsHeaders);
  }
  const reviewOne = path.match(/^\/reports\/([^/]+)\/review$/);
  if (method === "POST" && reviewOne) {
    if (!isPathId(reviewOne[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "report_id invalid", corsHeaders);
    }
    const { rateLimitHit: reportRate } = helpers;
    if (typeof reportRate === "function") {
      const hit = await reportRate(db, `v2_report_lifecycle:${callerUserId}`, 40, 60);
      if (hit) return rateLimitedProblem(request, hit, "report lifecycle rate limit exceeded", corsHeaders);
    }
    let reviewBody = {};
    try {
      reviewBody = await readJsonBody(request);
    } catch (e) {
      if (e?.status === 413) return problem(request, 413, "Payload Too Large", jsonBodyErrorDetail(e, "payload too large"), corsHeaders);
      if (e?.status === 400) return problem(request, 400, "Bad Request", jsonBodyErrorDetail(e, "invalid JSON"), corsHeaders);
    }
    const unknownInReview = rejectUnknownKeys(reviewBody, new Set());
    if (unknownInReview) return problem(request, 400, "Bad Request", unknownInReview, corsHeaders);
    const report = await db.prepare("SELECT * FROM l1_reports WHERE id = ?").bind(reviewOne[1]).first();
    if (!report) return problem(request, 404, "Not Found", "report", corsHeaders);
    if (report.status === "withdrawn") {
      return problem(request, 409, "Conflict", "withdrawn report is immutable", corsHeaders);
    }
    if (report.status === "published") {
      return problem(request, 409, "Conflict", "published report cannot move to in_review", corsHeaders);
    }
    const access = await assertSubjectAccess(db, {
      callerUserId,
      subjectId: report.subject_id,
      resource: "report",
      action: "read",
    });
    if (!access.ok || access.subject.owner_user_id !== callerUserId) {
      return problem(request, 403, "Forbidden", "only owner may move report to review", corsHeaders);
    }
    const now = new Date().toISOString();
    await db.prepare(`UPDATE l1_reports SET status = 'in_review', updated_at = ? WHERE id = ?`).bind(now, reviewOne[1]).run();
    return json(
      request,
      200,
      { report_id: reviewOne[1], status: "in_review", release_status: "HOLD" },
      corsHeaders
    );
  }
  const publish = path.match(/^\/reports\/([^/]+)\/publish$/);
  if (method === "POST" && publish) {
    if (!isPathId(publish[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "report_id invalid", corsHeaders);
    }
    const { rateLimitHit: reportRate } = helpers;
    if (typeof reportRate === "function") {
      const hit = await reportRate(db, `v2_report_lifecycle:${callerUserId}`, 40, 60);
      if (hit) return rateLimitedProblem(request, hit, "report lifecycle rate limit exceeded", corsHeaders);
    }
    let publishBody = {};
    try {
      publishBody = await readJsonBody(request);
    } catch (e) {
      if (e?.status === 413) return problem(request, 413, "Payload Too Large", jsonBodyErrorDetail(e, "payload too large"), corsHeaders);
      if (e?.status === 400) return problem(request, 400, "Bad Request", jsonBodyErrorDetail(e, "invalid JSON"), corsHeaders);
    }
    const unknownPublish = rejectUnknownKeys(publishBody, new Set());
    if (unknownPublish) return problem(request, 400, "Bad Request", unknownPublish, corsHeaders);
    const report = await db.prepare("SELECT * FROM l1_reports WHERE id = ?").bind(publish[1]).first();
    if (!report) return problem(request, 404, "Not Found", "report", corsHeaders);
    if (report.status === "withdrawn") {
      return problem(request, 409, "Conflict", "withdrawn report cannot be published", corsHeaders);
    }
    const access = await assertSubjectAccess(db, {
      callerUserId,
      subjectId: report.subject_id,
      resource: "report",
      action: "read",
    });
    if (!access.ok || access.subject.owner_user_id !== callerUserId) {
      return problem(request, 403, "Forbidden", "only owner may publish report", corsHeaders);
    }
    if (report.status === "published") {
      return json(request, 200, { report_id: publish[1], status: "published", release_status: "HOLD", idempotent: true }, corsHeaders);
    }
    const now = new Date().toISOString();
    await db.prepare(`UPDATE l1_reports SET status = 'published', updated_at = ? WHERE id = ?`).bind(now, publish[1]).run();
    return json(request, 200, { report_id: publish[1], status: "published", release_status: "HOLD" }, corsHeaders);
  }
  const withdraw = path.match(/^\/reports\/([^/]+)\/withdraw$/);
  if (method === "POST" && withdraw) {
    if (!isPathId(withdraw[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "report_id invalid", corsHeaders);
    }
    const { rateLimitHit: reportRate } = helpers;
    if (typeof reportRate === "function") {
      const hit = await reportRate(db, `v2_report_lifecycle:${callerUserId}`, 40, 60);
      if (hit) return rateLimitedProblem(request, hit, "report lifecycle rate limit exceeded", corsHeaders);
    }
    let withdrawBody = {};
    try {
      withdrawBody = await readJsonBody(request);
    } catch (e) {
      if (e?.status === 413) return problem(request, 413, "Payload Too Large", jsonBodyErrorDetail(e, "payload too large"), corsHeaders);
      if (e?.status === 400) return problem(request, 400, "Bad Request", jsonBodyErrorDetail(e, "invalid JSON"), corsHeaders);
    }
    const unknownWithdraw = rejectUnknownKeys(withdrawBody, new Set());
    if (unknownWithdraw) return problem(request, 400, "Bad Request", unknownWithdraw, corsHeaders);
    const report = await db.prepare("SELECT * FROM l1_reports WHERE id = ?").bind(withdraw[1]).first();
    if (!report) return problem(request, 404, "Not Found", "report", corsHeaders);
    const access = await assertSubjectAccess(db, {
      callerUserId,
      subjectId: report.subject_id,
      resource: "report",
      action: "read",
    });
    if (!access.ok || access.subject.owner_user_id !== callerUserId) {
      return problem(request, 403, "Forbidden", "only owner may withdraw report", corsHeaders);
    }
    if (report.status === "withdrawn") {
      return json(
        request,
        200,
        { report_id: withdraw[1], status: "withdrawn", release_status: "HOLD", idempotent: true },
        corsHeaders
      );
    }
    const now = new Date().toISOString();
    await db.batch([
      db.prepare(`UPDATE l1_reports SET status = 'withdrawn', updated_at = ? WHERE id = ?`).bind(now, withdraw[1]),
      db
        .prepare(`UPDATE report_exports SET status = 'revoked', revoked_at = ? WHERE report_id = ? AND revoked_at IS NULL`)
        .bind(now, withdraw[1]),
    ]);
    return json(
      request,
      200,
      { report_id: withdraw[1], status: "withdrawn", release_status: "HOLD" },
      corsHeaders
    );
  }
  const exports = path.match(/^\/reports\/([^/]+)\/exports$/);
  if (method === "POST" && exports) {
    if (!isPathId(exports[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "report_id invalid", corsHeaders);
    }
    const { rateLimitHit: reportRate } = helpers;
    if (typeof reportRate === "function") {
      const hit = await reportRate(db, `v2_report_lifecycle:${callerUserId}`, 40, 60);
      if (hit) return rateLimitedProblem(request, hit, "report lifecycle rate limit exceeded", corsHeaders);
    }
    const report = await db.prepare("SELECT * FROM l1_reports WHERE id = ?").bind(exports[1]).first();
    if (!report) return problem(request, 404, "Not Found", "report", corsHeaders);
    if (report.status === "withdrawn") {
      return problem(request, 409, "Conflict", "withdrawn report cannot be exported", corsHeaders);
    }
    const access = await assertSubjectAccess(db, {
      callerUserId,
      subjectId: report.subject_id,
      resource: "report",
      action: "read",
    });
    if (!access.ok || access.subject.owner_user_id !== callerUserId) {
      return problem(request, 403, "Forbidden", "only owner may export report", corsHeaders);
    }
    const body = await readJsonBody(request);
    const unknownExport = rejectUnknownKeys(body, new Set(["format"]));
    if (unknownExport) return problem(request, 400, "Bad Request", unknownExport, corsHeaders);
    const eid = id();
    const now = new Date().toISOString();
    const format = body.format == null || body.format === "" ? "markdown" : body.format;
    if (typeof format !== "string") {
      return problem(request, 400, "Bad Request", "format must be a string", corsHeaders);
    }
    const allowedFormats = new Set(["markdown", "html", "txt"]);
    if (!allowedFormats.has(format)) {
      return problem(request, 400, "Bad Request", "format must be markdown|html|txt", corsHeaders);
    }
    const art = id();
    let exportBody = typeof report.content_markdown === "string" ? report.content_markdown.slice(0, 262144) : "";
    if (format === "html") {
      exportBody = `<pre>${String(exportBody)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")}</pre>`;
    }
    if (exportBody.length > 524288) {
      return problem(request, 413, "Payload Too Large", "export body exceeds 512KiB", corsHeaders);
    }
    const minted = await mintReportExportToken(env, {
      reportId: exports[1],
      subjectId: report.subject_id,
      nowMs: Date.now(),
      ttlSeconds: REPORT_EXPORT_TOKEN_TTL_SECONDS,
    });
    if (!minted?.token) {
      return problem(request, 503, "Signing Unavailable", "export signing key is not configured", corsHeaders);
    }
    await db.batch([
      db
        .prepare(
          `INSERT INTO report_exports (id, report_id, format, status, created_at, artifact_id, expires_at, revoked_at, created_by)
           VALUES (?, ?, ?, 'ready', ?, ?, ?, NULL, ?)`
        )
        .bind(eid, exports[1], format, now, art, minted.expires_at, callerUserId),
      db
        .prepare(`INSERT INTO artifacts (id, report_id, subject_id, kind, body, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(art, exports[1], report.subject_id, format, exportBody, now),
    ]);
    const origin = new URL(request.url).origin;
    const encodedToken = encodeURIComponent(minted.token);
    const signedArtifactUrl = `${origin}/api/v2/artifacts/${art}/download?token=${encodedToken}`;
    const strictExportUrl = `${origin}/api/v2/reports/${exports[1]}/exports/${eid}/download?token=${encodedToken}`;
    return json(
      request,
      201,
      {
        id: eid,
        artifact_id: art,
        status: "ready",
        bytes: exportBody.length,
        format,
        expires_at: minted.expires_at,
        ttl_seconds: minted.ttl_seconds,
        token: minted.token,
        signed_url: signedArtifactUrl,
        download_url: signedArtifactUrl,
        artifact_download_url: signedArtifactUrl,
        export_download_url: strictExportUrl,
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  const exportDownload = path.match(/^\/reports\/([^/]+)\/exports\/([^/]+)\/download$/);
  if (method === "GET" && exportDownload) {
    if (!isPathId(exportDownload[1], { min: 8, max: 64 }) || !isPathId(exportDownload[2], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "report/export id invalid", corsHeaders);
    }
    const exportRow = await db
      .prepare("SELECT * FROM report_exports WHERE id = ? AND report_id = ?")
      .bind(exportDownload[2], exportDownload[1])
      .first();
    if (!exportRow?.artifact_id) return problem(request, 404, "Not Found", "report export", corsHeaders);
    const artifact = await db.prepare("SELECT * FROM artifacts WHERE id = ?").bind(exportRow.artifact_id).first();
    if (!artifact || artifact.report_id !== exportDownload[1]) {
      return problem(request, 404, "Not Found", "report export artifact", corsHeaders);
    }
    const authorized = await authorizeArtifactDownload(db, request, callerUserId, artifact, corsHeaders);
    if (!authorized.ok) return authorized.response;
    const unavailable = exportRowUnavailable(request, exportRow, corsHeaders);
    if (unavailable) return unavailable;
    const token = new URL(request.url).searchParams.get("token") || "";
    if (!token) {
      return problem(request, 401, "Invalid Export Token", "signed export token is required", corsHeaders);
    }
    const validToken = await validateSignedTokenForArtifact(request, env, token, artifact, corsHeaders);
    if (!validToken.ok) return validToken.response;
    return artifactDownloadResponse(request, exportRow.artifact_id, artifact, corsHeaders);
  }

  const revisions = path.match(/^\/reports\/([^/]+)\/revisions$/);
  if (method === "GET" && revisions) {
    if (!isPathId(revisions[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "report_id invalid", corsHeaders);
    }
    const report = await db.prepare("SELECT id, subject_id, created_at FROM l1_reports WHERE id = ?").bind(revisions[1]).first();
    if (!report) return problem(request, 404, "Not Found", "report", corsHeaders);
    const access = await assertSubjectAccess(db, {
      callerUserId,
      subjectId: report.subject_id,
      resource: "report",
      action: "read",
    });
    if (!access.ok) return problem(request, access.status, access.title, access.detail, corsHeaders);
    const siblings = await db
      .prepare(`SELECT id, created_at FROM l1_reports WHERE subject_id = ? ORDER BY created_at ASC LIMIT 100`)
      .bind(report.subject_id)
      .all();
    return json(
      request,
      200,
      {
        report_id: revisions[1],
        revisions: (siblings.results || []).map((r, i) => ({ id: r.id, rev: i + 1, created_at: r.created_at })),
        release_status: "HOLD",
      },
      corsHeaders
    );
  }
  const download = path.match(/^\/artifacts\/([^/]+)\/download$/);
  if (method === "GET" && download) {
    if (!isPathId(download[1], { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "artifact_id invalid", corsHeaders);
    }
    const art = await db.prepare("SELECT * FROM artifacts WHERE id = ?").bind(download[1]).first();
    if (!art) return problem(request, 404, "Not Found", "artifact", corsHeaders);
    const authorized = await authorizeArtifactDownload(db, request, callerUserId, art, corsHeaders);
    if (!authorized.ok) return authorized.response;

    const exportRow = art.report_id
      ? await db
          .prepare("SELECT * FROM report_exports WHERE artifact_id = ? ORDER BY created_at DESC LIMIT 1")
          .bind(download[1])
          .first()
      : null;
    if (exportRow) {
      const unavailable = exportRowUnavailable(request, exportRow, corsHeaders);
      if (unavailable) return unavailable;
    }

    // A token is mandatory on the strict /reports/{id}/exports/{exportId}/download
    // route. This artifact route remains backward-compatible for authenticated
    // report readers, but when a signed token is supplied it is fully validated
    // and bound to the same report/subject tuple.
    const token = new URL(request.url).searchParams.get("token");
    if (token) {
      if (!exportRow) {
        return problem(request, 401, "Invalid Export Token", "signed export token does not match an export artifact", corsHeaders);
      }
      const validToken = await validateSignedTokenForArtifact(request, env, token, art, corsHeaders);
      if (!validToken.ok) return validToken.response;
    }
    return artifactDownloadResponse(request, download[1], art, corsHeaders);
  }

  // Subject-scoped Wave A/B routes
  const subMatch = path.match(/^\/subjects\/([^/]+)(.*)$/);
  if (subMatch) {
    const subjectId = subMatch[1];
    const subpath = subMatch[2] || "";
    if (!isPathId(subjectId, { min: 8, max: 64 })) {
      return problem(request, 400, "Bad Request", "subject_id invalid", corsHeaders);
    }
    const accessRead = await assertSubjectAccess(db, { callerUserId, subjectId, resource: "subject", action: "read" });
    // For owner-only mutations we re-check

    if (method === "GET" && subpath === "") {
      // subject detail already in L1 router; if we reach here L1 didn't match — duplicate safe
      if (!accessRead.ok) return problem(request, accessRead.status, accessRead.title, accessRead.detail, corsHeaders);
      const s = accessRead.subject;
      return json(
        request,
        200,
        {
          id: s.id,
          tenant_id: s.tenant_id,
          owner_user_id: s.owner_user_id,
          head_version_id: s.head_version_id,
          status: s.status,
          created_at: s.created_at,
          updated_at: s.updated_at,
          release_status: "HOLD",
        },
        corsHeaders
      );
    }
    if (method === "GET" && subpath === "/overview") {
      if (!accessRead.ok) return problem(request, accessRead.status, accessRead.title, accessRead.detail, corsHeaders);
      const versions = await db.prepare("SELECT COUNT(*) AS c FROM profile_versions WHERE subject_id = ?").bind(subjectId).first();
      const runs = await db.prepare("SELECT COUNT(*) AS c FROM analysis_runs WHERE subject_id = ?").bind(subjectId).first();
      return json(
        request,
        200,
        {
          subject_id: subjectId,
          head_version_id: accessRead.subject.head_version_id,
          profile_versions: versions?.c || 0,
          analysis_runs: runs?.c || 0,
          status: accessRead.subject.status,
          release_status: "HOLD",
        },
        corsHeaders
      );
    }
    if (method === "GET" && subpath === "/grants") {
      if (!accessRead.ok) return problem(request, accessRead.status, accessRead.title, accessRead.detail, corsHeaders);
      const rows = await db
        .prepare(
          `SELECT id, user_id, resource, action, purpose, created_at, revoked_at, expires_at, subject_id
           FROM user_grants WHERE subject_id = ? ORDER BY created_at DESC LIMIT 100`
        )
        .bind(subjectId)
        .all();
      return json(
        request,
        200,
        {
          grants: (rows.results || []).map((g) => ({
            id: g.id,
            user_id: g.user_id,
            resource: g.resource,
            action: g.action,
            purpose: g.purpose || null,
            created_at: g.created_at,
            revoked_at: g.revoked_at || null,
            expires_at: g.expires_at || null,
            subject_id: g.subject_id,
          })),
          release_status: "HOLD",
        },
        corsHeaders
      );
    }
    if (method === "POST" && subpath === "/grants") {
      const { rateLimitHit: grantRate } = helpers;
      if (typeof grantRate === "function") {
        const hit = await grantRate(db, `v2_grants_create:${callerUserId}`, 30, 60);
        if (hit) return rateLimitedProblem(request, hit, "grant create rate limit exceeded", corsHeaders);
      }
      const owner = await assertSubjectAccess(db, { callerUserId, subjectId, resource: "subject", action: "read" });
      if (!owner.ok || owner.subject.owner_user_id !== callerUserId) {
        return problem(request, 403, "Forbidden", "only owner may grant", corsHeaders);
      }
      const body = await readJsonBody(request);
      const unknownSubjectGrant = rejectUnknownKeys(
        body,
        new Set(["expires_at", "user_id", "resource", "action", "purpose"])
      );
      if (unknownSubjectGrant) return problem(request, 400, "Bad Request", unknownSubjectGrant, corsHeaders);
      if (!body.expires_at) {
        return problem(request, 400, "Bad Request", "expires_at is required for grants", corsHeaders);
      }
      if (typeof body.expires_at !== "string") {
        return problem(request, 400, "Bad Request", "expires_at must be a string", corsHeaders);
      }
      if (
        body.expires_at.length > 64 ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(body.expires_at)
      ) {
        return problem(request, 400, "Bad Request", "expires_at must be a future ISO-8601 timestamp", corsHeaders);
      }
      if (Number.isNaN(Date.parse(body.expires_at)) || Date.parse(body.expires_at) <= Date.now()) {
        return problem(request, 400, "Bad Request", "expires_at must be a future ISO timestamp", corsHeaders);
      }
      if (!body.user_id || !body.resource || !body.action) {
        return problem(request, 400, "Bad Request", "user_id, resource, action required", corsHeaders);
      }
      if (typeof body.user_id !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(body.user_id)) {
        return problem(request, 400, "Bad Request", "user_id must be 8–128 chars of [A-Za-z0-9_-]", corsHeaders);
      }
      if (typeof body.resource !== "string" || typeof body.action !== "string") {
        return problem(request, 400, "Bad Request", "grant resource/action must be strings", corsHeaders);
      }
      const grantResources = new Set(["subject", "analysis", "report", "observation", "action"]);
      const grantActions = new Set(["read", "run", "write", "checkin"]);
      if (!grantResources.has(body.resource) || !grantActions.has(body.action)) {
        return problem(request, 400, "Bad Request", "unsupported grant resource/action", corsHeaders);
      }
      let grantPurpose = null;
      if (body.purpose != null && body.purpose !== "") {
        if (
          typeof body.purpose !== "string" ||
          body.purpose.trim().length < 1 ||
          body.purpose.trim().length > 64 ||
          !/^[a-zA-Z0-9_.:-]+$/.test(body.purpose.trim())
        ) {
          return problem(request, 400, "Bad Request", "purpose must be 1–64 chars of [A-Za-z0-9_.:-]", corsHeaders);
        }
        grantPurpose = body.purpose.trim();
      }
      const gid = id();
      const now = new Date().toISOString();
      await db
        .prepare(
          `INSERT INTO user_grants (id, user_id, resource, action, created_at, revoked_at, expires_at, subject_id, purpose)
           VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?)`
        )
        .bind(gid, body.user_id, body.resource, body.action, now, body.expires_at, subjectId, grantPurpose)
        .run();
      return json(
        request,
        201,
        { id: gid, expires_at: body.expires_at, purpose: grantPurpose, release_status: "HOLD" },
        corsHeaders
      );
    }
    if (method === "GET" && subpath === "/observations") {
      if (!accessRead.ok) return problem(request, accessRead.status, accessRead.title, accessRead.detail, corsHeaders);
      const rows = await db
        .prepare(
          `SELECT id, subject_id, kind, payload_json, created_at, created_by
           FROM subject_observations WHERE subject_id = ? ORDER BY created_at DESC LIMIT 100`
        )
        .bind(subjectId)
        .all();
      const observations = (rows.results || []).map((r) => {
        let payload = {};
        try {
          payload = JSON.parse(r.payload_json || "{}");
        } catch {
          payload = {};
        }
        return {
          id: r.id,
          subject_id: r.subject_id,
          kind: typeof r.kind === "string" ? r.kind.slice(0, 64) : null,
          payload: projectShallowScalars(payload, { maxKeys: 32, maxString: 2048 }),
          created_at: r.created_at || null,
          created_by: typeof r.created_by === "string" ? r.created_by.slice(0, 64) : null,
        };
      });
      return json(request, 200, { observations, release_status: "HOLD" }, corsHeaders);
    }
    if (method === "POST" && subpath === "/observations") {
      const { rateLimitHit: obsRate } = helpers;
      if (typeof obsRate === "function") {
        const hit = await obsRate(db, `v2_observations:${callerUserId}`, 60, 60);
        if (hit) return rateLimitedProblem(request, hit, "observation create rate limit exceeded", corsHeaders);
      }
      if (!accessRead.ok || accessRead.subject.owner_user_id !== callerUserId) {
        const g = await assertSubjectAccess(db, { callerUserId, subjectId, resource: "observation", action: "write" });
        if (!g.ok) return problem(request, g.status, g.title, g.detail, corsHeaders);
      }
      const body = await readJsonBody(request);
      const unknownObs = rejectUnknownKeys(body, new Set(["kind", "payload"]));
      if (unknownObs) return problem(request, 400, "Bad Request", unknownObs, corsHeaders);
      const kind = typeof body.kind === "string" && body.kind.trim() ? body.kind.trim() : "note";
      if (kind.length > 64) return problem(request, 400, "Bad Request", "observation kind exceeds 64 characters", corsHeaders);
      if (!/^[a-zA-Z0-9_.:-]{1,64}$/.test(kind)) {
        return problem(request, 400, "Bad Request", "observation kind has invalid characters", corsHeaders);
      }
      // Never persist the whole request body — only an explicit shallow scalar payload.
      const payloadSan = sanitizeShallowScalars(body.payload, { label: "observation payload", maxKeys: 32, maxString: 2048 });
      if (!payloadSan.ok) return problem(request, 400, "Bad Request", payloadSan.detail, corsHeaders);
      const payloadJson = JSON.stringify(payloadSan.value);
      if (payloadJson.length > 16384) {
        return problem(request, 413, "Payload Too Large", "observation payload exceeds 16KiB", corsHeaders);
      }
      const oid = id();
      const now = new Date().toISOString();
      await db
        .prepare(
          `INSERT INTO subject_observations (id, subject_id, kind, payload_json, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?)`
        )
        .bind(oid, subjectId, kind, payloadJson, now, callerUserId)
        .run();
      return json(request, 201, { id: oid, release_status: "HOLD" }, corsHeaders);
    }
    if (method === "POST" && subpath === "/questionnaire-responses") {
      const { rateLimitHit: qRate } = helpers;
      if (typeof qRate === "function") {
        const hit = await qRate(db, `v2_questionnaire:${callerUserId}`, 30, 60);
        if (hit) return rateLimitedProblem(request, hit, "questionnaire rate limit exceeded", corsHeaders);
      }
      if (!accessRead.ok || accessRead.subject.owner_user_id !== callerUserId) {
        const g = await assertSubjectAccess(db, { callerUserId, subjectId, resource: "observation", action: "write" });
        if (!g.ok) return problem(request, g.status, g.title, g.detail, corsHeaders);
      }
      const body = await readJsonBody(request);
      const unknownQ = rejectUnknownKeys(body, new Set(["instrument_id", "answers"]));
      if (unknownQ) return problem(request, 400, "Bad Request", unknownQ, corsHeaders);
      const rawAnswers = body.answers;
      if (rawAnswers != null && (typeof rawAnswers !== "object" || Array.isArray(rawAnswers))) {
        return problem(request, 400, "Bad Request", "questionnaire answers must be a plain object", corsHeaders);
      }
      const answers = {};
      const answerKeys = Object.keys(rawAnswers || {});
      if (answerKeys.length > 64) {
        return problem(request, 400, "Bad Request", "questionnaire answers exceed 64 keys", corsHeaders);
      }
      for (const k of answerKeys) {
        if (typeof k !== "string" || k.length > 64 || !/^[a-zA-Z0-9_.:-]+$/.test(k)) {
          return problem(request, 400, "Bad Request", "questionnaire answer key invalid", corsHeaders);
        }
        const v = rawAnswers[k];
        if (v == null || typeof v === "number" || typeof v === "boolean") {
          answers[k] = v;
          continue;
        }
        if (typeof v === "string") {
          if (v.length > 4096) {
            return problem(request, 413, "Payload Too Large", "questionnaire answer exceeds 4KiB", corsHeaders);
          }
          if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)) {
            return problem(request, 400, "Bad Request", "questionnaire answer contains control characters", corsHeaders);
          }
          answers[k] = v;
          continue;
        }
        return problem(request, 400, "Bad Request", "questionnaire answer values must be scalar", corsHeaders);
      }
      const answersJson = JSON.stringify(answers);
      if (answersJson.length > 32768) {
        return problem(request, 413, "Payload Too Large", "questionnaire answers exceed 32KiB", corsHeaders);
      }
      let instrumentId = "default";
      if (body.instrument_id != null && body.instrument_id !== "") {
        if (typeof body.instrument_id !== "string") {
          return problem(request, 400, "Bad Request", "instrument_id must be a string", corsHeaders);
        }
        instrumentId = body.instrument_id.trim().slice(0, 64);
        if (!instrumentId || !/^[a-zA-Z0-9_.:-]+$/.test(instrumentId)) {
          return problem(request, 400, "Bad Request", "instrument_id has invalid characters", corsHeaders);
        }
      }
      const qid = id();
      const now = new Date().toISOString();
      await db
        .prepare(
          `INSERT INTO subject_questionnaire_responses (id, subject_id, instrument_id, answers_json, created_at) VALUES (?, ?, ?, ?, ?)`
        )
        .bind(qid, subjectId, instrumentId, answersJson, now)
        .run();
      return json(request, 201, { id: qid, release_status: "HOLD" }, corsHeaders);
    }
    if ((method === "POST" || method === "GET") && subpath === "/psychometrics") {
      const { rateLimitHit: psychRate } = helpers;
      if (typeof psychRate === "function") {
        const hit = await psychRate(db, `v2_psychometrics:${callerUserId}`, 30, 60);
        if (hit) return rateLimitedProblem(request, hit, "psychometrics rate limit exceeded", corsHeaders);
      }
      if (!accessRead.ok || accessRead.subject.owner_user_id !== callerUserId) {
        return problem(request, 403, "Forbidden", "only owner may access psychometric assessments", corsHeaders);
      }

      if (method === "GET") {
        const rows = await db
          .prepare(
            `SELECT id, subject_id, instrument_id, instrument_version, results_json, completion_ratio, created_at, created_by
             FROM psychometric_assessments WHERE subject_id = ? ORDER BY created_at DESC LIMIT 100`
          )
          .bind(subjectId)
          .all();
        const assessments = (rows.results || []).map((row) => {
          let results = null;
          try {
            results = JSON.parse(row.results_json || "null");
          } catch {
            results = null;
          }
          return {
            id: row.id,
            subject_id: row.subject_id,
            instrument_id: row.instrument_id,
            instrument_version: row.instrument_version,
            completion_ratio: typeof row.completion_ratio === "number" ? row.completion_ratio : Number(row.completion_ratio || 0),
            results: projectBoundedJson(results, { depth: 6, maxKeys: 64, maxString: 2048, maxItems: 64 }),
            created_at: row.created_at || null,
            created_by: typeof row.created_by === "string" ? row.created_by.slice(0, 64) : null,
          };
        });
        return json(request, 200, { assessments, release_status: "HOLD" }, corsHeaders);
      }

      const body = await readJsonBody(request);
      const unknownPsych = rejectUnknownKeys(body, new Set(["instrument_id", "instrument_version", "responses", "answers"]));
      if (unknownPsych) return problem(request, 400, "Bad Request", unknownPsych, corsHeaders);
      if (body.responses != null && body.answers != null) {
        return problem(request, 400, "Bad Request", "use either responses or answers, not both", corsHeaders);
      }
      const rawResponses = body.responses ?? body.answers;
      if (!rawResponses || typeof rawResponses !== "object" || Array.isArray(rawResponses)) {
        return problem(request, 400, "Bad Request", "responses object mapping IPIP item ids to integer 1..5 is required", corsHeaders);
      }
      const ipipItemIds = new Set(IPIP_MINI_20_SPEC.map((item) => item.id));
      const responseKeys = Object.keys(rawResponses);
      if (responseKeys.length > IPIP_MINI_20_SPEC.length) {
        return problem(request, 400, "Bad Request", `responses exceed ${IPIP_MINI_20_SPEC.length} IPIP items`, corsHeaders);
      }
      const responses = {};
      for (const key of responseKeys) {
        if (!ipipItemIds.has(key)) {
          return problem(request, 400, "Bad Request", `unknown IPIP item id: ${key}`, corsHeaders);
        }
        const value = rawResponses[key];
        if (value == null) {
          responses[key] = null;
          continue;
        }
        if (!Number.isInteger(value) || value < 1 || value > 5) {
          return problem(request, 400, "Bad Request", `response ${key} must be integer 1..5`, corsHeaders);
        }
        responses[key] = value;
      }

      let instrumentId = "PSYCHOMETRICS_IPIP";
      if (body.instrument_id != null && body.instrument_id !== "") {
        if (typeof body.instrument_id !== "string" || !/^[a-zA-Z0-9_.:-]{1,64}$/.test(body.instrument_id)) {
          return problem(request, 400, "Bad Request", "instrument_id must be 1–64 chars of [A-Za-z0-9_.:-]", corsHeaders);
        }
        const normalized = body.instrument_id.trim().toUpperCase().replace(/[.:-]+/g, "_");
        if (!["PSYCHOMETRICS_IPIP", "IPIP", "IPIP_MINI_20"].includes(normalized)) {
          return problem(request, 400, "Bad Request", "only the K17 IPIP Mini-20 instrument is supported", corsHeaders);
        }
      }
      let instrumentVersion = "ipip-mini-20-v1";
      if (body.instrument_version != null && body.instrument_version !== "") {
        if (typeof body.instrument_version !== "string" || !/^[a-zA-Z0-9_.:-]{1,64}$/.test(body.instrument_version)) {
          return problem(request, 400, "Bad Request", "instrument_version must be 1–64 chars of [A-Za-z0-9_.:-]", corsHeaders);
        }
        if (body.instrument_version !== "ipip-mini-20-v1") {
          return problem(request, 400, "Bad Request", "unsupported instrument_version; only ipip-mini-20-v1 is locally verified", corsHeaders);
        }
      }

      let scored;
      try {
        scored = computeIpipBigFive({ responses, instrumentVersion });
      } catch (e) {
        return problem(request, 400, "Bad Request", e?.message || "invalid IPIP responses", corsHeaders);
      }
      const resultsJson = JSON.stringify(scored);
      if (resultsJson.length > 65536) {
        return problem(request, 413, "Payload Too Large", "psychometric results exceed 64KiB", corsHeaders);
      }
      const assessmentId = id();
      const now = new Date().toISOString();
      await db
        .prepare(
          `INSERT INTO psychometric_assessments
           (id, subject_id, instrument_id, instrument_version, results_json, completion_ratio, created_at, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(assessmentId, subjectId, instrumentId, instrumentVersion, resultsJson, scored.completion_ratio, now, callerUserId)
        .run();
      return json(
        request,
        201,
        {
          id: assessmentId,
          subject_id: subjectId,
          instrument_id: instrumentId,
          instrument_version: instrumentVersion,
          completion_ratio: scored.completion_ratio,
          results: scored,
          created_at: now,
          release_status: "HOLD",
        },
        corsHeaders
      );
    }

    if ((method === "POST" || method === "GET" || method === "DELETE") && subpath === "/life-events") {
      const { rateLimitHit: lifeEventRate } = helpers;
      if (typeof lifeEventRate === "function") {
        const hit = await lifeEventRate(db, `v2_life_events:${callerUserId}`, 30, 60);
        if (hit) return rateLimitedProblem(request, hit, "life events rate limit exceeded", corsHeaders);
      }
      if (!accessRead.ok || accessRead.subject.owner_user_id !== callerUserId) {
        return problem(request, 403, "Forbidden", "only owner may access life-event calibration", corsHeaders);
      }

      if (method === "GET") {
        const rows = await db
          .prepare(
            `SELECT id, subject_id, event_year, event_age, category, label, intensity, created_at, created_by
             FROM life_events_calibration WHERE subject_id = ? ORDER BY event_year ASC, created_at ASC LIMIT 100`
          )
          .bind(subjectId)
          .all();
        return json(
          request,
          200,
          {
            life_events: (rows.results || []).map((row) => ({
              id: row.id,
              subject_id: row.subject_id,
              event_year: row.event_year,
              event_age: row.event_age ?? null,
              category: typeof row.category === "string" ? row.category.slice(0, 64) : null,
              label: typeof row.label === "string" ? row.label.slice(0, 200) : null,
              intensity: row.intensity ?? null,
              created_at: row.created_at || null,
              created_by: typeof row.created_by === "string" ? row.created_by.slice(0, 64) : null,
            })),
            release_status: "HOLD",
          },
          corsHeaders
        );
      }

      const body = await readJsonBody(request);
      if (method === "POST") {
        const unknownEvent = rejectUnknownKeys(body, new Set(["event_year", "event_age", "year", "age", "category", "label", "intensity"]));
        if (unknownEvent) return problem(request, 400, "Bad Request", unknownEvent, corsHeaders);
        const rawYear = body.event_year ?? body.year;
        if (!Number.isInteger(rawYear) || rawYear < 1800 || rawYear > 2200) {
          return problem(request, 400, "Bad Request", "event_year must be an integer between 1800 and 2200", corsHeaders);
        }
        const rawAge = body.event_age ?? body.age;
        let eventAge = null;
        if (rawAge != null) {
          if (!Number.isInteger(rawAge) || rawAge < 0 || rawAge > 99) {
            return problem(request, 400, "Bad Request", "event_age must be an integer between 0 and 99", corsHeaders);
          }
          eventAge = rawAge;
        }
        if (body.category != null && typeof body.category !== "string") {
          return problem(request, 400, "Bad Request", "category must be a string", corsHeaders);
        }
        const category = typeof body.category === "string" && body.category.trim() ? body.category.trim() : "change";
        if (category.length > 64 || /[\u0000-\u001f\u007f]/.test(category)) {
          return problem(request, 400, "Bad Request", "category must be 1–64 chars without control characters", corsHeaders);
        }
        if (typeof body.label !== "string" || !body.label.trim()) {
          return problem(request, 400, "Bad Request", "label is required", corsHeaders);
        }
        const label = body.label.trim();
        if (label.length > 200 || /[\u0000-\u001f\u007f]/.test(label)) {
          return problem(request, 400, "Bad Request", "label must be 1–200 chars without control characters", corsHeaders);
        }
        let intensity = 3;
        if (body.intensity != null) {
          if (!Number.isInteger(body.intensity) || body.intensity < 1 || body.intensity > 5) {
            return problem(request, 400, "Bad Request", "intensity must be an integer between 1 and 5", corsHeaders);
          }
          intensity = body.intensity;
        }
        const eventId = id();
        const now = new Date().toISOString();
        await db
          .prepare(
            `INSERT INTO life_events_calibration
             (id, subject_id, event_year, event_age, category, label, intensity, created_at, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(eventId, subjectId, rawYear, eventAge, category, label, intensity, now, callerUserId)
          .run();
        return json(
          request,
          201,
          {
            id: eventId,
            subject_id: subjectId,
            event_year: rawYear,
            event_age: eventAge,
            category,
            label,
            intensity,
            created_at: now,
            release_status: "HOLD",
          },
          corsHeaders
        );
      }

      const unknownDelete = rejectUnknownKeys(body, new Set(["id", "event_id"]));
      if (unknownDelete) return problem(request, 400, "Bad Request", unknownDelete, corsHeaders);
      const urlObj = new URL(request.url);
      const rawDeleteId = body.event_id || body.id || urlObj.searchParams.get("event_id") || urlObj.searchParams.get("id");
      if (rawDeleteId != null && (typeof rawDeleteId !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(rawDeleteId))) {
        return problem(request, 400, "Bad Request", "event_id must be an id string", corsHeaders);
      }
      let deleted;
      if (rawDeleteId) {
        deleted = await db
          .prepare("DELETE FROM life_events_calibration WHERE id = ? AND subject_id = ?")
          .bind(rawDeleteId, subjectId)
          .run();
      } else {
        deleted = await db.prepare("DELETE FROM life_events_calibration WHERE subject_id = ?").bind(subjectId).run();
      }
      return json(
        request,
        200,
        {
          subject_id: subjectId,
          event_id: rawDeleteId || null,
          deleted_count: Number(deleted?.meta?.changes || 0),
          status: "deleted",
          release_status: "HOLD",
        },
        corsHeaders
      );
    }

    const lifeEventOne = subpath.match(/^\/life-events\/([^/]+)$/);
    if (method === "DELETE" && lifeEventOne) {
      if (!isPathId(lifeEventOne[1], { min: 8, max: 64 })) {
        return problem(request, 400, "Bad Request", "life_event_id invalid", corsHeaders);
      }
      if (!accessRead.ok || accessRead.subject.owner_user_id !== callerUserId) {
        return problem(request, 403, "Forbidden", "only owner may delete life-event calibration", corsHeaders);
      }
      const deleted = await db
        .prepare("DELETE FROM life_events_calibration WHERE id = ? AND subject_id = ?")
        .bind(lifeEventOne[1], subjectId)
        .run();
      return json(
        request,
        200,
        {
          subject_id: subjectId,
          event_id: lifeEventOne[1],
          deleted_count: Number(deleted?.meta?.changes || 0),
          status: "deleted",
          release_status: "HOLD",
        },
        corsHeaders
      );
    }

    if (method === "GET" && subpath === "/plans") {
      if (!accessRead.ok) return problem(request, accessRead.status, accessRead.title, accessRead.detail, corsHeaders);
      const rows = await db
        .prepare(
          `SELECT id, subject_id, title, status, milestones_json, created_at
           FROM subject_action_plans WHERE subject_id = ? ORDER BY created_at DESC LIMIT 100`
        )
        .bind(subjectId)
        .all();
      // Read projection for durable check-ins: action_id is the plan id (see check-in write path).
      const checkinRows = await db
        .prepare(
          `SELECT id, action_id, status, notes, created_at
           FROM action_checkins WHERE subject_id = ? ORDER BY created_at DESC LIMIT 500`
        )
        .bind(subjectId)
        .all();
      const checkinsByPlan = new Map();
      for (const c of checkinRows.results || []) {
        if (!checkinsByPlan.has(c.action_id)) checkinsByPlan.set(c.action_id, []);
        const bucket = checkinsByPlan.get(c.action_id);
        if (bucket.length < 50) {
          bucket.push({
            id: c.id,
            status: typeof c.status === "string" ? c.status.slice(0, 32) : c.status,
            notes: typeof c.notes === "string" ? c.notes.slice(0, 2000) : "",
            created_at: c.created_at,
          });
        }
      }
      const plans = (rows.results || []).map((p) => {
        let milestones = [];
        try {
          const parsed = JSON.parse(p.milestones_json || "[]");
          milestones = projectMilestones(parsed, { maxItems: 50, maxString: 500 });
        } catch {
          milestones = [];
        }
        return {
          id: p.id,
          subject_id: p.subject_id,
          title: typeof p.title === "string" ? p.title.slice(0, 200) : p.title,
          status: p.status,
          milestones,
          checkins: checkinsByPlan.get(p.id) || [],
          created_at: p.created_at,
        };
      });
      return json(request, 200, { plans, release_status: "HOLD" }, corsHeaders);
    }
    if (method === "GET" && subpath === "/timeline") {
      if (!accessRead.ok) return problem(request, accessRead.status, accessRead.title, accessRead.detail, corsHeaders);
      const runs = await db
        .prepare(
          "SELECT id, status, created_at, completed_at FROM analysis_runs WHERE subject_id = ? ORDER BY created_at DESC LIMIT 100"
        )
        .bind(subjectId)
        .all();
      return json(
        request,
        200,
        {
          subject_id: subjectId,
          events: (runs.results || []).map((e) => ({
            id: e.id,
            status: e.status || null,
            created_at: e.created_at || null,
            completed_at: e.completed_at || null,
          })),
          release_status: "HOLD",
        },
        corsHeaders
      );
    }
    if (method === "POST" && subpath === "/hypotheses/resolve") {
      const { rateLimitHit: resolveRate } = helpers;
      if (typeof resolveRate === "function") {
        const hit = await resolveRate(db, `v2_hypotheses_resolve:${callerUserId}`, 30, 60);
        if (hit) return rateLimitedProblem(request, hit, "hypothesis resolve rate limit exceeded", corsHeaders);
      }
      if (!accessRead.ok || accessRead.subject.owner_user_id !== callerUserId) {
        return problem(request, 403, "Forbidden", "only owner may resolve hypotheses", corsHeaders);
      }
      const body = await readJsonBody(request);
      const unknownResolve = rejectUnknownKeys(body, new Set(["hypothesis_id", "note"]));
      if (unknownResolve) return problem(request, 400, "Bad Request", unknownResolve, corsHeaders);
      if (!body.hypothesis_id) {
        return problem(request, 400, "Bad Request", "hypothesis_id required", corsHeaders);
      }
      if (typeof body.hypothesis_id !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(body.hypothesis_id)) {
        return problem(request, 400, "Bad Request", "hypothesis_id must be an id string", corsHeaders);
      }
      if (body.note != null && (typeof body.note !== "string" || body.note.length > 500 || /[\u0000-\u001f\u007f]/.test(body.note))) {
        return problem(request, 400, "Bad Request", "note must be a string up to 500 chars without control characters", corsHeaders);
      }
      const hyp = await db
        .prepare("SELECT id FROM subject_hypotheses WHERE id = ? AND subject_id = ?")
        .bind(body.hypothesis_id, subjectId)
        .first();
      if (!hyp) return problem(request, 404, "Not Found", "hypothesis not on subject", corsHeaders);
      const now = new Date().toISOString();
      const row = await db.prepare("SELECT metadata_json FROM subject_hypotheses WHERE id = ?").bind(body.hypothesis_id).first();
      let rawMeta = {};
      try {
        rawMeta = JSON.parse(row?.metadata_json || "{}");
      } catch {
        rawMeta = {};
      }
      const meta = {};
      if (rawMeta && typeof rawMeta === "object" && !Array.isArray(rawMeta)) {
        for (const [k, v] of Object.entries(rawMeta).slice(0, 32)) {
          if (typeof k !== "string" || !/^[a-zA-Z0-9_.:-]{1,64}$/.test(k)) continue;
          if (v == null || typeof v === "boolean" || typeof v === "number") {
            meta[k] = v;
            continue;
          }
          if (typeof v === "string" && v.length <= 500 && !/[\u0000-\u001f\u007f]/.test(v)) {
            meta[k] = v;
          }
        }
      }
      meta.resolved_at = now;
      meta.status = "resolved";
      if (typeof body.note === "string") meta.resolve_note = body.note;
      const metaJson = JSON.stringify(meta);
      if (metaJson.length > 8192) {
        return problem(request, 413, "Payload Too Large", "hypothesis metadata exceeds 8KiB", corsHeaders);
      }
      await db
        .prepare("UPDATE subject_hypotheses SET metadata_json = ? WHERE id = ?")
        .bind(metaJson, body.hypothesis_id)
        .run();
      return json(
        request,
        200,
        {
          subject_id: subjectId,
          resolved: body.hypothesis_id,
          status: "resolved",
          release_status: "HOLD",
        },
        corsHeaders
      );
    }
    if (method === "GET" && subpath === "/reports") {
      if (!accessRead.ok) return problem(request, accessRead.status, accessRead.title, accessRead.detail, corsHeaders);
      const rows = await db
        .prepare(
          `SELECT id, analysis_run_id, level, status, created_at, updated_at
           FROM l1_reports WHERE subject_id = ? ORDER BY created_at DESC LIMIT 100`
        )
        .bind(subjectId)
        .all();
      return json(
        request,
        200,
        {
          reports: (rows.results || []).map((r) => ({
            id: r.id,
            analysis_run_id: r.analysis_run_id,
            level: r.level,
            status: r.status || "draft",
            created_at: r.created_at,
            updated_at: r.updated_at || null,
          })),
          release_status: "HOLD",
        },
        corsHeaders
      );
    }
    if (method === "POST" && subpath === "/data-exports") {
      const { rateLimitHit: exportRate } = helpers;
      if (typeof exportRate === "function") {
        const hit = await exportRate(db, `v2_data_exports:${callerUserId}`, 10, 60);
        if (hit) return rateLimitedProblem(request, hit, "data export rate limit exceeded", corsHeaders);
      }
      if (!accessRead.ok || accessRead.subject.owner_user_id !== callerUserId) {
        return problem(request, 403, "Forbidden", "owner only", corsHeaders);
      }
      if (accessRead.subject.status === "deleted") {
        return problem(request, 409, "Conflict", "subject deleted; data export refused", corsHeaders);
      }
      const body = await readJsonBody(request);
      const unknownExport = rejectUnknownKeys(
        body,
        new Set(["format", "include_reports", "include_observations", "reason"])
      );
      if (unknownExport) return problem(request, 400, "Bad Request", unknownExport, corsHeaders);
      if (body.format != null) {
        if (typeof body.format !== "string" || !["json", "zip"].includes(body.format)) {
          return problem(request, 400, "Bad Request", "format must be json|zip", corsHeaders);
        }
      }
      if (body.include_reports != null && typeof body.include_reports !== "boolean") {
        return problem(request, 400, "Bad Request", "include_reports must be boolean", corsHeaders);
      }
      if (body.include_observations != null && typeof body.include_observations !== "boolean") {
        return problem(request, 400, "Bad Request", "include_observations must be boolean", corsHeaders);
      }
      if (body.reason != null && (typeof body.reason !== "string" || body.reason.length > 200 || /[\u0000-\u001f\u007f]/.test(body.reason))) {
        return problem(request, 400, "Bad Request", "reason must be a string up to 200 chars without control characters", corsHeaders);
      }
      const bid = id();
      const now = new Date().toISOString();
      const exportMeta = {
        type: "privacy_data_export",
        format: body?.format === "zip" ? "zip" : "json",
        include_reports: body?.include_reports !== false,
        include_observations: body?.include_observations !== false,
      };
      if (typeof body?.reason === "string") exportMeta.reason = body.reason;
      await db
        .prepare(`INSERT INTO offline_batches (id, subject_id, status, items_json, created_at) VALUES (?, ?, 'export_queued', ?, ?)`)
        .bind(bid, subjectId, JSON.stringify(exportMeta), now)
        .run();
      return json(
        request,
        202,
        {
          id: bid,
          subject_id: subjectId,
          status: "queued",
          format: exportMeta.format,
          release_status: "HOLD",
        },
        corsHeaders
      );
    }
    if (method === "POST" && subpath === "/offline-batches") {
      const { rateLimitHit: offlineRate } = helpers;
      if (typeof offlineRate === "function") {
        const hit = await offlineRate(db, `v2_offline_batches:${callerUserId}`, 20, 60);
        if (hit) return rateLimitedProblem(request, hit, "offline batch rate limit exceeded", corsHeaders);
      }
      let offlineAccess = accessRead;
      if (!accessRead.ok || accessRead.subject.owner_user_id !== callerUserId) {
        offlineAccess = await assertSubjectAccess(db, { callerUserId, subjectId, resource: "observation", action: "write" });
        if (!offlineAccess.ok) return problem(request, offlineAccess.status, offlineAccess.title, offlineAccess.detail, corsHeaders);
      }
      if (offlineAccess.subject.status === "deleted") {
        return problem(request, 409, "Conflict", "subject deleted; offline sync refused", corsHeaders);
      }
      const body = await readJsonBody(request);
      const unknownOffline = rejectUnknownKeys(body, new Set(["items"]));
      if (unknownOffline) return problem(request, 400, "Bad Request", unknownOffline, corsHeaders);
      const items = Array.isArray(body.items) ? body.items : null;
      if (!items) return problem(request, 400, "Bad Request", "items array required", corsHeaders);
      if (items.length > 100) return problem(request, 413, "Payload Too Large", "max 100 offline items per batch", corsHeaders);
      const sanitized = [];
      for (const item of items) {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          return problem(request, 400, "Bad Request", "each offline item must be a plain object", corsHeaders);
        }
        const keys = Object.keys(item);
        if (keys.length > 32) {
          return problem(request, 400, "Bad Request", "offline item exceeds 32 keys", corsHeaders);
        }
        const entry = {};
        for (const k of keys) {
          if (typeof k !== "string" || k.length > 64 || !/^[a-zA-Z0-9_.:-]+$/.test(k)) {
            return problem(request, 400, "Bad Request", "offline item key invalid", corsHeaders);
          }
          const v = item[k];
          if (v == null || typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
            if (typeof v === "string") {
              if (v.length > 2048) {
                return problem(request, 413, "Payload Too Large", "offline item string exceeds 2KiB", corsHeaders);
              }
              if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)) {
                return problem(request, 400, "Bad Request", "offline item string contains control characters", corsHeaders);
              }
            }
            entry[k] = v;
            continue;
          }
          return problem(request, 400, "Bad Request", "offline item values must be scalar", corsHeaders);
        }
        sanitized.push(entry);
      }
      const encoded = JSON.stringify(sanitized);
      if (encoded.length > 65536) {
        return problem(request, 413, "Payload Too Large", "offline batch JSON exceeds 64KiB", corsHeaders);
      }
      const bid = id();
      const now = new Date().toISOString();
      await db
        .prepare(`INSERT INTO offline_batches (id, subject_id, status, items_json, created_at) VALUES (?, ?, 'accepted', ?, ?)`)
        .bind(bid, subjectId, encoded, now)
        .run();
      return json(
        request,
        202,
        { id: bid, status: "accepted", item_count: sanitized.length, release_status: "HOLD" },
        corsHeaders
      );
    }
    const offlineOne = subpath.match(/^\/offline-batches\/([^/]+)$/);
    if (method === "GET" && offlineOne) {
      if (!isPathId(offlineOne[1], { min: 8, max: 64 })) {
        return problem(request, 400, "Bad Request", "offline_batch_id invalid", corsHeaders);
      }
      if (!accessRead.ok) return problem(request, accessRead.status, accessRead.title, accessRead.detail, corsHeaders);
      const row = await db.prepare(`SELECT * FROM offline_batches WHERE id = ? AND subject_id = ?`).bind(offlineOne[1], subjectId).first();
      if (!row) return problem(request, 404, "Not Found", "offline batch", corsHeaders);
      let items = [];
      try {
        const parsed = JSON.parse(row.items_json || "[]");
        const rawItems = Array.isArray(parsed) ? parsed : [parsed];
        items = rawItems.slice(0, 100).map((item) => {
          if (item && typeof item === "object" && !Array.isArray(item)) {
            return projectShallowScalars(item, { maxKeys: 32, maxString: 2048 });
          }
          return {};
        });
      } catch {
        items = [];
      }
      return json(
        request,
        200,
        {
          id: row.id,
          subject_id: row.subject_id,
          status: row.status,
          created_at: row.created_at,
          item_count: items.length,
          items,
          release_status: "HOLD",
        },
        corsHeaders
      );
    }
    if (method === "GET" && subpath === "/resonance/summary") {
      if (!accessRead.ok) return problem(request, accessRead.status, accessRead.title, accessRead.detail, corsHeaders);
      return json(
        request,
        200,
        {
          subject_id: subjectId,
          resonance: { score: null, status: "insufficient_data" },
          release_status: "HOLD",
          evidence: "NOT_CHECKED",
        },
        corsHeaders
      );
    }
  }

  // ============================================================================
  // Unified Life Code Synthesis, Real Timeline 0–99, Synastry & Universe.iai.one Federation
  // QA-BE-03, QA-BE-07, QA-BE-08 hardened: rate limits, strict key allowlists,
  // owner-bound federated identity, and fail-closed MCP consent checks.
  // ============================================================================
  if (method === "POST" && path === "/synthesis/full") {
    const { rateLimitHit: synRate } = helpers;
    if (typeof synRate === "function") {
      const hit = await synRate(db, `v2_synthesis_full:${callerUserId}`, 20, 60);
      if (hit) return rateLimitedProblem(request, hit, "synthesis rate limit exceeded", corsHeaders);
    }
    let body;
    try {
      body = await readJsonBody(request);
    } catch (e) {
      return problem(request, e?.status || 400, "Bad Request", jsonBodyErrorDetail(e, "invalid JSON"), corsHeaders);
    }
    const unknownSyn = rejectUnknownKeys(
      body,
      new Set([
        "full_name",
        "fullName",
        "birth_date",
        "birthDate",
        "birth_time",
        "birthTime",
        "timezone",
        "latitude",
        "longitude",
        "gender",
        "digits",
        "y_policy",
        "yPolicy",
        "life_path_variant",
        "lifePathVariant",
        "ipip_responses",
        "resonance_scores",
        "past_events",
      ])
    );
    if (unknownSyn) return problem(request, 400, "Bad Request", unknownSyn, corsHeaders);
    const fn = body.full_name || body.fullName;
    const bd = body.birth_date || body.birthDate;
    const errMsg = requireNameDate(fn, bd);
    if (errMsg) return problem(request, 400, "Bad Request", errMsg, corsHeaders);
    try {
      const synthesis = await synthesizeFullLifeCode({
        fullName: fn.trim(),
        birthDate: bd,
        birthTime: body.birth_time ?? body.birthTime ?? null,
        timezone: typeof body.timezone === "string" ? body.timezone : "Asia/Ho_Chi_Minh",
        latitude: Number.isFinite(body.latitude) ? body.latitude : 21.0285,
        longitude: Number.isFinite(body.longitude) ? body.longitude : 105.8542,
        coordsProvided: Number.isFinite(body.latitude) && Number.isFinite(body.longitude),
        gender: typeof body.gender === "string" ? body.gender : "male",
        digits: typeof body.digits === "string" ? body.digits : null,
        yPolicy: typeof (body.y_policy || body.yPolicy) === "string" ? (body.y_policy || body.yPolicy) : "auto",
        lifePathVariant:
          typeof (body.life_path_variant || body.lifePathVariant) === "string"
            ? (body.life_path_variant || body.lifePathVariant)
            : "all_digits",
        ipipResponses: body.ipip_responses && typeof body.ipip_responses === "object" ? body.ipip_responses : null,
        resonanceScores: body.resonance_scores && typeof body.resonance_scores === "object" ? body.resonance_scores : null,
        pastEvents: Array.isArray(body.past_events) ? body.past_events.slice(0, 30) : [],
      });
      return json(request, 200, synthesis, corsHeaders);
    } catch (e) {
      return problem(request, 400, "Bad Request", e?.message || "synthesis failed", corsHeaders);
    }
  }

  if (method === "POST" && path === "/timeline/0-99") {
    const { rateLimitHit: tlRate } = helpers;
    if (typeof tlRate === "function") {
      const hit = await tlRate(db, `v2_timeline_0_99:${callerUserId}`, 20, 60);
      if (hit) return rateLimitedProblem(request, hit, "timeline rate limit exceeded", corsHeaders);
    }
    let body;
    try {
      body = await readJsonBody(request);
    } catch (e) {
      return problem(request, e?.status || 400, "Bad Request", jsonBodyErrorDetail(e, "invalid JSON"), corsHeaders);
    }
    const unknownTl = rejectUnknownKeys(
      body,
      new Set([
        "subject_id",
        "subjectId",
        "full_name",
        "fullName",
        "birth_date",
        "birthDate",
        "birth_time",
        "birthTime",
        "timezone",
        "gender",
        "past_events",
      ])
    );
    if (unknownTl) return problem(request, 400, "Bad Request", unknownTl, corsHeaders);
    const requestedSubjectId = body.subject_id || body.subjectId || null;
    let subjectProfile = null;
    if (requestedSubjectId != null) {
      if (!isPathId(requestedSubjectId, { min: 8, max: 64 })) {
        return problem(request, 400, "Bad Request", "subject_id invalid", corsHeaders);
      }
      const eventAccess = await assertSubjectAccess(db, {
        callerUserId,
        subjectId: requestedSubjectId,
        resource: "subject",
        action: "read",
      });
      if (!eventAccess.ok || eventAccess.subject.owner_user_id !== callerUserId) {
        return problem(request, 403, "Forbidden", "only owner may use stored life-event calibration", corsHeaders);
      }
      subjectProfile = eventAccess.subject.head_version_id
        ? await db.prepare("SELECT * FROM profile_versions WHERE id = ?").bind(eventAccess.subject.head_version_id).first()
        : null;
    }
    const fn = body.full_name || body.fullName || subjectProfile?.full_name || "Subject";
    const bd = body.birth_date || body.birthDate || subjectProfile?.birth_date;
    const errMsg = requireNameDate(fn, bd);
    if (errMsg) return problem(request, 400, "Bad Request", errMsg, corsHeaders);
    try {
      const explicitEvents = Array.isArray(body.past_events) ? body.past_events.slice(0, 30) : [];
      let storedEvents = [];
      if (requestedSubjectId != null) {
        const rows = await db
          .prepare(
            `SELECT event_year, event_age, category, label, intensity
             FROM life_events_calibration WHERE subject_id = ? ORDER BY event_year ASC, created_at ASC LIMIT 30`
          )
          .bind(requestedSubjectId)
          .all();
        storedEvents = (rows.results || []).map((row) => ({
          year: row.event_year,
          age: Number.isInteger(row.event_age) ? row.event_age : null,
          category: typeof row.category === "string" ? row.category : "change",
          label: typeof row.label === "string" ? row.label : "",
          intensity: row.intensity ?? null,
        }));
      }
      const seenEvents = new Set();
      const pastEvents = [...storedEvents, ...explicitEvents]
        .filter((ev) => ev && typeof ev === "object" && !Array.isArray(ev))
        .filter((ev) => {
          const key = `${ev.year}|${ev.age}|${String(ev.category || "").toLowerCase()}|${String(ev.label || "").toLowerCase()}`;
          if (seenEvents.has(key)) return false;
          seenEvents.add(key);
          return true;
        })
        .slice(0, 30);
      const synthesis = await synthesizeFullLifeCode({
        fullName: fn.trim(),
        birthDate: bd,
        birthTime: body.birth_time ?? body.birthTime ?? subjectProfile?.birth_time ?? null,
        timezone:
          typeof body.timezone === "string"
            ? body.timezone
            : typeof subjectProfile?.timezone === "string"
              ? subjectProfile.timezone
              : "Asia/Ho_Chi_Minh",
        gender:
          typeof body.gender === "string"
            ? body.gender
            : typeof subjectProfile?.gender === "string"
              ? subjectProfile.gender
              : "male",
        pastEvents,
      });
      return json(
        request,
        200,
        {
          provenance_hash: synthesis.provenance_hash,
          timeline_0_99: synthesis.timeline_0_99,
          event_calibration: synthesis.event_calibration,
          subject_id: requestedSubjectId || null,
          stored_life_events_loaded: storedEvents.length,
        },
        corsHeaders
      );
    } catch (e) {
      return problem(request, 400, "Bad Request", e?.message || "timeline computation failed", corsHeaders);
    }
  }

  if (method === "POST" && path === "/synastry/compare") {
    const { rateLimitHit: synaRate } = helpers;
    if (typeof synaRate === "function") {
      const hit = await synaRate(db, `v2_synastry:${callerUserId}`, 20, 60);
      if (hit) return rateLimitedProblem(request, hit, "synastry rate limit exceeded", corsHeaders);
    }
    let body;
    try {
      body = await readJsonBody(request);
    } catch (e) {
      return problem(request, e?.status || 400, "Bad Request", jsonBodyErrorDetail(e, "invalid JSON"), corsHeaders);
    }
    const unknownSyna = rejectUnknownKeys(body, new Set(["subject_a", "subject_b"]));
    if (unknownSyna) return problem(request, 400, "Bad Request", unknownSyna, corsHeaders);
    if (!body.subject_a || !body.subject_b || typeof body.subject_a !== "object" || typeof body.subject_b !== "object") {
      return problem(request, 400, "Bad Request", "subject_a and subject_b are required objects", corsHeaders);
    }
    try {
      const synastry = await computeMultiSubjectSynastry({
        subjectA: {
          fullName: body.subject_a.full_name || body.subject_a.fullName,
          birthDate: body.subject_a.birth_date || body.subject_a.birthDate,
          birthTime: body.subject_a.birth_time ?? body.subject_a.birthTime ?? null,
          gender: body.subject_a.gender || "male",
        },
        subjectB: {
          fullName: body.subject_b.full_name || body.subject_b.fullName,
          birthDate: body.subject_b.birth_date || body.subject_b.birthDate,
          birthTime: body.subject_b.birth_time ?? body.subject_b.birthTime ?? null,
          gender: body.subject_b.gender || "female",
        },
      });
      return json(request, 200, synastry, corsHeaders);
    } catch (e) {
      return problem(request, 400, "Bad Request", e?.message || "synastry failed", corsHeaders);
    }
  }

  // Universe.iai.one Federation — Consent-gated Blueprint & CycleVector endpoints
  const uniBp = path.match(/^\/universe\/blueprint\/([^/]+)$/);
  if (method === "GET" && uniBp) {
    const { rateLimitHit: uniRate } = helpers;
    if (typeof uniRate === "function") {
      const hit = await uniRate(db, `v2_universe_blueprint:${callerUserId}`, 20, 60);
      if (hit) return rateLimitedProblem(request, hit, "universe blueprint rate limit exceeded", corsHeaders);
    }
    const subjectId = uniBp[1];
    if (!isPathId(subjectId)) return problem(request, 400, "Bad Request", "subject_id invalid", corsHeaders);
    const acc = await assertSubjectAccess(db, { callerUserId, subjectId, resource: "subject", action: "read" });
    if (!acc.ok) return problem(request, acc.status, acc.title, acc.detail, corsHeaders);
    const consent = await latestAnalysisConsent(db, subjectId);
    if (!consent) return problem(request, 403, "Consent Required", "Active analysis consent is required for Universe blueprint", corsHeaders);
    const pv = await db
      .prepare("SELECT * FROM profile_versions WHERE subject_id = ? ORDER BY version_num DESC LIMIT 1")
      .bind(subjectId)
      .first();
    if (!pv) return problem(request, 404, "Profile Missing", "Subject has no profile version", corsHeaders);
    // QA-BE-08: Always resolve iai_account_id from the subject OWNER, never a delegated grantee
    const fed = await db
      .prepare("SELECT iai_account_id FROM iai_federated_identities WHERE local_user_id = ? AND revoked_at IS NULL LIMIT 1")
      .bind(acc.subject.owner_user_id)
      .first();
    const synthesis = await synthesizeFullLifeCode({
      fullName: pv.full_name,
      birthDate: pv.birth_date,
      birthTime: pv.birth_time ?? null,
      timezone: pv.timezone || "Asia/Ho_Chi_Minh",
      gender: pv.gender || "male",
    });
    const blueprint = buildUniverseBlueprint({ subjectId, iaiAccountId: fed?.iai_account_id || null, synthesis });
    const ev = buildCloudEvent({ type: "one.iai.lifecode.blueprint.exported", subjectId, data: { provenance_hash: synthesis.provenance_hash } });
    return json(request, 200, { blueprint, cloud_event: ev }, corsHeaders);
  }

  const uniCv = path.match(/^\/universe\/cycle-vector\/([^/]+)$/);
  if (method === "GET" && uniCv) {
    const { rateLimitHit: uniCvRate } = helpers;
    if (typeof uniCvRate === "function") {
      const hit = await uniCvRate(db, `v2_universe_cycle_vector:${callerUserId}`, 20, 60);
      if (hit) return rateLimitedProblem(request, hit, "universe cycle-vector rate limit exceeded", corsHeaders);
    }
    const subjectId = uniCv[1];
    if (!isPathId(subjectId)) return problem(request, 400, "Bad Request", "subject_id invalid", corsHeaders);
    const acc = await assertSubjectAccess(db, { callerUserId, subjectId, resource: "subject", action: "read" });
    if (!acc.ok) return problem(request, acc.status, acc.title, acc.detail, corsHeaders);
    const consent = await latestAnalysisConsent(db, subjectId);
    if (!consent) return problem(request, 403, "Consent Required", "Active analysis consent is required for Universe cycle vector", corsHeaders);
    const pv = await db
      .prepare("SELECT * FROM profile_versions WHERE subject_id = ? ORDER BY version_num DESC LIMIT 1")
      .bind(subjectId)
      .first();
    if (!pv) return problem(request, 404, "Profile Missing", "Subject has no profile version", corsHeaders);
    const urlObj = new URL(request.url);
    const targetYear = Number(urlObj.searchParams.get("year")) || new Date().getUTCFullYear();
    const synthesis = await synthesizeFullLifeCode({
      fullName: pv.full_name,
      birthDate: pv.birth_date,
      birthTime: pv.birth_time ?? null,
      timezone: pv.timezone || "Asia/Ho_Chi_Minh",
      gender: pv.gender || "male",
    });
    const cycleVector = buildUniverseCycleVector({ subjectId, synthesis, targetYear });
    return json(request, 200, { cycle_vector: cycleVector }, corsHeaders);
  }

  // Universe.iai.one MCP Tool Server (Deterministic, Consent-Gated)
  if (method === "GET" && path === "/mcp/tools") {
    return json(request, 200, { protocol: "mcp-lifecode-v1", tools: MCP_TOOLS_CATALOG }, corsHeaders);
  }

  if (method === "POST" && path === "/mcp/call") {
    const { rateLimitHit: mcpRate } = helpers;
    if (typeof mcpRate === "function") {
      const hit = await mcpRate(db, `v2_mcp_call:${callerUserId}`, 20, 60);
      if (hit) return rateLimitedProblem(request, hit, "mcp call rate limit exceeded", corsHeaders);
    }
    let body;
    try {
      body = await readJsonBody(request);
    } catch (e) {
      return problem(request, e?.status || 400, "Bad Request", jsonBodyErrorDetail(e, "invalid JSON"), corsHeaders);
    }
    const unknownMcp = rejectUnknownKeys(body, new Set(["tool", "arguments"]));
    if (unknownMcp) return problem(request, 400, "Bad Request", unknownMcp, corsHeaders);
    const toolDef = MCP_TOOLS_CATALOG.find((t) => t.name === body.tool);
    if (!toolDef) return problem(request, 404, "Unknown Tool", `MCP tool "${body.tool}" not registered`, corsHeaders);
    const args = body.arguments && typeof body.arguments === "object" && !Array.isArray(body.arguments) ? body.arguments : {};

    // QA-BE-03: Fail-closed subject access & active consent enforcement for EVERY consent-gated MCP tool
    let resolvedIaiAccountId = null;
    if (toolDef.requires_subject_consent) {
      if (toolDef.name === "lifecode.compare_subjects") {
        const subAId = args.subject_a?.subject_id;
        const subBId = args.subject_b?.subject_id;
        if (!isPathId(subAId) || !isPathId(subBId)) {
          return problem(
            request,
            400,
            "Subject Consent Required",
            "subject_a.subject_id and subject_b.subject_id are required for lifecode.compare_subjects",
            corsHeaders
          );
        }
        for (const sid of [subAId, subBId]) {
          const acc = await assertSubjectAccess(db, { callerUserId, subjectId: sid, resource: "subject", action: "read" });
          if (!acc.ok) return problem(request, acc.status, acc.title, acc.detail, corsHeaders);
          const consent = await latestAnalysisConsent(db, sid);
          if (!consent) return problem(request, 403, "Consent Required", "Both subjects require active analysis consent for synastry comparison", corsHeaders);
        }
      } else {
        if (!isPathId(args.subject_id)) {
          return problem(
            request,
            400,
            "Subject Consent Required",
            `valid subject_id is required for consent-gated MCP tool "${toolDef.name}"`,
            corsHeaders
          );
        }
        const acc = await assertSubjectAccess(db, { callerUserId, subjectId: args.subject_id, resource: "subject", action: "read" });
        if (!acc.ok) return problem(request, acc.status, acc.title, acc.detail, corsHeaders);
        const consent = await latestAnalysisConsent(db, args.subject_id);
        if (!consent) return problem(request, 403, "Consent Required", "Subject consent required before AI tool access", corsHeaders);
        const fed = await db
          .prepare("SELECT iai_account_id FROM iai_federated_identities WHERE local_user_id = ? AND revoked_at IS NULL LIMIT 1")
          .bind(acc.subject.owner_user_id)
          .first();
        resolvedIaiAccountId = fed?.iai_account_id || null;
      }
    }
    try {
      const result = await dispatchMcpTool({ toolName: toolDef.name, args, iaiAccountId: resolvedIaiAccountId });
      return json(request, 200, result, corsHeaders);
    } catch (e) {
      return problem(request, 400, "Tool Execution Error", e?.message || "MCP call failed", corsHeaders);
    }
  }

  return null;
}
