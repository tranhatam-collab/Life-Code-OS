import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { createTestDatabase } from "../src/test-harness.mjs";

async function session(env, name) {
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

test("user goals array flows metadata -> async job -> orchestrator actions (no fallback)", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "Goals Owner");
  const h = auth(owner.session_token);

  const subRes = await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env);
  const subject = await subRes.json();

  // consent required for analysis
  const consent = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true, evidence_ref: "goals-test" }),
    }),
    env
  );
  assert.equal(consent.status, 201);

  // profile version with goals as ARRAY (regression: sanitizer previously rejected arrays)
  const pvRes = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        full_name: "Goals Owner",
        birth_date: "1990-05-15",
        metadata: { goals: ["Học piano mỗi ngày", "Chạy bộ 10km"] },
      }),
    }),
    env
  );
  assert.equal(pvRes.status, 201);
  const pv = await pvRes.json();

  // read-back projection must preserve the array
  const pvGet = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/profile-versions/${pv.id}`, { headers: h }),
    env
  );
  assert.equal(pvGet.status, 200);
  const pvBody = await pvGet.json();
  assert.deepEqual(pvBody.metadata?.goals, ["Học piano mỗi ngày", "Chạy bộ 10km"]);

  // analysis run with user_goals array in options
  const runRes = await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs?drain=1", {
      method: "POST",
      headers: { ...h, "Idempotency-Key": "goals-test-1", "X-Drain-Jobs": "1" },
      body: JSON.stringify({
        subject_id: subject.id,
        profile_version_id: pv.id,
        options: { y_policy: "calendar_year", user_goals: ["Học piano mỗi ngày"] },
      }),
    }),
    env
  );
  assert.ok([200, 201, 202].includes(runRes.status));
  const run = await runRes.json();
  assert.equal(run.status, "completed");

  const resultsRes = await worker.fetch(
    new Request(`https://api.local/api/v2/analysis-runs/${run.id}/results`, { headers: h }),
    env
  );
  assert.equal(resultsRes.status, 200);
  const results = await resultsRes.json();
  const txt = JSON.stringify(results);
  assert.ok(txt.includes("Học piano mỗi ngày"), "declared goal must appear in synthesized actions");
  assert.ok(
    !txt.includes("chưa ghi nhận mục tiêu cá nhân"),
    "fallback no-goals text must not appear when goals declared"
  );
});

test("check-ins readable via plans read projection after durable write", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "Checkin Owner");
  const h = auth(owner.session_token);

  const subRes = await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env);
  const subject = await subRes.json();

  const planRes = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/plans`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ title: "30 ngày thử nghiệm", milestones: [{ title: "m1" }] }),
    }),
    env
  );
  assert.equal(planRes.status, 201);
  const plan = await planRes.json();

  const ciRes = await worker.fetch(
    new Request(`https://api.local/api/v2/actions/${plan.id}/check-ins`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ status: "completed", notes: "Ngày 1 xong" }),
    }),
    env
  );
  assert.equal(ciRes.status, 201);

  const plansGet = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/plans`, { headers: h }),
    env
  );
  assert.equal(plansGet.status, 200);
  const body = await plansGet.json();
  const found = body.plans.find((p) => p.id === plan.id);
  assert.ok(found, "plan present in read projection");
  assert.equal(found.checkins.length, 1);
  assert.equal(found.checkins[0].status, "completed");
  assert.equal(found.checkins[0].notes, "Ngày 1 xong");
});
