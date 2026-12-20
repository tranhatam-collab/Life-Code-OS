// ==============================================================================
// Life Code OS — Unified API v2 Client, Bilingual Runtime & Privacy-Safe PWA Helpers
// Team 2 frontend surface. Never renders raw API JSON to end users.
// ==============================================================================

(function (global) {
  "use strict";

  const PRODUCTION_API_BASE = "https://life-code-api.tranhatam.workers.dev";
  const STAGING_API_BASE = "https://life-code-api-staging.tranhatam.workers.dev";
  const REPORT_CACHE_NAME = "lc-consented-reports-v1";
  const CHECKIN_MIRROR_KEY = "lc_v2_checkin_mirror";

  const STORAGE_KEYS = {
    token: "lc_session_token",
    userId: "lc_user_id",
    subjectId: "lc_v2_subject_id",
    profileVersionId: "lc_v2_profile_version_id",
    etag: "lc_v2_subject_etag",
    lastReportId: "lc_v2_last_report_id",
    prevReportId: "lc_v2_prev_report_id",
    lastRunId: "lc_v2_last_run_id",
    profileSnapshot: "lc_v2_profile_snapshot",
    locale: "lc_locale",
  };

  const I18N = {
    vi: {
      localeName: "Tiếng Việt",
      errorNetwork: "Không thể kết nối máy chủ Life Code. Kiểm tra mạng rồi thử lại.",
      error400: "Dữ kiện chưa hợp lệ. Vui lòng kiểm tra lại biểu mẫu.",
      error401: "Phiên làm việc đã hết hạn hoặc chưa được xác thực. Hệ thống sẽ tạo phiên an toàn mới khi bạn thử lại.",
      error403: "Bạn chưa có quyền hoặc đồng thuận hợp lệ cho thao tác này.",
      error404: "Không tìm thấy dữ liệu yêu cầu. Hồ sơ có thể đã bị xóa hoặc chưa được tạo.",
      error409: "Dữ liệu đã thay đổi ở một phiên hoặc thẻ khác. Cần tải phiên bản mới nhất trước khi lưu lại.",
      error412: "Điều kiện phiên bản không còn khớp. Cần tải phiên bản mới nhất trước khi lưu lại.",
      error413: "Dữ liệu gửi lên quá lớn. Hãy rút ngắn nội dung rồi thử lại.",
      error422: "Phương pháp cũ đã bị vô hiệu hóa. Luồng này phải dùng API v2.",
      error428: "Hệ thống yêu cầu xác nhận phiên bản hồ sơ mới nhất trước khi ghi.",
      error429: "Bạn đang thao tác quá nhanh. Vui lòng chờ một chút rồi thử lại.",
      error500: "Máy chủ đang gặp sự cố tạm thời. Vui lòng thử lại sau.",
      progressSession: "Đang khởi tạo phiên làm việc an toàn…",
      progressSubject: "Đang xác nhận chủ thể và vùng dữ liệu…",
      progressConsent: "Đang ghi nhận đồng thuận mục đích phân tích…",
      progressProfile: "Đang lưu phiên bản hồ sơ bất biến bằng CAS…",
      progressRun: "Đang xếp lệnh tính toán Level 1…",
      progressPolling: "Đang chờ tiến trình tính toán hoàn tất…",
      progressReport: "Đang biên dịch báo cáo 14 mục…",
      progressSynthesis: "Đang đối chiếu đa bộ môn và bản đồ thời gian…",
      errorRunTimeout: "Tiến trình phân tích vẫn đang được hàng đợi xử lý. Trên staging, worker có thể chạy theo chu kỳ vài phút; hãy giữ phiên này hoặc thử lại sau.",
      consentRequired: "Cần đánh dấu đồng thuận rõ ràng cho purpose: analysis trước khi phân tích.",
    },
    en: {
      localeName: "English",
      errorNetwork: "Unable to reach the Life Code server. Check your connection and try again.",
      error400: "Some input is invalid. Please review the form.",
      error401: "Your session has expired or is not authenticated. A new safe session will be created when you retry.",
      error403: "You do not currently have permission or valid consent for this action.",
      error404: "The requested data was not found. The profile may have been deleted or not created yet.",
      error409: "The data changed in another session or tab. Load the latest version before saving again.",
      error412: "The profile version precondition no longer matches. Load the latest version before saving again.",
      error413: "The submitted data is too large. Shorten it and try again.",
      error422: "The legacy method is disabled. This flow must use API v2.",
      error428: "The system requires confirmation of the latest profile version before writing.",
      error429: "You are acting too quickly. Please wait a moment and try again.",
      error500: "The server is temporarily unavailable. Please try again later.",
      progressSession: "Starting a secure session…",
      progressSubject: "Confirming the subject and data boundary…",
      progressConsent: "Recording consent for the analysis purpose…",
      progressProfile: "Saving the immutable profile version with CAS…",
      progressRun: "Queueing the Level 1 analysis…",
      progressPolling: "Waiting for the analysis to finish…",
      progressReport: "Compiling the 14-section report…",
      progressSynthesis: "Comparing multi-method signals and the life timeline…",
      errorRunTimeout: "The analysis is still being processed by the queue. On staging, the worker can run on a multi-minute cycle; keep this session open or try again later.",
      consentRequired: "Explicit consent for purpose: analysis is required before analysis.",
    },
  };

  let sessionValidatedInMemory = false;

  function safeStorageGet(key) {
    try {
      return localStorage.getItem(key) || "";
    } catch {
      return "";
    }
  }

  function safeStorageSet(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, String(value));
    } catch {
      // Storage can be unavailable in hardened/private contexts; API flow still works in memory.
    }
  }

  function getLocale() {
    const saved = safeStorageGet(STORAGE_KEYS.locale);
    if (saved === "en" || saved === "vi") return saved;
    return (document.documentElement.lang || "vi").toLowerCase().startsWith("en") ? "en" : "vi";
  }

  function t(key, vars = {}) {
    const locale = getLocale();
    const table = I18N[locale] || I18N.vi;
    let text = table[key] || I18N.vi[key] || key;
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
    return text;
  }

  function applyStaticLocale(root = document) {
    const locale = getLocale();
    root.querySelectorAll("[data-en]").forEach((node) => {
      if (!node.dataset.viText) node.dataset.viText = node.textContent;
      node.textContent = locale === "en" ? node.dataset.en : node.dataset.viText;
    });
    root.querySelectorAll("[data-en-placeholder]").forEach((node) => {
      if (!node.dataset.viPlaceholder) node.dataset.viPlaceholder = node.getAttribute("placeholder") || "";
      node.setAttribute("placeholder", locale === "en" ? node.dataset.enPlaceholder : node.dataset.viPlaceholder);
    });
    root.querySelectorAll("[data-en-aria-label]").forEach((node) => {
      if (!node.dataset.viAriaLabel) node.dataset.viAriaLabel = node.getAttribute("aria-label") || "";
      node.setAttribute("aria-label", locale === "en" ? node.dataset.enAriaLabel : node.dataset.viAriaLabel);
    });
    document.documentElement.lang = locale;
    root.querySelectorAll("[data-locale-toggle]").forEach((button) => {
      button.textContent = locale === "vi" ? "EN" : "VI";
      button.setAttribute("lang", locale === "vi" ? "en" : "vi");
      button.setAttribute("aria-label", locale === "vi" ? "EN — Switch to English" : "VI — Chuyển sang tiếng Việt");
    });
  }

  function setLocale(locale) {
    const normalized = locale === "en" ? "en" : "vi";
    safeStorageSet(STORAGE_KEYS.locale, normalized);
    applyStaticLocale(document);
    document.dispatchEvent(new CustomEvent("lc:localechange", { detail: { locale: normalized } }));
  }

  function initLocale() {
    applyStaticLocale(document);
    document.querySelectorAll("[data-locale-toggle]").forEach((button) => {
      if (button.dataset.localeBound === "1") return;
      button.dataset.localeBound = "1";
      button.addEventListener("click", () => setLocale(getLocale() === "vi" ? "en" : "vi"));
    });
    return getLocale();
  }

  function escapeHtml(value) {
    const div = document.createElement("div");
    div.textContent = value == null ? "" : String(value);
    // textContent/innerHTML escapes &, < and >; quote escaping also makes the helper safe
    // inside double- or single-quoted HTML attributes used by the page templates.
    return div.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function getApiBase() {
    if (global.LIFE_CODE_LOCAL_API) return global.LIFE_CODE_LOCAL_API;
    const hostname = global.location ? global.location.hostname : "";
    if (hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1") {
      return global.location.origin;
    }
    if (hostname === "life-code-os.pages.dev" || hostname.endsWith(".life-code-os.pages.dev")) {
      return STAGING_API_BASE;
    }
    if (hostname === "lifecode.iai.one" || hostname.endsWith(".lifecode.iai.one")) {
      return PRODUCTION_API_BASE;
    }
    return (global.LIFE_CODE_APP && global.LIFE_CODE_APP.apiBase) || PRODUCTION_API_BASE;
  }

  function getToken() {
    return safeStorageGet(STORAGE_KEYS.token);
  }

  function shortDetail(detail) {
    if (typeof detail !== "string") return "";
    const clean = detail.replace(/\s+/g, " ").trim();
    return clean ? clean.slice(0, 220) : "";
  }

  function describeError(err) {
    if (!err) return t("errorNetwork");
    const status = Number(err.status || 0);
    let key = "errorNetwork";
    if (status === 400) key = "error400";
    else if (status === 401) key = "error401";
    else if (status === 403) key = "error403";
    else if (status === 404) key = "error404";
    else if (status === 409) key = "error409";
    else if (status === 412) key = "error412";
    else if (status === 413) key = "error413";
    else if (status === 422) key = "error422";
    else if (status === 428) key = "error428";
    else if (status === 429) key = "error429";
    else if (status >= 500) key = "error500";
    const friendly = t(key);
    const detail = shortDetail(err.problem && (err.problem.detail || err.problem.title));
    if (detail && detail !== err.message && !/^HTTP \d+/.test(detail)) {
      return `${friendly} ${detail}`;
    }
    if (!status && err.message && err.message !== "Failed to fetch") return `${friendly} (${shortDetail(err.message)})`;
    return friendly;
  }

  async function apiFetch(path, { method = "GET", body = null, headers = {}, requireAuth = true, operation = "api" } = {}) {
    const token = getToken();
    const finalHeaders = { ...headers };
    if (body !== null) finalHeaders["Content-Type"] = "application/json";
    if (requireAuth && token) finalHeaders["Authorization"] = `Bearer ${token}`;

    let res;
    try {
      res = await fetch(`${getApiBase()}${path}`, {
        method,
        headers: finalHeaders,
        body: body !== null ? JSON.stringify(body) : undefined,
      });
    } catch (networkError) {
      const err = new Error(networkError?.message || "Network request failed");
      err.status = 0;
      err.operation = operation;
      err.userMessage = describeError(err);
      throw err;
    }

    const contentType = res.headers.get("content-type") || "";
    const isJson = contentType.includes("json");
    const data = isJson ? await res.json().catch(() => ({})) : await res.text();

    if (!res.ok) {
      const detail = data && typeof data === "object" ? shortDetail(data.detail || data.message || data.error || data.title) : "";
      const err = new Error(detail || `HTTP ${res.status}`);
      err.status = res.status;
      err.problem = data && typeof data === "object" ? data : { detail: String(data || "").slice(0, 220) };
      err.operation = operation;
      err.userMessage = describeError(err);
      throw err;
    }

    return { status: res.status, headers: res.headers, data };
  }

  async function ensureSession(name = "Life Code User") {
    const existing = getToken();
    if (existing && sessionValidatedInMemory) return existing;
    if (existing) {
      try {
        await apiFetch("/api/v2/auth/sessions", { operation: "validate-session" });
        sessionValidatedInMemory = true;
        return existing;
      } catch (err) {
        if (err.status === 401) {
          safeStorageSet(STORAGE_KEYS.token, null);
          safeStorageSet(STORAGE_KEYS.userId, null);
          sessionValidatedInMemory = false;
        } else {
          // Do not lock the user out on a transient validation/network problem.
          return existing;
        }
      }
    }

    const locale = getLocale() === "en" ? "en-US" : "vi-VN";
    const { data } = await apiFetch("/api/v1/session/start", {
      method: "POST",
      body: {
        name: name || "Life Code User",
        locale,
        device_label: "Life Code OS Web L1",
      },
      requireAuth: false,
      operation: "session-start",
    });
    if (data && data.session_token) {
      safeStorageSet(STORAGE_KEYS.token, data.session_token);
      if (data.user_id) safeStorageSet(STORAGE_KEYS.userId, data.user_id);
      sessionValidatedInMemory = true;
      return data.session_token;
    }
    const err = new Error("Session token missing");
    err.status = 401;
    err.userMessage = describeError(err);
    throw err;
  }

  function invalidateSession() {
    safeStorageSet(STORAGE_KEYS.token, null);
    safeStorageSet(STORAGE_KEYS.userId, null);
    sessionValidatedInMemory = false;
  }

  function saveProfileSnapshot(profile) {
    safeStorageSet(
      STORAGE_KEYS.profileSnapshot,
      JSON.stringify({
        full_name: profile.fullName || profile.full_name || "",
        birth_date: profile.birthDate || profile.birth_date || "",
        birth_time: profile.birthTime ?? profile.birth_time ?? null,
        birth_place: profile.birthPlace ?? profile.birth_place ?? null,
        timezone: profile.timezone || "Asia/Ho_Chi_Minh",
        gender: profile.gender || "unspecified",
        digits: profile.digits || null,
        goal: Array.isArray(profile.userGoals) ? profile.userGoals[0] || "" : profile.goal || "",
        saved_at: new Date().toISOString(),
      })
    );
  }

  function readProfileSnapshot() {
    try {
      const raw = safeStorageGet(STORAGE_KEYS.profileSnapshot);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async function refreshSubjectCas(subjectId) {
    const res = await apiFetch(`/api/v2/subjects/${subjectId}`, { operation: "read-subject-cas" });
    safeStorageSet(STORAGE_KEYS.profileVersionId, res.data.head_version_id || "");
    safeStorageSet(STORAGE_KEYS.etag, res.headers.get("etag") || "");
    return res.data;
  }

  async function getOrCreateSubject() {
    let subjectId = safeStorageGet(STORAGE_KEYS.subjectId);
    if (subjectId) {
      try {
        const subject = await refreshSubjectCas(subjectId);
        return subject.id;
      } catch (err) {
        if (![401, 403, 404].includes(err.status)) throw err;
        if (err.status === 401) throw err;
        safeStorageSet(STORAGE_KEYS.subjectId, null);
        safeStorageSet(STORAGE_KEYS.profileVersionId, null);
        safeStorageSet(STORAGE_KEYS.etag, null);
      }
    }
    const subRes = await apiFetch("/api/v2/subjects", { method: "POST", body: {}, operation: "create-subject" });
    subjectId = subRes.data.id;
    safeStorageSet(STORAGE_KEYS.subjectId, subjectId);
    safeStorageSet(STORAGE_KEYS.profileVersionId, null);
    safeStorageSet(STORAGE_KEYS.etag, subRes.headers.get("etag") || "");
    return subjectId;
  }

  function isCasConflict(err) {
    return err && err.operation === "profile-version-cas" && [409, 412, 428].includes(Number(err.status));
  }

  async function runLevel1Flow({
    fullName,
    birthDate,
    birthTime = null,
    birthPlace = null,
    timezone = "Asia/Ho_Chi_Minh",
    gender = "unspecified",
    digits = null,
    yPolicy = "auto",
    lifePathVariant = "all_digits",
    userGoals = [],
    consentGranted = true,
    onProgress = null,
  }) {
    const notify = (step, extra = {}) => {
      if (typeof onProgress === "function") onProgress(step, extra);
    };

    if (!consentGranted) {
      const err = new Error(t("consentRequired"));
      err.status = 403;
      err.operation = "consent-client";
      err.userMessage = t("consentRequired");
      throw err;
    }

    notify("session");
    await ensureSession(fullName);

    notify("subject");
    const subjectId = await getOrCreateSubject();

    notify("consent");
    await apiFetch(`/api/v2/subjects/${subjectId}/consents`, {
      method: "POST",
      body: {
        purpose: "analysis",
        granted: true,
        evidence_ref: `web-l1-intake-${new Date().toISOString().slice(0, 10)}`,
      },
      operation: "grant-consent",
    });

    // Read the current head immediately before CAS. This avoids stale local state while
    // still preserving a real conflict if another tab writes between read and write.
    let headVersionId = "";
    let currentEtag = "";
    try {
      const subject = await refreshSubjectCas(subjectId);
      headVersionId = subject.head_version_id || "";
      currentEtag = safeStorageGet(STORAGE_KEYS.etag);
    } catch (err) {
      headVersionId = safeStorageGet(STORAGE_KEYS.profileVersionId);
      currentEtag = safeStorageGet(STORAGE_KEYS.etag);
    }

    notify("profile");
    const pvHeaders = {};
    if (currentEtag) pvHeaders["If-Match"] = currentEtag;
    const pvBody = {
      full_name: fullName,
      birth_date: birthDate,
      timezone,
      gender,
    };
    if (birthTime) pvBody.birth_time = birthTime;
    if (birthPlace) pvBody.birth_place = birthPlace;
    if (headVersionId) pvBody.base_version_id = headVersionId;
    if (digits || (userGoals && userGoals.length)) {
      pvBody.metadata = {};
      if (digits) pvBody.metadata.phone = digits;
      if (userGoals && userGoals.length) pvBody.metadata.goals = userGoals.slice(0, 3);
    }

    let pvRes;
    try {
      pvRes = await apiFetch(`/api/v2/subjects/${subjectId}/profile-versions`, {
        method: "POST",
        headers: pvHeaders,
        body: pvBody,
        operation: "profile-version-cas",
      });
    } catch (err) {
      err.operation = "profile-version-cas";
      err.userMessage = describeError(err);
      throw err;
    }

    const versionId = pvRes.data.id;
    safeStorageSet(STORAGE_KEYS.profileVersionId, versionId);
    safeStorageSet(STORAGE_KEYS.etag, pvRes.headers.get("etag") || "");

    notify("run");
    const idemKey = `l1-${subjectId.slice(0, 8)}-${versionId.slice(0, 8)}`;
    const isLocalApi = /^https?:\/\/(127\.0\.0\.1|localhost)(?::\d+)?/i.test(getApiBase());
    const runHeaders = { "Idempotency-Key": idemKey };
    if (isLocalApi) runHeaders["X-Drain-Jobs"] = "1";
    const runRes = await apiFetch("/api/v2/analysis-runs", {
      method: "POST",
      headers: runHeaders,
      body: {
        subject_id: subjectId,
        profile_version_id: versionId,
        options: {
          y_policy: yPolicy,
          life_path_variant: lifePathVariant,
          ...(userGoals && userGoals.length ? { user_goals: userGoals.slice(0, 3) } : {}),
        },
      },
      operation: "analysis-run-create",
    });
    const runId = runRes.data.id;
    safeStorageSet(STORAGE_KEYS.lastRunId, runId);

    notify("polling", { status: runRes.data.status || "queued" });
    let runStatus = runRes.data.status;
    // API v2 analysis is intentionally asynchronous. Local Strict-D1 drains in milliseconds,
    // while the staging consumer is cron-triggered and can legitimately take several minutes.
    // Use a bounded backoff instead of mistaking a healthy queued job for a conflict after a
    // few hundred milliseconds. The endpoint is rate-limited per minute, so cap at ~30 polls/min.
    const pollTimeoutMs = isLocalApi ? 30_000 : 6.5 * 60_000;
    const pollStartedAt = Date.now();
    const pollDeadline = pollStartedAt + pollTimeoutMs;
    let pollDelayMs = 250;
    let pollAttempt = 0;
    while (runStatus !== "completed" && Date.now() < pollDeadline) {
      if (runStatus === "failed" || runStatus === "cancelled") {
        const err = new Error(`Analysis run finished with status: ${runStatus}`);
        err.status = 409;
        err.operation = "analysis-run-poll";
        err.userMessage = describeError(err);
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, pollDelayMs));
      pollAttempt += 1;
      const pollRes = await apiFetch(`/api/v2/analysis-runs/${runId}`, { operation: "analysis-run-poll" });
      runStatus = pollRes.data.status;
      notify("polling", { status: runStatus, attempt: pollAttempt });
      pollDelayMs = Math.min(2000, Math.round(pollDelayMs * 1.25));
    }
    if (runStatus !== "completed") {
      const err = new Error(`Analysis run still queued after ${Math.round((Date.now() - pollStartedAt) / 1000)}s (${runStatus})`);
      err.status = 409;
      err.operation = "analysis-run-poll";
      err.userMessage = t("errorRunTimeout");
      throw err;
    }

    notify("report");
    const resultsRes = await apiFetch(`/api/v2/analysis-runs/${runId}/results`, { operation: "analysis-results" });
    const reportCreateRes = await apiFetch("/api/v2/reports", {
      method: "POST",
      body: { analysis_run_id: runId },
      operation: "report-create",
    });
    const reportId = reportCreateRes.data.id;
    const oldReportId = safeStorageGet(STORAGE_KEYS.lastReportId);
    if (oldReportId && oldReportId !== reportId) {
      safeStorageSet(STORAGE_KEYS.prevReportId, oldReportId);
    }
    safeStorageSet(STORAGE_KEYS.lastReportId, reportId);

    const reportRes = await apiFetch(`/api/v2/reports/${reportId}`, { operation: "report-read" });

    notify("synthesis");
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
        operation: "synthesis-full",
      });
      synthesis = synRes.data;
    } catch {
      synthesis = null;
    }

    saveProfileSnapshot({ fullName, birthDate, birthTime, birthPlace, timezone, gender, digits, userGoals });

    return {
      subjectId,
      versionId,
      runId,
      reportId,
      prevReportId: safeStorageGet(STORAGE_KEYS.prevReportId) || null,
      results: resultsRes.data,
      report: reportRes.data,
      synthesis,
      input: { fullName, birthDate, birthTime, birthPlace, timezone, gender, digits, yPolicy, lifePathVariant, userGoals },
    };
  }

  async function fetchTimeline099({ fullName, birthDate, birthTime = null, timezone = "Asia/Ho_Chi_Minh", gender = "unspecified", pastEvents = [] }) {
    const res = await apiFetch("/api/v2/timeline/0-99", {
      method: "POST",
      body: {
        full_name: fullName,
        birth_date: birthDate,
        birth_time: birthTime || null,
        timezone,
        gender,
        past_events: pastEvents,
      },
      operation: "timeline-0-99",
    });
    return res.data;
  }

  async function listPlans(subjectId) {
    const res = await apiFetch(`/api/v2/subjects/${subjectId}/plans`, { operation: "plans-list" });
    return Array.isArray(res.data?.plans) ? res.data.plans : [];
  }

  async function createPlan(subjectId, title, milestones) {
    const res = await apiFetch(`/api/v2/subjects/${subjectId}/plans`, {
      method: "POST",
      body: { title, milestones },
      operation: "plan-create",
    });
    return res.data;
  }

  function readCheckinMirror() {
    try {
      return JSON.parse(localStorage.getItem(CHECKIN_MIRROR_KEY) || "{}") || {};
    } catch {
      return {};
    }
  }

  function writeCheckinMirror(actionId, status, notes = "") {
    try {
      const mirror = readCheckinMirror();
      mirror[actionId] = { status, notes, updated_at: new Date().toISOString() };
      localStorage.setItem(CHECKIN_MIRROR_KEY, JSON.stringify(mirror));
    } catch {
      // API persistence is authoritative when a read endpoint is available; mirror is only a fallback.
    }
  }

  async function createCheckin(actionId, { status = "completed", notes = "", subjectId = null } = {}) {
    const body = { status, notes };
    if (subjectId) body.subject_id = subjectId;
    const res = await apiFetch(`/api/v2/actions/${actionId}/check-ins`, {
      method: "POST",
      body,
      operation: "action-checkin",
    });
    writeCheckinMirror(actionId, status, notes);
    return res.data;
  }

  async function cacheConsentedReport(payload) {
    if (!("caches" in global) || !payload || !payload.report || !payload.report.id) return false;
    try {
      const cache = await caches.open(REPORT_CACHE_NAME);
      const reportId = encodeURIComponent(payload.report.id);
      const body = JSON.stringify({
        cached_at: new Date().toISOString(),
        consent_purpose: "analysis",
        subject_id: payload.subjectId || payload.report.subject_id || null,
        input: payload.input || null,
        synthesis: payload.synthesis || null,
        report: payload.report,
      });
      await cache.put(
        new Request(`${location.origin}/__lc_consented_report_${reportId}`),
        new Response(body, { headers: { "Content-Type": "application/json; charset=utf-8" } })
      );
      return true;
    } catch {
      return false;
    }
  }

  async function readCachedConsentedReport(reportId) {
    if (!("caches" in global) || !reportId) return null;
    try {
      const cache = await caches.open(REPORT_CACHE_NAME);
      const response = await cache.match(new Request(`${location.origin}/__lc_consented_report_${encodeURIComponent(reportId)}`));
      if (!response) return null;
      return await response.json();
    } catch {
      return null;
    }
  }

  function deleteIndexedDatabase(name) {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.deleteDatabase(name);
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
        req.onblocked = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async function clearBrowserPrivateData() {
    try {
      localStorage.clear();
    } catch {
      // best effort
    }
    try {
      sessionStorage.clear();
    } catch {
      // best effort
    }
    sessionValidatedInMemory = false;

    if ("caches" in global) {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      } catch {
        // best effort
      }
    }

    if ("indexedDB" in global) {
      try {
        if (typeof indexedDB.databases === "function") {
          const dbs = await indexedDB.databases();
          await Promise.all((dbs || []).map((db) => db.name && deleteIndexedDatabase(db.name)));
        } else {
          await Promise.all(["life-code-os-private", "lc-private", "life-code-reports"].map(deleteIndexedDatabase));
        }
      } catch {
        // best effort
      }
    }

    try {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({ type: "LC_CLEAR_PRIVATE_DATA" });
      }
    } catch {
      // best effort
    }
  }

  function clearPrivateLocalState() {
    // Privacy semantics are intentionally strict: revoke/delete wipes all Web Storage,
    // including the locale preference, so no personal or behavioral residue remains.
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {
      // best effort
    }
    sessionValidatedInMemory = false;
  }

  async function revokeConsentAndClear() {
    const subjectId = safeStorageGet(STORAGE_KEYS.subjectId);
    const token = getToken();
    const outcome = { serverNotified: false, deletionJob: null, localCleared: false, error: null };
    if (subjectId && token) {
      try {
        await apiFetch(`/api/v2/subjects/${subjectId}/consents`, {
          method: "POST",
          body: { purpose: "analysis", granted: false, evidence_ref: "user-ui-revoke" },
          operation: "consent-revoke",
        });
        const deletion = await apiFetch(`/api/v2/subjects/${subjectId}/deletion-jobs`, {
          method: "POST",
          body: {},
          operation: "deletion-job-create",
        });
        outcome.serverNotified = true;
        outcome.deletionJob = deletion.data;
      } catch (err) {
        outcome.error = err;
      }
    }
    await clearBrowserPrivateData();
    outcome.localCleared = true;
    return outcome;
  }

  async function pollDeletionJob(jobId, { attempts = 6, intervalMs = 500, onStatus = null } = {}) {
    let latest = null;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const res = await apiFetch(`/api/v2/deletion-jobs/${jobId}`, { operation: "deletion-job-poll" });
      latest = res.data;
      if (typeof onStatus === "function") onStatus(latest, attempt + 1);
      if (["completed", "failed", "cancelled"].includes(latest.status)) break;
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
    return latest;
  }

  async function logoutAllSessions() {
    const res = await apiFetch("/api/v2/auth/logout", {
      method: "POST",
      body: { revoke_all_sessions: true },
      operation: "logout-all",
    });
    invalidateSession();
    return res.data;
  }

  async function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return false;
    if (!/^https:$/.test(location.protocol) && !["localhost", "127.0.0.1"].includes(location.hostname)) return false;
    try {
      await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      return true;
    } catch {
      return false;
    }
  }

  // Register the privacy-safe shell service worker automatically. It never caches API traffic;
  // report snapshots are written explicitly only after the user grants analysis consent.
  if (document.readyState === "complete") {
    registerServiceWorker();
  } else {
    global.addEventListener("load", () => registerServiceWorker(), { once: true });
  }

  global.LIFE_CODE_V2 = {
    PRODUCTION_API_BASE,
    STAGING_API_BASE,
    STORAGE_KEYS,
    I18N,
    getLocale,
    setLocale,
    initLocale,
    t,
    escapeHtml,
    getApiBase,
    getToken,
    invalidateSession,
    apiFetch,
    describeError,
    ensureSession,
    refreshSubjectCas,
    getOrCreateSubject,
    isCasConflict,
    runLevel1Flow,
    fetchTimeline099,
    saveProfileSnapshot,
    readProfileSnapshot,
    listPlans,
    createPlan,
    createCheckin,
    readCheckinMirror,
    writeCheckinMirror,
    cacheConsentedReport,
    readCachedConsentedReport,
    clearBrowserPrivateData,
    revokeConsentAndClear,
    clearPrivateLocalState,
    pollDeletionJob,
    logoutAllSessions,
    registerServiceWorker,
  };
})(window);
