// ==============================================================================
// Life Code OS — Unified API v2 Client & Bilingual Interactive Runtime (Team 2)
// Closes DEC15-05: Connects real UI directly to API v2 25-op L1 slice, Synthesis,
// Real Timeline 0-99, Consent/Deletion controls, and handles errors cleanly.
// ==============================================================================

(function (global) {
  "use strict";

  const DEFAULT_API_BASE =
    (global.location && (global.location.hostname === "127.0.0.1" || global.location.hostname === "localhost"))
      ? (global.LIFE_CODE_LOCAL_API || global.location.origin)
      : "https://life-code-api.tranhatam.workers.dev";

  const STORAGE_KEYS = {
    token: "lc_session_token",
    subjectId: "lc_v2_subject_id",
    profileVersionId: "lc_v2_profile_version_id",
    etag: "lc_v2_subject_etag",
    lastReportId: "lc_v2_last_report_id",
    prevReportId: "lc_v2_prev_report_id",
    lastRunId: "lc_v2_last_run_id",
    locale: "lc_locale",
  };

  function getApiBase() {
    if (global.LIFE_CODE_LOCAL_API) return global.LIFE_CODE_LOCAL_API;
    if (global.location && (global.location.hostname === "127.0.0.1" || global.location.hostname === "localhost")) {
      return global.location.origin;
    }
    return (global.LIFE_CODE_APP && global.LIFE_CODE_APP.apiBase) || "https://life-code-api.tranhatam.workers.dev";
  }

  function getToken() {
    return localStorage.getItem(STORAGE_KEYS.token) || "";
  }

  function clearPrivateLocalState() {
    for (const k of Object.values(STORAGE_KEYS)) {
      if (k !== STORAGE_KEYS.locale) localStorage.removeItem(k);
    }
    localStorage.removeItem("life_code_profile");
    localStorage.removeItem("life_code_last_result");
  }

  async function apiFetch(path, { method = "GET", body = null, headers = {}, requireAuth = true } = {}) {
    const token = getToken();
    const finalHeaders = { ...headers };
    if (body !== null) finalHeaders["Content-Type"] = "application/json";
    if (requireAuth && token) finalHeaders["Authorization"] = `Bearer ${token}`;

    const res = await fetch(`${getApiBase()}${path}`, {
      method,
      headers: finalHeaders,
      body: body !== null ? JSON.stringify(body) : undefined,
    });

    const contentType = res.headers.get("content-type") || "";
    const isJson = contentType.includes("json");
    const data = isJson ? await res.json().catch(() => ({})) : await res.text();

    if (!res.ok) {
      const err = new Error(
        (data && (data.detail || data.message || data.error)) || `HTTP ${res.status}`
      );
      err.status = res.status;
      err.problem = data;
      throw err;
    }

    return { status: res.status, headers: res.headers, data };
  }

  async function ensureSession(name = "Life Code User") {
    if (getToken()) return getToken();
    const { data } = await apiFetch("/api/v1/session/start", {
      method: "POST",
      body: { name },
      requireAuth: false,
    });
    if (data && data.session_token) {
      localStorage.setItem(STORAGE_KEYS.token, data.session_token);
      return data.session_token;
    }
    throw new Error("Không thể khởi tạo phiên làm việc an toàn.");
  }

  async function runLevel1Flow({
    fullName,
    birthDate,
    birthTime = null,
    timezone = "Asia/Ho_Chi_Minh",
    gender = "unspecified",
    digits = null,
    yPolicy = "auto",
    lifePathVariant = "all_digits",
    userGoals = [],
    consentGranted = true,
  }) {
    if (!consentGranted) {
      const err = new Error("Cần sự đồng thuận rõ ràng trước khi lưu hồ sơ và chạy phân tích Level 1.");
      err.status = 403;
      throw err;
    }

    await ensureSession(fullName);

    // 1. Create or reuse Subject
    let subjectId = localStorage.getItem(STORAGE_KEYS.subjectId);
    if (!subjectId) {
      const subRes = await apiFetch("/api/v2/subjects", { method: "POST", body: {} });
      subjectId = subRes.data.id;
      localStorage.setItem(STORAGE_KEYS.subjectId, subjectId);
    }

    // 2. Record Explicit Purpose Consent
    await apiFetch(`/api/v2/subjects/${subjectId}/consents`, {
      method: "POST",
      body: {
        purpose: "analysis",
        granted: true,
        evidence_ref: `web-l1-intake-${new Date().toISOString().slice(0, 10)}`,
      },
    });

    // 3. Create Immutable Profile Version (CAS with ETag/If-Match when revising)
    const prevVersionId = localStorage.getItem(STORAGE_KEYS.profileVersionId);
    const prevEtag = localStorage.getItem(STORAGE_KEYS.etag);
    const pvHeaders = {};
    if (prevEtag) pvHeaders["If-Match"] = prevEtag;

    const pvBody = {
      full_name: fullName,
      birth_date: birthDate,
      timezone,
      gender,
    };
    if (birthTime) pvBody.birth_time = birthTime;
    if (prevVersionId) pvBody.base_version_id = prevVersionId;
    if (digits || (userGoals && userGoals.length)) {
      pvBody.metadata = {};
      if (digits) pvBody.metadata.phone = digits;
      if (userGoals && userGoals.length) pvBody.metadata.goals = userGoals.slice(0, 3).join(" | ");
    }

    const pvRes = await apiFetch(`/api/v2/subjects/${subjectId}/profile-versions`, {
      method: "POST",
      headers: pvHeaders,
      body: pvBody,
    });
    const versionId = pvRes.data.id;
    const newEtag = pvRes.headers.get("etag") || "";
    localStorage.setItem(STORAGE_KEYS.profileVersionId, versionId);
    if (newEtag) localStorage.setItem(STORAGE_KEYS.etag, newEtag);

    // 4. Trigger Analysis Run with deterministic Idempotency-Key
    const idemKey = `l1-${subjectId.slice(0, 8)}-${versionId.slice(0, 8)}`;
    const runRes = await apiFetch("/api/v2/analysis-runs", {
      method: "POST",
      headers: { "Idempotency-Key": idemKey, "X-Drain-Jobs": "1" },
      body: {
        subject_id: subjectId,
        profile_version_id: versionId,
        options: {
          y_policy: yPolicy,
          life_path_variant: lifePathVariant,
          ...(userGoals && userGoals.length ? { goal_1: userGoals[0] } : {}),
        },
      },
    });
    const runId = runRes.data.id;
    localStorage.setItem(STORAGE_KEYS.lastRunId, runId);

    // 4b. Poll until analysis run finishes if queued asynchronously (HTTP 202)
    let runStatus = runRes.data.status;
    for (let attempt = 0; attempt < 30 && runStatus !== "completed"; attempt += 1) {
      if (runStatus === "failed" || runStatus === "cancelled") {
        throw new Error(`Phiên tính toán kết thúc với trạng thái: ${runStatus}`);
      }
      await new Promise((r) => setTimeout(r, 120));
      const pollRes = await apiFetch(`/api/v2/analysis-runs/${runId}`);
      runStatus = pollRes.data.status;
    }
    if (runStatus !== "completed") {
      throw new Error(`Phiên tính toán đang ở hàng đợi (${runStatus}); vui lòng kiểm tra lại sau.`);
    }

    // 5. Fetch Results & Compile 14-Section Level 1 Report
    const resultsRes = await apiFetch(`/api/v2/analysis-runs/${runId}/results`);
    const reportCreateRes = await apiFetch("/api/v2/reports", {
      method: "POST",
      body: { analysis_run_id: runId },
    });
    const reportId = reportCreateRes.data.id;
    const oldReportId = localStorage.getItem(STORAGE_KEYS.lastReportId);
    if (oldReportId && oldReportId !== reportId) {
      localStorage.setItem(STORAGE_KEYS.prevReportId, oldReportId);
    }
    localStorage.setItem(STORAGE_KEYS.lastReportId, reportId);

    const reportRes = await apiFetch(`/api/v2/reports/${reportId}`);

    // 6. Optional Unified Multi-Method Synthesis + Real Timeline 0-99
    let synthesis = null;
    try {
      const synRes = await apiFetch("/api/v2/synthesis/full", {
        method: "POST",
        body: {
          full_name: fullName,
          birth_date: birthDate,
          birth_time: birthTime || null,
          timezone,
          gender,
          digits: digits || null,
          y_policy: yPolicy,
          life_path_variant: lifePathVariant,
        },
      });
      synthesis = synRes.data;
    } catch {
      synthesis = null;
    }

    return {
      subjectId,
      versionId,
      runId,
      reportId,
      prevReportId: localStorage.getItem(STORAGE_KEYS.prevReportId) || null,
      results: resultsRes.data,
      report: reportRes.data,
      synthesis,
    };
  }

  async function revokeConsentAndClear() {
    const subjectId = localStorage.getItem(STORAGE_KEYS.subjectId);
    if (subjectId && getToken()) {
      try {
        await apiFetch(`/api/v2/subjects/${subjectId}/consents`, {
          method: "POST",
          body: { purpose: "analysis", granted: false, evidence_ref: "user-ui-revoke" },
        });
        await apiFetch(`/api/v2/subjects/${subjectId}/deletion-jobs`, {
          method: "POST",
          body: {},
        });
      } catch {
        // Still clear local state unconditionally on privacy request
      }
    }
    clearPrivateLocalState();
  }

  global.LIFE_CODE_V2 = {
    STORAGE_KEYS,
    getApiBase,
    getToken,
    apiFetch,
    ensureSession,
    runLevel1Flow,
    revokeConsentAndClear,
    clearPrivateLocalState,
  };
})(window);
