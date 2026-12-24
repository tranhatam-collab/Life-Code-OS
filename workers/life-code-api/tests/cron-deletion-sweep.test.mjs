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

test("cron scheduled() advances pending deletion jobs without manual ops intervention", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "Deletion Owner");
  const h = auth(owner.session_token);

  const subRes = await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env);
  const subject = await subRes.json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "Deletion Owner", birth_date: "1990-01-01" }),
    }),
    env
  );

  const delRes = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/deletion-jobs`, { method: "POST", headers: h, body: "{}" }),
    env
  );
  assert.ok([200, 201, 202].includes(delRes.status));
  const delBody = await delRes.json();
  const jobId = delBody.id || delBody.job_id;
  assert.ok(jobId);

  const beforeJob = sqlite.prepare("SELECT status FROM deletion_jobs WHERE id = ?").get(jobId);
  assert.notEqual(beforeJob.status, "completed", "job must start non-completed for the regression to be meaningful");

  // fire the cron — no ops endpoint involved
  const pending = [];
  const ctx = { waitUntil(p) { pending.push(p); } };
  await worker.scheduled({ scheduledTime: Date.now() }, env, ctx);
  await Promise.all(pending);

  const afterJob = sqlite.prepare("SELECT status FROM deletion_jobs WHERE id = ?").get(jobId);
  assert.equal(afterJob.status, "completed", "cron sweep must drive the job to completion");
  const residual = sqlite.prepare("SELECT COUNT(*) AS c FROM profile_versions WHERE subject_id = ?").get(subject.id);
  assert.equal(residual.c, 0, "zero residual rows after cron-driven purge");
});
