import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { createTestDatabase } from "../src/test-harness.mjs";
import { purgeStore } from "../src/jobs.mjs";

async function session(env, name = "T1-12 User") {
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

async function createSubjectWithProfile(env, h, { name = "T1-12 Subject", birthDate = "1990-01-01" } = {}) {
  const subRes = await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env);
  assert.equal(subRes.status, 201);
  const subject = await subRes.json();
  const profileRes = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: name, birth_date: birthDate }),
    }),
    env
  );
  assert.equal(profileRes.status, 201);
  return subject;
}

test("T1-12: IPIP psychometrics persist honestly without imputing missing answers", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "IPIP Owner");
  const other = await session(env, "IPIP Other");
  const h = auth(owner.session_token);
  const subject = await createSubjectWithProfile(env, h, { name: "IPIP Owner" });

  const empty = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/psychometrics`, { headers: h }), env);
  assert.equal(empty.status, 200);
  assert.deepEqual((await empty.json()).assessments, []);

  const responses = { E1: 5, E2: 1, E3: 4, E4: 2, A1: 3 };
  const create = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/psychometrics`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ responses }),
    }),
    env
  );
  assert.equal(create.status, 201);
  const created = await create.json();
  assert.ok(created.id);
  assert.equal(created.subject_id, subject.id);
  assert.equal(created.instrument_id, "PSYCHOMETRICS_IPIP");
  assert.equal(created.instrument_version, "ipip-mini-20-v1");
  assert.equal(created.completion_ratio, 0.25);
  assert.equal(created.results.provenance.missing_policy, "no_imputation_return_null");
  assert.equal(created.results.traits.Extraversion.mean_1_to_5, 4.5);
  assert.equal(created.results.traits.Agreeableness.mean_1_to_5, null);
  assert.deepEqual(created.results.traits.Agreeableness.missing_items, ["A2", "A3", "A4"]);

  const row = sqlite.prepare("SELECT completion_ratio, results_json FROM psychometric_assessments WHERE id = ?").get(created.id);
  assert.equal(row.completion_ratio, 0.25);
  const persisted = JSON.parse(row.results_json);
  assert.equal(persisted.traits.Agreeableness.mean_1_to_5, null);
  assert.equal(persisted.traits.Agreeableness.raw_sum, null);

  const list = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/psychometrics`, { headers: h }), env);
  assert.equal(list.status, 200);
  const listBody = await list.json();
  assert.equal(listBody.assessments.length, 1);
  assert.equal(listBody.assessments[0].id, created.id);
  assert.equal(listBody.assessments[0].completion_ratio, 0.25);
  assert.equal(listBody.assessments[0].results.traits.Extraversion.mean_1_to_5, 4.5);

  for (const badValue of [0, 6, 2.5, "3"]) {
    const bad = await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${subject.id}/psychometrics`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ responses: { E1: badValue } }),
      }),
      env
    );
    assert.equal(bad.status, 400);
  }
  const unknownItem = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/psychometrics`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ responses: { X1: 3 } }),
    }),
    env
  );
  assert.equal(unknownItem.status, 400);

  // Even a subject-read grant holder is not the owner and cannot read/write this
  // sensitive self-report inventory.
  const grantRes = await worker.fetch(
    new Request("https://api.local/api/v2/grants", {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        user_id: other.user_id,
        subject_id: subject.id,
        resource: "subject",
        action: "read",
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      }),
    }),
    env
  );
  assert.equal(grantRes.status, 201);
  const oh = auth(other.session_token);
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/psychometrics`, { headers: oh }), env)).status,
    403
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${subject.id}/psychometrics`, {
          method: "POST",
          headers: oh,
          body: JSON.stringify({ responses: { E1: 3 } }),
        }),
        env
      )
    ).status,
    403
  );
});

test("T1-12: life-event calibration persists, auto-loads into timeline 0-99, and deletes", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "Life Event Owner");
  const h = auth(owner.session_token);
  const subject = await createSubjectWithProfile(env, h, { name: "Life Event Owner", birthDate: "1990-01-01" });

  const create = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/life-events`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ event_year: 2010, event_age: 20, category: "career_peak", label: "First major role", intensity: 4 }),
    }),
    env
  );
  assert.equal(create.status, 201);
  const event = await create.json();
  assert.ok(event.id);
  assert.equal(event.event_year, 2010);
  assert.equal(event.event_age, 20);
  assert.equal(event.category, "career_peak");
  assert.equal(event.intensity, 4);

  const list = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/life-events`, { headers: h }), env);
  assert.equal(list.status, 200);
  const listBody = await list.json();
  assert.equal(listBody.life_events.length, 1);
  assert.equal(listBody.life_events[0].id, event.id);

  const invalid = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/life-events`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ event_year: 2011, label: "bad intensity", intensity: 9 }),
    }),
    env
  );
  assert.equal(invalid.status, 400);

  // With subject_id the timeline endpoint uses the subject head profile and the
  // persisted calibration ledger; no explicit full_name/birth_date/past_events needed.
  const timeline = await worker.fetch(
    new Request("https://api.local/api/v2/timeline/0-99", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ subject_id: subject.id }),
    }),
    env
  );
  assert.equal(timeline.status, 200);
  const timelineBody = await timeline.json();
  assert.equal(timelineBody.subject_id, subject.id);
  assert.equal(timelineBody.stored_life_events_loaded, 1);
  assert.equal(timelineBody.event_calibration.status, "calibrated");
  assert.equal(timelineBody.event_calibration.event_count, 1);
  assert.equal(timelineBody.event_calibration.comparisons[0].label, "First major role");
  assert.equal(timelineBody.event_calibration.comparisons[0].year, 2010);
  assert.equal(timelineBody.event_calibration.comparisons[0].age, 20);

  const deleteOne = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/life-events/${event.id}`, { method: "DELETE", headers: h }),
    env
  );
  assert.equal(deleteOne.status, 200);
  assert.equal((await deleteOne.json()).deleted_count, 1);

  const emptyTimeline = await worker.fetch(
    new Request("https://api.local/api/v2/timeline/0-99", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ subject_id: subject.id }),
    }),
    env
  );
  assert.equal(emptyTimeline.status, 200);
  const emptyBody = await emptyTimeline.json();
  assert.equal(emptyBody.stored_life_events_loaded, 0);
  assert.equal(emptyBody.event_calibration.status, "no_events_provided");

  const second = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${subject.id}/life-events`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ year: 2012, age: 22, category: "change", label: "Moved city" }),
      }),
      env
    )
  ).json();
  const collectionDelete = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/life-events`, {
      method: "DELETE",
      headers: h,
      body: JSON.stringify({ event_id: second.id }),
    }),
    env
  );
  assert.equal(collectionDelete.status, 200);
  assert.equal((await collectionDelete.json()).deleted_count, 1);
});

test("T1-12: purgeStore fully purges psychometric assessments and life events", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "Purge Owner");
  const h = auth(owner.session_token);
  const subject = await createSubjectWithProfile(env, h, { name: "Purge Owner" });

  const psych = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/psychometrics`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ responses: { E1: 3 } }),
    }),
    env
  );
  assert.equal(psych.status, 201);
  const lifeEvent = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/life-events`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ event_year: 2010, label: "purge me" }),
    }),
    env
  );
  assert.equal(lifeEvent.status, 201);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM psychometric_assessments WHERE subject_id = ?").get(subject.id).c, 1);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM life_events_calibration WHERE subject_id = ?").get(subject.id).c, 1);

  const purge = await purgeStore(env.LIFE_CODE_DB, { jobId: "test-purge-job", subjectId: subject.id, storeName: "d1_primary" });
  assert.equal(purge.ok, true);
  assert.equal(purge.residual, 0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM psychometric_assessments WHERE subject_id = ?").get(subject.id).c, 0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM life_events_calibration WHERE subject_id = ?").get(subject.id).c, 0);
});
