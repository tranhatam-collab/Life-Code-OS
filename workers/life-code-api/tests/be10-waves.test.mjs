import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { createTestDatabase } from "../src/test-harness.mjs";

async function session(env, name = "BE10") {
  return (
    await worker.fetch(
      new Request("https://api.local/api/v1/session/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name }),
      }),
      env
    )
  ).json();
}

function auth(token) {
  return { Authorization: `Bearer ${token}`, "content-type": "application/json", "X-Ops-Token": "test-ops-token" };
}

test("BE-10 Wave A–D: handlers respond; commerce WAITING_PROVIDER", async () => {
  const { env } = createTestDatabase();
  const s = await session(env);
  const h = auth(s.session_token);

  assert.equal((await worker.fetch(new Request("https://api.local/api/v2/catalog"), env)).status, 200);
  assert.equal((await worker.fetch(new Request("https://api.local/api/v2/lifetime/domains"), env)).status, 200);
  assert.equal((await worker.fetch(new Request("https://api.local/api/v2/methods/NUM23"), env)).status, 200);
  const vectors = await (
    await worker.fetch(new Request("https://api.local/api/v2/methods/NUM23/test-vectors", { headers: h }), env)
  ).json();
  assert.ok(Array.isArray(vectors.vectors) && vectors.vectors.length >= 1);
  const deps = await (
    await worker.fetch(new Request("https://api.local/api/v2/methods/NUM23/dependencies", { headers: h }), env)
  ).json();
  assert.ok(Array.isArray(deps.dependencies));
  const ver = await (
    await worker.fetch(new Request("https://api.local/api/v2/methods/NUM23/versions", { headers: h }), env)
  ).json();
  assert.equal(ver.versions[0].id, "2026.1.0");
  const cmp = await worker.fetch(
    new Request("https://api.local/api/v2/numbers/compare", {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        left: { full_name: "A A", birth_date: "1990-01-01" },
        right: { full_name: "B B", birth_date: "1991-02-02" },
      }),
    }),
    env
  );
  assert.equal(cmp.status, 200);
  assert.equal((await worker.fetch(new Request("https://api.local/api/v2/numbers/psychomatrix", { method: "POST", headers: h, body: "{}" }), env)).status, 501);

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/overview`, { headers: h }), env)).status, 200);
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/observations`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ kind: "note", payload: { text: "x" } }),
        }),
        env
      )
    ).status,
    201
  );
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/observations`, { headers: h }), env)).status, 200);
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, { headers: h }), env)).status, 200);
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/timeline`, { headers: h }), env)).status, 200);
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/grants`, { headers: h }), env)).status, 200);

  const ops = await (await worker.fetch(new Request("https://api.local/api/v2/admin/operations", { headers: h }), env)).json();
  assert.equal(typeof ops.queues.analysis_outbox.queued, "number");
  assert.equal((await worker.fetch(new Request("https://api.local/api/v2/admin/quality", { headers: h }), env)).status, 200);
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/names/compare", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ left: "An Nguyen", right: "An Tran", birth_date: "1990-05-15" }),
        }),
        env
      )
    ).status,
    200
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/numbers/numerology-full", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01" }),
        }),
        env
      )
    ).status,
    200
  );
  const composed = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/lifetime/compose", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01" }),
      }),
      env
    )
  ).json();
  assert.ok(composed.num23?.life_path != null);
  assert.ok(composed.bat_cuc?.total_segments != null);

  assert.equal(
    (await worker.fetch(new Request("https://api.local/api/v2/orders", { method: "POST", headers: h, body: "{}" }), env)).status,
    503
  );
  assert.equal((await worker.fetch(new Request("https://api.local/api/v2/entitlements", { headers: h }), env)).status, 503);
  assert.equal(
    (await worker.fetch(new Request("https://api.local/api/v2/webhooks/payments/stripe", { method: "POST", body: "{}" }), env)).status,
    503
  );

  const ticket = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/support/tickets", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject: "help" }),
      }),
      env
    )
  ).json();
  assert.ok(ticket.id);
  const other = await session(env, "OtherTicket");
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/support/tickets/${ticket.id}`, { headers: auth(other.session_token) }), env))
      .status,
    403
  );
  const auto = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/automations", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ name: "nudge" }),
      }),
      env
    )
  ).json();
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/automations/${auto.id}`, { method: "DELETE", headers: auth(other.session_token) }), env))
      .status,
    403
  );
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/automations/${auto.id}`, { method: "DELETE", headers: h }), env)).status,
    200
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/legacy-transfers", { method: "POST", headers: h, body: JSON.stringify({ from: "v1" }) }),
        env
      )
    ).status,
    201
  );
  const offline = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/offline-batches`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ items: [{ op: "note", text: "offline" }] }),
      }),
      env
    )
  ).json();
  assert.equal(offline.status, "accepted");
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/offline-batches/${offline.id}`, { headers: h }), env)).status,
    200
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/offline-batches`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ items: "bad" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (await worker.fetch(new Request("https://api.local/api/v2/territories/vn/release-gates", { headers: h }), env)).status,
    200
  );
});

test("BE-06 scheduled consumer drains outbox", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Cron");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "Cron", birth_date: "1990-01-01" }),
    }),
    env
  );
  const queued = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, options: { cron: true } }),
      }),
      env
    )
  ).json();
  assert.equal(queued.status, "queued");

  let done;
  const ctx = {
    waitUntil(p) {
      done = p;
    },
  };
  await worker.scheduled({ scheduledTime: Date.now() }, env, ctx);
  await done;
  const status = await (
    await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${queued.id}`, { headers: h }), env)
  ).json();
  assert.equal(status.status, "completed");
});
