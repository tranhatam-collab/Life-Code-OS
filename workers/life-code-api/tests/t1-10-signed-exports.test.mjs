import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { createTestDatabase } from "../src/test-harness.mjs";
import { createReportExportToken, verifyReportExportToken, REPORT_EXPORT_TOKEN_TTL_SECONDS } from "../src/export-tokens.mjs";

async function session(env, name = "T1-10 User") {
  const res = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    }),
    env
  );
  assert.equal(res.status, 200);
  return res.json();
}

function auth(token) {
  return { Authorization: `Bearer ${token}`, "content-type": "application/json" };
}

async function createReportFixture(env, name = "Export Owner") {
  const owner = await session(env, name);
  const h = auth(owner.session_token);
  const subRes = await worker.fetch(
    new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }),
    env
  );
  assert.equal(subRes.status, 201);
  const subject = await subRes.json();

  const consentRes = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  assert.equal(consentRes.status, 201);

  const profileRes = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: name, birth_date: "1988-10-20" }),
    }),
    env
  );
  assert.equal(profileRes.status, 201);

  const runRes = await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs", {
      method: "POST",
      headers: { ...h, "X-Drain-Jobs": "1" },
      body: JSON.stringify({ subject_id: subject.id }),
    }),
    env
  );
  assert.ok([201, 202].includes(runRes.status));
  const run = await runRes.json();
  assert.equal(run.status, "completed");

  const reportRes = await worker.fetch(
    new Request("https://api.local/api/v2/reports", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ analysis_run_id: run.id }),
    }),
    env
  );
  assert.equal(reportRes.status, 201);
  const report = await reportRes.json();

  const exportRes = await worker.fetch(
    new Request(`https://api.local/api/v2/reports/${report.id}/exports`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ format: "markdown" }),
    }),
    env
  );
  assert.equal(exportRes.status, 201);
  const reportExport = await exportRes.json();
  return { owner, h, subject, run, report, reportExport };
}

test("T1-10: signed export links are minted, bounded to 15 minutes, and revalidate access", async () => {
  const { env } = createTestDatabase();
  const fx = await createReportFixture(env, "Signed Export Owner");
  const exp = fx.reportExport;

  assert.ok(exp.artifact_id);
  assert.ok(exp.id);
  assert.equal(exp.status, "ready");
  assert.equal(exp.ttl_seconds, REPORT_EXPORT_TOKEN_TTL_SECONDS);
  assert.ok(exp.ttl_seconds <= 15 * 60);
  assert.match(exp.token, /^lce1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  assert.ok(exp.signed_url.includes(`/api/v2/artifacts/${exp.artifact_id}/download?token=`));
  assert.ok(exp.export_download_url.includes(`/api/v2/reports/${fx.report.id}/exports/${exp.id}/download?token=`));

  const verified = await verifyReportExportToken(env, exp.token);
  assert.equal(verified.ok, true);
  assert.equal(verified.payload.rid, fx.report.id);
  assert.equal(verified.payload.sid, fx.subject.id);
  assert.ok(verified.payload.exp * 1000 > Date.now());
  assert.ok(verified.payload.exp * 1000 <= Date.now() + REPORT_EXPORT_TOKEN_TTL_SECONDS * 1000 + 1000);

  const strictWithoutToken = await worker.fetch(new Request(exp.export_download_url.split("?")[0], { headers: fx.h }), env);
  assert.equal(strictWithoutToken.status, 401);

  const strict = await worker.fetch(new Request(exp.export_download_url, { headers: fx.h }), env);
  assert.equal(strict.status, 200);
  assert.match(strict.headers.get("content-type") || "", /^text\/markdown/);
  assert.match(await strict.text(), /Level 1 Report|NUM23/);

  const artifactSigned = await worker.fetch(new Request(exp.signed_url, { headers: fx.h }), env);
  assert.equal(artifactSigned.status, 200);

  const parts = exp.token.split(".");
  // Tamper the FIRST signature character: all 6 bits of every base64url character
  // except the final one are significant, whereas the last character of a 43-char
  // signature carries only 4 meaningful bits — flipping it can decode to identical
  // bytes and make this assertion flaky.
  const sigFlip = parts[2][0] === "A" ? "B" : "A";
  const tampered = `${parts[0]}.${parts[1]}.${sigFlip}${parts[2].slice(1)}`;
  const tamperedUrl = `https://api.local/api/v2/artifacts/${exp.artifact_id}/download?token=${encodeURIComponent(tampered)}`;
  assert.equal((await worker.fetch(new Request(tamperedUrl, { headers: fx.h }), env)).status, 401);

  // A signed token never bypasses the live subject/report authorization check.
  const other = await session(env, "Signed Export Other");
  assert.equal((await worker.fetch(new Request(exp.export_download_url, { headers: auth(other.session_token) }), env)).status, 403);
});

test("T1-10: expired signed export links are rejected at download time", async () => {
  const { env, sqlite } = createTestDatabase();
  const fx = await createReportFixture(env, "Expired Export Owner");
  const exp = fx.reportExport;

  const expiredToken = await createReportExportToken(env, {
    reportId: fx.report.id,
    subjectId: fx.subject.id,
    exp: Math.floor(Date.now() / 1000) - 1,
  });
  assert.ok(expiredToken);
  const expiredUrl = `https://api.local/api/v2/reports/${fx.report.id}/exports/${exp.id}/download?token=${encodeURIComponent(expiredToken)}`;
  const expired = await worker.fetch(new Request(expiredUrl, { headers: fx.h }), env);
  assert.equal(expired.status, 410);

  // The D1 export row is also a revocation/expiry ledger: even a token whose
  // signature and embedded exp are still valid cannot outlive the server-side expiry.
  sqlite.prepare("UPDATE report_exports SET expires_at = ? WHERE id = ?").run(new Date(Date.now() - 1000).toISOString(), exp.id);
  const ledgerExpired = await worker.fetch(new Request(exp.export_download_url, { headers: fx.h }), env);
  assert.equal(ledgerExpired.status, 410);
});

test("T1-10: consent revocation and report withdrawal revoke otherwise-valid signed links", async () => {
  const { env, sqlite } = createTestDatabase();
  const consentFx = await createReportFixture(env, "Consent Revoke Owner");
  const consentExp = consentFx.reportExport;
  assert.equal((await worker.fetch(new Request(consentExp.export_download_url, { headers: consentFx.h }), env)).status, 200);

  const revokeConsent = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${consentFx.subject.id}/consents`, {
      method: "POST",
      headers: consentFx.h,
      body: JSON.stringify({ purpose: "analysis", granted: false }),
    }),
    env
  );
  assert.equal(revokeConsent.status, 201);
  const afterConsentRevoke = await worker.fetch(new Request(consentExp.export_download_url, { headers: consentFx.h }), env);
  assert.equal(afterConsentRevoke.status, 403);
  const problem = await afterConsentRevoke.json();
  assert.equal(problem.title, "Consent Required");

  const withdrawFx = await createReportFixture(env, "Withdraw Owner");
  const withdrawExp = withdrawFx.reportExport;
  const withdraw = await worker.fetch(
    new Request(`https://api.local/api/v2/reports/${withdrawFx.report.id}/withdraw`, {
      method: "POST",
      headers: withdrawFx.h,
      body: "{}",
    }),
    env
  );
  assert.equal(withdraw.status, 200);
  const exportRow = sqlite.prepare("SELECT status, revoked_at FROM report_exports WHERE id = ?").get(withdrawExp.id);
  assert.equal(exportRow.status, "revoked");
  assert.ok(exportRow.revoked_at);
  assert.equal((await worker.fetch(new Request(withdrawExp.export_download_url, { headers: withdrawFx.h }), env)).status, 410);
  assert.equal((await worker.fetch(new Request(withdrawExp.signed_url, { headers: withdrawFx.h }), env)).status, 410);
});
