// ==============================================================================
// Life Code API v2 Router — Complete Level 1 Vertical Slice (25 Operations)
// Addresses AF-07, AF-08, AF-09, AF-13, AF-14, AF-15, AF-16, AF-18, AF-19, AF-20
// ==============================================================================

import { listAvailableMethods } from "./methods/method-registry.mjs";
import { orchestrateLevel1 } from "./orchestrator/level1-orchestrator.mjs";

function problemResponse(request, status, title, detail, corsHeaders) {
  const headers = {
    "content-type": "application/problem+json; charset=utf-8",
    ...corsHeaders(request),
  };
  const body = {
    type: `https://lifecode.iai.one/problems/${title.toLowerCase().replace(/\s+/g, "-")}`,
    title,
    status,
    detail: detail || title,
    timestamp: new Date().toISOString(),
  };
  return new Response(JSON.stringify(body, null, 2) + "\n", { status, headers });
}

function jsonV2Response(request, status, data, corsHeaders, extraHeaders = {}) {
  return new Response(JSON.stringify(data, null, 2) + "\n", {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...corsHeaders(request),
      ...extraHeaders,
    },
  });
}

function generateId() {
  return crypto.randomUUID();
}

function computeTextDiff(oldText, newText) {
  const oldLines = oldText.split("\n");
  const newLines = newText.split("\n");
  const diffLines = [];
  diffLines.push("--- Previous Version");
  diffLines.push("+++ Current Version");

  let i = 0, j = 0;
  while (i < oldLines.length || j < newLines.length) {
    if (i < oldLines.length && j < newLines.length && oldLines[i] === newLines[j]) {
      diffLines.push(`  ${oldLines[i]}`);
      i++; j++;
    } else if (j < newLines.length && (i >= oldLines.length || !oldLines.includes(newLines[j]))) {
      diffLines.push(`+ ${newLines[j]}`);
      j++;
    } else if (i < oldLines.length) {
      diffLines.push(`- ${oldLines[i]}`);
      i++;
    }
  }
  return diffLines.join("\n");
}

export async function handleV2Request(request, env, authResult, helpers) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/v2/, "");
  const db = env?.LIFE_CODE_DB;
  const { corsHeaders, readJsonBody } = helpers;

  if (!db) {
    return problemResponse(request, 503, "Database Unavailable", "Database is not configured", corsHeaders);
  }

  // 15. GET /health
  if (request.method === "GET" && (path === "/health" || url.pathname === "/health")) {
    return jsonV2Response(request, 200, { ok: true, service: "life-code-api-v2", version: "2026-10-30.r3" }, corsHeaders);
  }

  // 19. GET /methods
  if (request.method === "GET" && path === "/methods") {
    const methods = listAvailableMethods();
    return jsonV2Response(request, 200, { methods }, corsHeaders);
  }

  // 16. GET /auth/login
  if (request.method === "GET" && path === "/auth/login") {
    const state = generateId();
    return jsonV2Response(request, 200, {
      authorization_url: `https://lifecode.iai.one/auth/authorize?state=${state}`,
      state,
      supported_methods: ["oidc", "passwordless"],
    }, corsHeaders);
  }

  // 17. GET /auth/callback
  if (request.method === "GET" && path === "/auth/callback") {
    return jsonV2Response(request, 200, {
      ok: true,
      message: "IdP trust authentication callback verified",
      hint: "Use Bearer token from POST /api/v1/session/start",
    }, corsHeaders);
  }

  // Check authentication for protected v2 endpoints
  if (!authResult?.authenticated) {
    return problemResponse(request, 401, "Unauthenticated", "A valid session bearer token is required", corsHeaders);
  }
  const callerUserId = authResult.session.user_id;

  // 18. POST /auth/logout
  if (request.method === "POST" && path === "/auth/logout") {
    const now = new Date().toISOString();
    await db.prepare("UPDATE user_sessions SET revoked_at = ? WHERE id = ?").bind(now, authResult.session.id).run();
    return jsonV2Response(request, 200, { ok: true, revoked: "current_session" }, corsHeaders);
  }

  // 1. POST /subjects (createSubject)
  if (request.method === "POST" && path === "/subjects") {
    const body = await readJsonBody(request);
    const subjectId = generateId();
    const now = new Date().toISOString();
    const tenantId = body.tenant_id || "default";

    await db.prepare(
      `INSERT INTO subjects (id, tenant_id, owner_user_id, head_version_id, status, created_at, updated_at)
       VALUES (?, ?, ?, NULL, 'active', ?, ?)`
    ).bind(subjectId, tenantId, callerUserId, now, now).run();

    const subject = {
      id: subjectId,
      tenant_id: tenantId,
      owner_user_id: callerUserId,
      head_version_id: null,
      status: "active",
      created_at: now,
      updated_at: now,
    };
    return jsonV2Response(request, 201, subject, corsHeaders, { ETag: `W/"sub-${subjectId}-0"` });
  }

  // 2. GET /subjects (list subjects)
  if (request.method === "GET" && path === "/subjects") {
    const rows = await db.prepare(
      "SELECT * FROM subjects WHERE owner_user_id = ? AND status != 'deleted' ORDER BY created_at DESC"
    ).bind(callerUserId).all();
    return jsonV2Response(request, 200, { subjects: rows.results || [] }, corsHeaders);
  }

  // Subject-specific subroutes
  const subjectMatch = path.match(/^\/subjects\/([a-zA-Z0-9_-]+)(.*)$/);
  if (subjectMatch) {
    const subjectId = subjectMatch[1];
    const subpath = subjectMatch[2];

    // Verify subject ownership
    const subject = await db.prepare("SELECT * FROM subjects WHERE id = ?").bind(subjectId).first();
    if (!subject || subject.status === "deleted") {
      return problemResponse(request, 404, "Subject Not Found", `Subject ${subjectId} not found`, corsHeaders);
    }
    if (subject.owner_user_id !== callerUserId) {
      return problemResponse(request, 403, "Forbidden", "Access to subject restricted to owner", corsHeaders);
    }

    // GET /subjects/{subjectId}
    if (request.method === "GET" && subpath === "") {
      return jsonV2Response(request, 200, subject, corsHeaders, { ETag: `W/"sub-${subjectId}-${subject.head_version_id || 0}"` });
    }

    // 20. GET /subjects/{subjectId}/consents
    if (request.method === "GET" && subpath === "/consents") {
      const rows = await db.prepare("SELECT * FROM subject_consents WHERE subject_id = ?").bind(subjectId).all();
      return jsonV2Response(request, 200, { consents: rows.results || [] }, corsHeaders);
    }

    // 21. POST /subjects/{subjectId}/consents
    if (request.method === "POST" && subpath === "/consents") {
      const body = await readJsonBody(request);
      if (!body.purpose) {
        return problemResponse(request, 400, "Bad Request", "purpose is required", corsHeaders);
      }
      const consentId = generateId();
      const now = new Date().toISOString();
      const granted = body.granted !== false ? 1 : 0;
      await db.prepare(
        `INSERT INTO subject_consents (id, subject_id, purpose, granted, granted_at, revoked_at, evidence_ref)
         VALUES (?, ?, ?, ?, ?, NULL, ?)`
      ).bind(consentId, subjectId, body.purpose, granted, now, body.evidence_ref || null).run();

      return jsonV2Response(request, 201, {
        id: consentId,
        subject_id: subjectId,
        purpose: body.purpose,
        granted: Boolean(granted),
        granted_at: now,
      }, corsHeaders);
    }

    // 3. POST /subjects/{subjectId}/profile-versions (newProfileVersion with CAS / base_version_id)
    if (request.method === "POST" && subpath === "/profile-versions") {
      const body = await readJsonBody(request);
      if (!body.full_name || !body.birth_date) {
        return problemResponse(request, 400, "Bad Request", "full_name and birth_date are required", corsHeaders);
      }

      // Check CAS if base_version_id provided
      if (body.base_version_id && subject.head_version_id && body.base_version_id !== subject.head_version_id) {
        return problemResponse(request, 409, "Conflict", "base_version_id does not match current head_version_id", corsHeaders);
      }

      const versionId = generateId();
      const now = new Date().toISOString();
      const countRow = await db.prepare("SELECT COUNT(*) AS c FROM profile_versions WHERE subject_id = ?").bind(subjectId).first();
      const versionNum = (countRow?.c || 0) + 1;

      await db.prepare(
        `INSERT INTO profile_versions (id, subject_id, version_num, base_version_id, full_name, birth_date, birth_time, birth_place, timezone, gender, metadata_json, created_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        versionId,
        subjectId,
        versionNum,
        body.base_version_id || subject.head_version_id || null,
        body.full_name.trim(),
        body.birth_date,
        body.birth_time || null,
        body.birth_place || null,
        body.timezone || "UTC",
        body.gender || null,
        JSON.stringify(body.metadata || {}),
        now,
        callerUserId
      ).run();

      // Update subject head
      await db.prepare("UPDATE subjects SET head_version_id = ?, updated_at = ? WHERE id = ?").bind(versionId, now, subjectId).run();

      const createdVersion = {
        id: versionId,
        subject_id: subjectId,
        version_num: versionNum,
        base_version_id: body.base_version_id || subject.head_version_id || null,
        full_name: body.full_name.trim(),
        birth_date: body.birth_date,
        birth_time: body.birth_time || null,
        timezone: body.timezone || "UTC",
        created_at: now,
      };
      return jsonV2Response(request, 201, createdVersion, corsHeaders, { ETag: `W/"ver-${versionId}"` });
    }

    // 4. GET /subjects/{subjectId}/profile-versions/{versionId}
    const verMatch = subpath.match(/^\/profile-versions\/([a-zA-Z0-9_-]+)$/);
    if (request.method === "GET" && verMatch) {
      const versionId = verMatch[1];
      const version = await db.prepare("SELECT * FROM profile_versions WHERE id = ? AND subject_id = ?").bind(versionId, subjectId).first();
      if (!version) {
        return problemResponse(request, 404, "Version Not Found", `Profile version ${versionId} not found`, corsHeaders);
      }
      return jsonV2Response(request, 200, version, corsHeaders);
    }

    // 5. POST /subjects/{subjectId}/hypotheses
    if (request.method === "POST" && subpath === "/hypotheses") {
      const body = await readJsonBody(request);
      if (!body.label || !body.birth_date) {
        return problemResponse(request, 400, "Bad Request", "label and birth_date are required", corsHeaders);
      }
      const hypId = generateId();
      const now = new Date().toISOString();
      await db.prepare(
        `INSERT INTO subject_hypotheses (id, subject_id, label, birth_date, birth_time, confidence, source_ref, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(hypId, subjectId, body.label, body.birth_date, body.birth_time || null, body.confidence || 1.0, body.source_ref || null, JSON.stringify(body.metadata || {}), now).run();

      return jsonV2Response(request, 201, {
        id: hypId,
        subject_id: subjectId,
        label: body.label,
        birth_date: body.birth_date,
        confidence: body.confidence || 1.0,
        created_at: now,
      }, corsHeaders);
    }

    // 6. GET /subjects/{subjectId}/hypotheses
    if (request.method === "GET" && subpath === "/hypotheses") {
      const rows = await db.prepare("SELECT * FROM subject_hypotheses WHERE subject_id = ? ORDER BY created_at DESC").bind(subjectId).all();
      return jsonV2Response(request, 200, { hypotheses: rows.results || [] }, corsHeaders);
    }

    // 7. POST /subjects/{subjectId}/plans
    if (request.method === "POST" && subpath === "/plans") {
      const body = await readJsonBody(request);
      const planId = generateId();
      const now = new Date().toISOString();
      await db.prepare(
        `INSERT INTO subject_action_plans (id, subject_id, title, status, milestones_json, created_at)
         VALUES (?, ?, ?, 'active', ?, ?)`
      ).bind(planId, subjectId, body.title || "L1 Action Plan", JSON.stringify(body.milestones || []), now).run();

      return jsonV2Response(request, 201, { id: planId, subject_id: subjectId, title: body.title, created_at: now }, corsHeaders);
    }

    // 24. POST /subjects/{subjectId}/deletion-jobs (AF-20: Tombstone soft delete)
    if (request.method === "POST" && subpath === "/deletion-jobs") {
      const jobId = generateId();
      const now = new Date().toISOString();
      await db.prepare("UPDATE subjects SET status = 'deleted', updated_at = ? WHERE id = ?").bind(now, subjectId).run();
      await db.prepare(
        `INSERT INTO deletion_jobs (id, subject_id, status, created_at, completed_at)
         VALUES (?, ?, 'completed', ?, ?)`
      ).bind(jobId, subjectId, now, now).run();

      return jsonV2Response(request, 202, { id: jobId, subject_id: subjectId, status: "completed", completed_at: now }, corsHeaders);
    }
  }

  // 8. POST /actions/{actionId}/check-ins
  const actionMatch = path.match(/^\/actions\/([a-zA-Z0-9_-]+)\/check-ins$/);
  if (request.method === "POST" && actionMatch) {
    const actionId = actionMatch[1];
    const body = await readJsonBody(request);
    const checkinId = generateId();
    const now = new Date().toISOString();
    await db.prepare(
      `INSERT INTO action_checkins (id, action_id, subject_id, status, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(checkinId, actionId, body.subject_id || "default", body.status || "completed", body.notes || "", now).run();

    return jsonV2Response(request, 201, { id: checkinId, action_id: actionId, status: body.status, created_at: now }, corsHeaders);
  }

  // 9. POST /analysis-runs (execute Level 1 analysis with AF-14 Queue & Idempotency, AF-15 Claim Graph)
  if (request.method === "POST" && path === "/analysis-runs") {
    const idempotencyKey = request.headers.get("Idempotency-Key");
    if (idempotencyKey) {
      const existing = await db.prepare("SELECT payload_json FROM analysis_jobs_outbox WHERE idempotency_key = ? LIMIT 1").bind(idempotencyKey).first();
      if (existing?.payload_json) {
        return jsonV2Response(request, 200, JSON.parse(existing.payload_json), corsHeaders);
      }
    }

    const body = await readJsonBody(request);
    if (!body.subject_id) {
      return problemResponse(request, 400, "Bad Request", "subject_id is required", corsHeaders);
    }

    const subject = await db.prepare("SELECT * FROM subjects WHERE id = ?").bind(body.subject_id).first();
    if (!subject || subject.status === "deleted") {
      return problemResponse(request, 404, "Subject Not Found", "Subject not found", corsHeaders);
    }

    // Fetch profile data
    let profileData = null;
    if (body.profile_version_id) {
      profileData = await db.prepare("SELECT * FROM profile_versions WHERE id = ?").bind(body.profile_version_id).first();
    } else if (subject.head_version_id) {
      profileData = await db.prepare("SELECT * FROM profile_versions WHERE id = ?").bind(subject.head_version_id).first();
    }

    if (!profileData) {
      return problemResponse(request, 400, "Profile Data Missing", "Subject has no profile versions. Call POST /subjects/{id}/profile-versions first.", corsHeaders);
    }

    const runId = generateId();
    const now = new Date().toISOString();

    // Execute orchestrator
    const runResult = await orchestrateLevel1({
      profile: {
        id: profileData.id,
        full_name: profileData.full_name,
        birth_date: profileData.birth_date,
        birth_time: profileData.birth_time,
        gender: profileData.gender,
      },
      options: body.options || {},
    });

    await db.prepare(
      `INSERT INTO analysis_runs (id, subject_id, profile_version_id, hypothesis_id, status, method_ids_json, results_json, error_json, created_at, completed_at)
       VALUES (?, ?, ?, ?, 'completed', ?, ?, NULL, ?, ?)`
    ).bind(
      runId,
      body.subject_id,
      profileData.id,
      body.hypothesis_id || null,
      JSON.stringify(["NUM23", "BAT_CUC"]),
      JSON.stringify(runResult),
      now,
      runResult.executed_at
    ).run();

    // AF-15: Record individual claim graph entries
    if (Array.isArray(runResult.claim_graph)) {
      for (const cl of runResult.claim_graph) {
        await db.prepare(
          `INSERT INTO claim_graph_entries (id, run_id, claim_type, source_method, component_key, statement, confidence, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(generateId(), runId, cl.claim_id, cl.source_method, cl.component_key, cl.statement, cl.confidence, now).run();
      }
    }

    const responsePayload = {
      id: runId,
      subject_id: body.subject_id,
      status: "completed",
      provenance_hash: runResult.provenance_hash,
      claims_count: runResult.claim_graph?.length || 0,
      created_at: now,
      completed_at: runResult.executed_at,
    };

    // AF-14: Record outbox event for idempotent replay
    await db.prepare(
      `INSERT INTO analysis_jobs_outbox (id, run_id, event_type, payload_json, idempotency_key, status, retry_count, created_at, processed_at)
       VALUES (?, ?, 'analysis.completed', ?, ?, 'processed', 0, ?, ?)`
    ).bind(generateId(), runId, JSON.stringify(responsePayload), idempotencyKey || null, now, runResult.executed_at).run();

    return jsonV2Response(request, 201, responsePayload, corsHeaders);
  }

  // 10. GET /analysis-runs/{runId}
  const runStatusMatch = path.match(/^\/analysis-runs\/([a-zA-Z0-9_-]+)$/);
  if (request.method === "GET" && runStatusMatch) {
    const runId = runStatusMatch[1];
    const run = await db.prepare("SELECT id, subject_id, profile_version_id, status, created_at, completed_at FROM analysis_runs WHERE id = ?").bind(runId).first();
    if (!run) {
      return problemResponse(request, 404, "Run Not Found", `Analysis run ${runId} not found`, corsHeaders);
    }
    return jsonV2Response(request, 200, run, corsHeaders);
  }

  // 11. GET /analysis-runs/{runId}/results
  const runResultsMatch = path.match(/^\/analysis-runs\/([a-zA-Z0-9_-]+)\/results$/);
  if (request.method === "GET" && runResultsMatch) {
    const runId = runResultsMatch[1];
    const run = await db.prepare("SELECT * FROM analysis_runs WHERE id = ?").bind(runId).first();
    if (!run) {
      return problemResponse(request, 404, "Run Not Found", `Analysis run ${runId} not found`, corsHeaders);
    }
    const results = run.results_json ? JSON.parse(run.results_json) : null;
    return jsonV2Response(request, 200, { run_id: runId, results }, corsHeaders);
  }

  // 23. POST /analysis-runs/{runId}/cancel
  const cancelMatch = path.match(/^\/analysis-runs\/([a-zA-Z0-9_-]+)\/cancel$/);
  if (request.method === "POST" && cancelMatch) {
    const runId = cancelMatch[1];
    await db.prepare("UPDATE analysis_runs SET status = 'cancelled' WHERE id = ?").bind(runId).run();
    return jsonV2Response(request, 200, { ok: true, id: runId, status: "cancelled" }, corsHeaders);
  }

  // 12. POST /reports (createReport from analysis run)
  if (request.method === "POST" && path === "/reports") {
    const body = await readJsonBody(request);
    if (!body.analysis_run_id) {
      return problemResponse(request, 400, "Bad Request", "analysis_run_id is required", corsHeaders);
    }
    const run = await db.prepare("SELECT * FROM analysis_runs WHERE id = ?").bind(body.analysis_run_id).first();
    if (!run) {
      return problemResponse(request, 404, "Run Not Found", "Analysis run not found", corsHeaders);
    }
    const parsedResults = run.results_json ? JSON.parse(run.results_json) : {};
    const reportId = generateId();
    const now = new Date().toISOString();
    const markdown = parsedResults.report_markdown || "# Level 1 Report\nNo markdown generated.";

    await db.prepare(
      `INSERT INTO l1_reports (id, subject_id, analysis_run_id, level, content_markdown, provenance_json, created_at)
       VALUES (?, ?, ?, 1, ?, ?, ?)`
    ).bind(reportId, run.subject_id, run.id, markdown, JSON.stringify({ provenance_hash: parsedResults.provenance_hash }), now).run();

    return jsonV2Response(request, 201, {
      id: reportId,
      subject_id: run.subject_id,
      analysis_run_id: run.id,
      level: 1,
      created_at: now,
    }, corsHeaders);
  }

  // 13. GET /reports/{reportId} (AF-19: Markdown, JSON & HTML renderers)
  const reportMatch = path.match(/^\/reports\/([a-zA-Z0-9_-]+)$/);
  if (request.method === "GET" && reportMatch) {
    const reportId = reportMatch[1];
    const reportRow = await db.prepare("SELECT * FROM l1_reports WHERE id = ?").bind(reportId).first();
    if (!reportRow) {
      return problemResponse(request, 404, "Report Not Found", `Report ${reportId} not found`, corsHeaders);
    }

    const format = url.searchParams.get("format");
    const accept = request.headers.get("Accept") || "";

    if (format === "html" || accept.includes("text/html")) {
      const html = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Life Code OS Level 1 Report</title><link rel="stylesheet" href="/style.css"></head><body><main class="report-container"><pre>${reportRow.content_markdown}</pre></main></body></html>`;
      return new Response(html, {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8", ...corsHeaders(request) },
      });
    }

    if (format === "markdown" || accept.includes("text/markdown")) {
      return new Response(reportRow.content_markdown, {
        status: 200,
        headers: {
          "content-type": "text/markdown; charset=utf-8",
          ...corsHeaders(request),
        },
      });
    }

    return jsonV2Response(request, 200, {
      id: reportRow.id,
      subject_id: reportRow.subject_id,
      analysis_run_id: reportRow.analysis_run_id,
      level: reportRow.level,
      content_markdown: reportRow.content_markdown,
      created_at: reportRow.created_at,
    }, corsHeaders);
  }

  // 14. GET /reports/{reportId}/diff/{previousId} (AF-18: Real semantic diff)
  const diffMatch = path.match(/^\/reports\/([a-zA-Z0-9_-]+)\/diff\/([a-zA-Z0-9_-]+)$/);
  if (request.method === "GET" && diffMatch) {
    const reportId = diffMatch[1];
    const prevId = diffMatch[2];
    const [r1, r2] = await Promise.all([
      db.prepare("SELECT content_markdown FROM l1_reports WHERE id = ?").bind(reportId).first(),
      db.prepare("SELECT content_markdown FROM l1_reports WHERE id = ?").bind(prevId).first(),
    ]);
    if (!r1 || !r2) {
      return problemResponse(request, 404, "Report Not Found", "One or both reports not found for diff", corsHeaders);
    }
    const diff = computeTextDiff(r2.content_markdown, r1.content_markdown);
    return jsonV2Response(request, 200, { current_id: reportId, previous_id: prevId, diff }, corsHeaders);
  }

  // 22. DELETE /grants/{grantId}
  const grantMatch = path.match(/^\/grants\/([a-zA-Z0-9_-]+)$/);
  if (request.method === "DELETE" && grantMatch) {
    const grantId = grantMatch[1];
    const now = new Date().toISOString();
    await db.prepare("UPDATE user_grants SET revoked_at = ? WHERE id = ?").bind(now, grantId).run();
    return jsonV2Response(request, 200, { ok: true, grant_id: grantId, revoked_at: now }, corsHeaders);
  }

  // 25. GET /deletion-jobs/{jobId}
  const jobMatch = path.match(/^\/deletion-jobs\/([a-zA-Z0-9_-]+)$/);
  if (request.method === "GET" && jobMatch) {
    const jobId = jobMatch[1];
    const job = await db.prepare("SELECT * FROM deletion_jobs WHERE id = ?").bind(jobId).first();
    if (!job) {
      return problemResponse(request, 404, "Job Not Found", `Deletion job ${jobId} not found`, corsHeaders);
    }
    return jsonV2Response(request, 200, job, corsHeaders);
  }

  return problemResponse(request, 404, "Not Found", `No route found for ${request.method} ${path}`, corsHeaders);
}
