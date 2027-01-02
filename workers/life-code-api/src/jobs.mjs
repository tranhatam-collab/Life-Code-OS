// Analysis outbox consumer with lease + deletion purge adapters (BE-06, BE-08)
import { orchestrateLevel1 } from "./orchestrator/level1-orchestrator.mjs";
import { latestAnalysisConsent } from "./policy.mjs";

function generateId() {
  return crypto.randomUUID();
}

const DEFAULT_LEASE_MS = 30_000;

export const DELETION_INVENTORY = [
  "d1_primary",
  "outbox",
  "artifacts",
  "grants_locks",
];

async function consentAllowsAnalysis(db, subjectId) {
  return Boolean(await latestAnalysisConsent(db, subjectId));
}

/**
 * Claim up to `limit` queued outbox rows with exclusive lease.
 */
export async function claimOutboxJobs(db, { workerId, limit = 10, leaseMs = DEFAULT_LEASE_MS } = {}) {
  if (typeof workerId !== "string" || !/^[a-zA-Z0-9._:-]{1,64}$/.test(workerId)) {
    throw new Error("workerId must be 1–64 chars of [A-Za-z0-9._:-]");
  }
  const safeLimit = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 50) : 10;
  const safeLeaseMs =
    Number.isInteger(leaseMs) && leaseMs >= 1_000 && leaseMs <= 600_000 ? leaseMs : DEFAULT_LEASE_MS;
  const now = new Date();
  const leaseExpires = new Date(now.getTime() + safeLeaseMs).toISOString();
  const nowIso = now.toISOString();

  const candidates = await db
    .prepare(
      `SELECT o.id AS outbox_id
       FROM analysis_jobs_outbox o
       JOIN analysis_runs r ON r.id = o.run_id
       WHERE o.status = 'queued'
         AND r.status IN ('queued', 'running')
         AND (o.lease_expires_at IS NULL OR o.lease_expires_at < ?)
       ORDER BY o.created_at ASC
       LIMIT ?`
    )
    .bind(nowIso, safeLimit)
    .all();

  const claimed = [];
  for (const c of candidates.results || []) {
    const upd = await db
      .prepare(
        `UPDATE analysis_jobs_outbox
         SET lease_owner = ?, lease_expires_at = ?, attempt_count = COALESCE(attempt_count, 0) + 1
         WHERE id = ?
           AND status = 'queued'
           AND (lease_expires_at IS NULL OR lease_expires_at < ?)`
      )
      .bind(workerId, leaseExpires, c.outbox_id, nowIso)
      .run();
    if (upd?.meta?.changes) {
      claimed.push(c.outbox_id);
    }
  }
  return claimed;
}

async function assertLiveLease(db, outboxId, workerId, nowIso) {
  const lease = await db
    .prepare(
      `SELECT lease_owner, lease_expires_at, status FROM analysis_jobs_outbox WHERE id = ?`
    )
    .bind(outboxId)
    .first();
  if (!lease) return { ok: false, reason: "outbox_missing" };
  if (lease.lease_owner !== workerId) return { ok: false, reason: "lease_not_owned" };
  if (!lease.lease_expires_at || lease.lease_expires_at < nowIso) return { ok: false, reason: "lease_expired" };
  return { ok: true, lease };
}

export async function processClaimedOutbox(db, outboxId, { workerId } = {}) {
  const now = new Date().toISOString();
  const row = await db
    .prepare(
      `SELECT o.id AS outbox_id, o.run_id, o.payload_json, o.idempotency_key, o.lease_owner, o.lease_expires_at, o.status AS outbox_status,
              r.subject_id, r.profile_version_id, r.hypothesis_id, r.status AS run_status
       FROM analysis_jobs_outbox o
       JOIN analysis_runs r ON r.id = o.run_id
       WHERE o.id = ?`
    )
    .bind(outboxId)
    .first();

  if (!row) return null;
  if (workerId && row.lease_owner && row.lease_owner !== workerId) {
    return { skipped: true, reason: "lease_owned_by_other" };
  }
  if (row.lease_expires_at && row.lease_expires_at < now) {
    await failRun(db, row, now, "lease_expired_before_process");
    return { failed: true, reason: "lease_expired" };
  }

  if (row.run_status === "cancelled") {
    await db
      .prepare(
        "UPDATE analysis_jobs_outbox SET status = 'cancelled', processed_at = ?, lease_owner = NULL, lease_expires_at = NULL WHERE id = ?"
      )
      .bind(now, row.outbox_id)
      .run();
    return { cancelled: true, run_id: row.run_id };
  }

  const runFresh = await db.prepare("SELECT status FROM analysis_runs WHERE id = ?").bind(row.run_id).first();
  if (runFresh?.status === "cancelled") {
    await db
      .prepare(
        "UPDATE analysis_jobs_outbox SET status = 'cancelled', processed_at = ?, lease_owner = NULL, lease_expires_at = NULL WHERE id = ?"
      )
      .bind(now, row.outbox_id)
      .run();
    return { cancelled: true, run_id: row.run_id };
  }

  const subject = await db.prepare("SELECT * FROM subjects WHERE id = ?").bind(row.subject_id).first();
  if (!subject || subject.status === "deleted") {
    await failRun(db, row, now, "subject_unavailable");
    return { failed: true, reason: "subject_unavailable" };
  }

  const consent = await latestAnalysisConsent(db, row.subject_id);
  if (!consent) {
    await failRun(db, row, now, "consent_revoked_or_missing");
    return { failed: true, reason: "consent_revoked_or_missing" };
  }

  const profileData = row.profile_version_id
    ? await db.prepare("SELECT * FROM profile_versions WHERE id = ?").bind(row.profile_version_id).first()
    : null;
  if (!profileData) {
    await failRun(db, row, now, "profile_missing");
    return { failed: true, reason: "profile_missing" };
  }

  await db.prepare("UPDATE analysis_runs SET status = 'running' WHERE id = ? AND status = 'queued'").bind(row.run_id).run();

  const payload = row.payload_json ? JSON.parse(row.payload_json) : {};
  let profileMetadata = null;
  if (profileData.metadata_json) {
    try {
      const parsedMeta = JSON.parse(profileData.metadata_json);
      if (parsedMeta && typeof parsedMeta === "object" && !Array.isArray(parsedMeta)) {
        profileMetadata = parsedMeta;
      }
    } catch {
      profileMetadata = null;
    }
  }
  const runResult = await orchestrateLevel1({
    profile: {
      id: profileData.id,
      full_name: profileData.full_name,
      birth_date: profileData.birth_date,
      birth_time: profileData.birth_time,
      gender: profileData.gender,
      metadata: profileMetadata,
    },
    options: payload.options || {},
  });

  // Final gate: lease still live + purpose consent + not cancelled — then atomic durable write
  const writeNow = new Date().toISOString();
  const leaseOk = await assertLiveLease(db, row.outbox_id, workerId, writeNow);
  if (!leaseOk.ok) {
    await failRun(db, row, writeNow, `lease_invalid_before_write:${leaseOk.reason}`);
    return { failed: true, reason: leaseOk.reason };
  }

  const preWrite = await db.prepare("SELECT status FROM analysis_runs WHERE id = ?").bind(row.run_id).first();
  const subject2 = await db.prepare("SELECT status FROM subjects WHERE id = ?").bind(row.subject_id).first();
  const consent2 = await latestAnalysisConsent(db, row.subject_id);
  if (preWrite?.status === "cancelled" || subject2?.status === "deleted" || !consent2) {
    await failRun(db, row, writeNow, "revoked_before_write");
    return { failed: true, reason: "revoked_before_write" };
  }

  const responsePayload = {
    id: row.run_id,
    subject_id: row.subject_id,
    actor_user_id: payload.actor_user_id || null,
    tenant_id: payload.tenant_id || null,
    request_digest: payload.request_digest || null,
    status: "completed",
    provenance_hash: runResult.provenance_hash,
    claims_count: runResult.claim_graph?.length || 0,
    created_at: payload.created_at || writeNow,
    completed_at: runResult.executed_at || writeNow,
    consent_id: consent2.id,
    consent_purpose: consent2.purpose,
  };

  const completedAt = runResult.executed_at || writeNow;
  const methodIdsJson = JSON.stringify(runResult.executed_methods || ["NUM23", "BAT_CUC"]);
  const batchStatements = [
    // 1. Atomically claim-complete outbox ONLY while:
    //    (a) lease is still owned & live by this worker,
    //    (b) analysis_run is still 'running',
    //    (c) subject is NOT deleted, AND
    //    (d) active purpose consent is still granted and unrevoked (closes DEC15-03 race condition!)
    db
      .prepare(
        `UPDATE analysis_jobs_outbox
         SET status = 'processed', payload_json = ?, processed_at = ?, lease_owner = NULL, lease_expires_at = NULL
         WHERE id = ? AND lease_owner = ? AND lease_expires_at >= ? AND status = 'queued'
           AND EXISTS (SELECT 1 FROM analysis_runs WHERE id = ? AND status = 'running')
           AND EXISTS (SELECT 1 FROM subjects WHERE id = ? AND status != 'deleted')
           AND EXISTS (
             SELECT 1 FROM subject_consents
             WHERE subject_id = ? AND id = ? AND granted = 1 AND revoked_at IS NULL
           )`
      )
      .bind(
        JSON.stringify(responsePayload),
        completedAt,
        row.outbox_id,
        workerId,
        writeNow,
        row.run_id,
        row.subject_id,
        row.subject_id,
        consent2.id
      ),
    // 2. Complete analysis_run only if step 1 succeeded in this exact batch
    db
      .prepare(
        `UPDATE analysis_runs
         SET status = 'completed', results_json = ?, completed_at = ?, method_ids_json = ?
         WHERE id = ? AND status = 'running'
           AND EXISTS (SELECT 1 FROM analysis_jobs_outbox WHERE id = ? AND status = 'processed' AND processed_at = ?)`
      )
      .bind(JSON.stringify(runResult), completedAt, methodIdsJson, row.run_id, row.outbox_id, completedAt),
  ];

  // 3. Insert claim graph entries only if run transitioned to completed in step 2
  if (Array.isArray(runResult.claim_graph)) {
    for (const cl of runResult.claim_graph) {
      batchStatements.push(
        db
          .prepare(
            `INSERT INTO claim_graph_entries (id, run_id, claim_type, source_method, component_key, statement, confidence, created_at, evidence_ref)
             SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
             WHERE EXISTS (SELECT 1 FROM analysis_runs WHERE id = ? AND status = 'completed' AND completed_at = ?)`
          )
          .bind(
            generateId(),
            row.run_id,
            cl.claim_id,
            cl.source_method,
            cl.component_key,
            cl.statement,
            Number.isFinite(cl.confidence) ? cl.confidence : 0,
            writeNow,
            cl.evidence_ref || null,
            row.run_id,
            completedAt
          )
      );
    }
  }

  const batchResults = await db.batch(batchStatements);
  const outboxUpdated = batchResults[0]?.meta?.changes || 0;
  const runUpdated = batchResults[1]?.meta?.changes || 0;

  if (!outboxUpdated) {
    await failRun(db, row, writeNow, "lease_lost_at_commit");
    return { failed: true, reason: "lease_lost_at_commit" };
  }
  if (!runUpdated) {
    await db
      .prepare(
        "UPDATE analysis_jobs_outbox SET status = 'failed', processed_at = ?, lease_owner = NULL, lease_expires_at = NULL WHERE id = ?"
      )
      .bind(writeNow, row.outbox_id)
      .run();
    return { failed: true, reason: "run_status_race" };
  }

  return responsePayload;
}

async function failRun(db, row, now, reason) {
  await db
    .prepare(`UPDATE analysis_runs SET status = 'failed', error_json = ?, completed_at = ? WHERE id = ?`)
    .bind(JSON.stringify({ error: reason }), now, row.run_id)
    .run();
  await db
    .prepare(
      "UPDATE analysis_jobs_outbox SET status = 'failed', processed_at = ?, lease_owner = NULL, lease_expires_at = NULL WHERE id = ?"
    )
    .bind(now, row.outbox_id)
    .run();
}

export async function drainAnalysisOutbox(db, { limit = 10, workerId = null } = {}) {
  const wid =
    typeof workerId === "string" && /^[a-zA-Z0-9._:-]{1,64}$/.test(workerId)
      ? workerId
      : `worker-${generateId().slice(0, 8)}`;
  const safeLimit = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 50) : 10;
  const claimed = await claimOutboxJobs(db, { workerId: wid, limit: safeLimit });
  const processed = [];
  for (const id of claimed) {
    const result = await processClaimedOutbox(db, id, { workerId: wid });
    if (result && result.id) processed.push(result);
  }
  return processed;
}

async function countForSubject(db, sql, subjectId) {
  const row = await db.prepare(sql).bind(subjectId).first();
  return Number(row?.c || 0);
}

export async function verifySubjectInventoryEmpty(db, subjectId) {
  const checks = {
    profile_versions: await countForSubject(db, "SELECT COUNT(*) AS c FROM profile_versions WHERE subject_id = ?", subjectId),
    hypotheses: await countForSubject(db, "SELECT COUNT(*) AS c FROM subject_hypotheses WHERE subject_id = ?", subjectId),
    consents: await countForSubject(db, "SELECT COUNT(*) AS c FROM subject_consents WHERE subject_id = ?", subjectId),
    plans: await countForSubject(db, "SELECT COUNT(*) AS c FROM subject_action_plans WHERE subject_id = ?", subjectId),
    checkins: await countForSubject(db, "SELECT COUNT(*) AS c FROM action_checkins WHERE subject_id = ?", subjectId),
    observations: await countForSubject(db, "SELECT COUNT(*) AS c FROM subject_observations WHERE subject_id = ?", subjectId),
    questionnaire_responses: await countForSubject(db, "SELECT COUNT(*) AS c FROM subject_questionnaire_responses WHERE subject_id = ?", subjectId),
    analysis_runs: await countForSubject(db, "SELECT COUNT(*) AS c FROM analysis_runs WHERE subject_id = ?", subjectId),
    analysis_jobs_outbox: await countForSubject(
      db,
      "SELECT COUNT(*) AS c FROM analysis_jobs_outbox WHERE run_id IN (SELECT id FROM analysis_runs WHERE subject_id = ?)",
      subjectId
    ),
    claim_graph_entries: await countForSubject(
      db,
      "SELECT COUNT(*) AS c FROM claim_graph_entries WHERE run_id IN (SELECT id FROM analysis_runs WHERE subject_id = ?)",
      subjectId
    ),
    analysis_job_locks: await countForSubject(
      db,
      "SELECT COUNT(*) AS c FROM analysis_job_locks WHERE run_id IN (SELECT id FROM analysis_runs WHERE subject_id = ?)",
      subjectId
    ),
    reports: await countForSubject(db, "SELECT COUNT(*) AS c FROM l1_reports WHERE subject_id = ?", subjectId),
    report_exports: await countForSubject(
      db,
      "SELECT COUNT(*) AS c FROM report_exports WHERE report_id IN (SELECT id FROM l1_reports WHERE subject_id = ?)",
      subjectId
    ),
    report_reviews: await countForSubject(
      db,
      "SELECT COUNT(*) AS c FROM report_reviews WHERE report_id IN (SELECT id FROM l1_reports WHERE subject_id = ?)",
      subjectId
    ),
    artifacts: await countForSubject(db, "SELECT COUNT(*) AS c FROM artifacts WHERE subject_id = ?", subjectId),
    grants: await countForSubject(db, "SELECT COUNT(*) AS c FROM user_grants WHERE subject_id = ?", subjectId),
    offline_batches: await countForSubject(db, "SELECT COUNT(*) AS c FROM offline_batches WHERE subject_id = ?", subjectId),
    bundles: await countForSubject(db, "SELECT COUNT(*) AS c FROM analysis_bundles WHERE subject_id = ?", subjectId),
    life_events: await countForSubject(db, "SELECT COUNT(*) AS c FROM life_events_calibration WHERE subject_id = ?", subjectId),
    psychometrics: await countForSubject(db, "SELECT COUNT(*) AS c FROM psychometric_assessments WHERE subject_id = ?", subjectId),
    universe_events: await countForSubject(db, "SELECT COUNT(*) AS c FROM universe_federation_events WHERE subject_id = ?", subjectId),
  };
  const residual = Object.values(checks).reduce((a, b) => a + b, 0);
  return { residual, checks };
}

export async function purgeStore(db, { jobId, subjectId, storeName }) {
  const now = new Date().toISOString();
  let residual = -1;
  let actions = [];

  if (storeName === "d1_primary") {
    await db.prepare("DELETE FROM profile_versions WHERE subject_id = ?").bind(subjectId).run();
    await db.prepare("DELETE FROM subject_hypotheses WHERE subject_id = ?").bind(subjectId).run();
    await db.prepare("DELETE FROM subject_consents WHERE subject_id = ?").bind(subjectId).run();
    await db.prepare("DELETE FROM subject_action_plans WHERE subject_id = ?").bind(subjectId).run();
    await db.prepare("DELETE FROM action_checkins WHERE subject_id = ?").bind(subjectId).run();
    await db.prepare("DELETE FROM subject_observations WHERE subject_id = ?").bind(subjectId).run();
    await db.prepare("DELETE FROM subject_questionnaire_responses WHERE subject_id = ?").bind(subjectId).run();
    await db.prepare("DELETE FROM offline_batches WHERE subject_id = ?").bind(subjectId).run();
    await db.prepare("DELETE FROM life_events_calibration WHERE subject_id = ?").bind(subjectId).run();
    await db.prepare("DELETE FROM psychometric_assessments WHERE subject_id = ?").bind(subjectId).run();
    residual =
      (await countForSubject(db, "SELECT COUNT(*) AS c FROM profile_versions WHERE subject_id = ?", subjectId)) +
      (await countForSubject(db, "SELECT COUNT(*) AS c FROM subject_hypotheses WHERE subject_id = ?", subjectId)) +
      (await countForSubject(db, "SELECT COUNT(*) AS c FROM subject_consents WHERE subject_id = ?", subjectId)) +
      (await countForSubject(db, "SELECT COUNT(*) AS c FROM subject_action_plans WHERE subject_id = ?", subjectId)) +
      (await countForSubject(db, "SELECT COUNT(*) AS c FROM action_checkins WHERE subject_id = ?", subjectId)) +
      (await countForSubject(db, "SELECT COUNT(*) AS c FROM subject_observations WHERE subject_id = ?", subjectId)) +
      (await countForSubject(db, "SELECT COUNT(*) AS c FROM subject_questionnaire_responses WHERE subject_id = ?", subjectId)) +
      (await countForSubject(db, "SELECT COUNT(*) AS c FROM offline_batches WHERE subject_id = ?", subjectId)) +
      (await countForSubject(db, "SELECT COUNT(*) AS c FROM life_events_calibration WHERE subject_id = ?", subjectId)) +
      (await countForSubject(db, "SELECT COUNT(*) AS c FROM psychometric_assessments WHERE subject_id = ?", subjectId));
    actions = ["deleted_primary_subject_tables"];
  } else if (storeName === "outbox") {
    // Set-based purge — avoid materializing unbounded run id lists into memory.
    await db
      .prepare("DELETE FROM analysis_jobs_outbox WHERE run_id IN (SELECT id FROM analysis_runs WHERE subject_id = ?)")
      .bind(subjectId)
      .run();
    await db
      .prepare("DELETE FROM claim_graph_entries WHERE run_id IN (SELECT id FROM analysis_runs WHERE subject_id = ?)")
      .bind(subjectId)
      .run();
    await db
      .prepare("DELETE FROM analysis_job_locks WHERE run_id IN (SELECT id FROM analysis_runs WHERE subject_id = ?)")
      .bind(subjectId)
      .run();
    await db.prepare("DELETE FROM analysis_runs WHERE subject_id = ?").bind(subjectId).run();
    await db.prepare("DELETE FROM analysis_bundles WHERE subject_id = ?").bind(subjectId).run();
    await db.prepare("DELETE FROM universe_federation_events WHERE subject_id = ?").bind(subjectId).run();
    residual =
      (await countForSubject(db, "SELECT COUNT(*) AS c FROM analysis_runs WHERE subject_id = ?", subjectId)) +
      (await countForSubject(db, "SELECT COUNT(*) AS c FROM analysis_bundles WHERE subject_id = ?", subjectId)) +
      (await countForSubject(db, "SELECT COUNT(*) AS c FROM universe_federation_events WHERE subject_id = ?", subjectId));
    actions = ["deleted_outbox_runs_claims_locks_bundles_universe_events"];
  } else if (storeName === "artifacts" || storeName === "reports") {
    await db
      .prepare("DELETE FROM report_exports WHERE report_id IN (SELECT id FROM l1_reports WHERE subject_id = ?)")
      .bind(subjectId)
      .run();
    await db
      .prepare("DELETE FROM report_reviews WHERE report_id IN (SELECT id FROM l1_reports WHERE subject_id = ?)")
      .bind(subjectId)
      .run();
    await db
      .prepare("DELETE FROM artifacts WHERE report_id IN (SELECT id FROM l1_reports WHERE subject_id = ?)")
      .bind(subjectId)
      .run();
    await db.prepare("DELETE FROM artifacts WHERE subject_id = ?").bind(subjectId).run();
    await db.prepare("DELETE FROM l1_reports WHERE subject_id = ?").bind(subjectId).run();
    residual =
      (await countForSubject(db, "SELECT COUNT(*) AS c FROM l1_reports WHERE subject_id = ?", subjectId)) +
      (await countForSubject(db, "SELECT COUNT(*) AS c FROM artifacts WHERE subject_id = ?", subjectId));
    actions = ["deleted_reports_artifacts_exports_reviews"];
  } else if (storeName === "grants_locks") {
    await db.prepare("DELETE FROM user_grants WHERE subject_id = ?").bind(subjectId).run();
    residual = await countForSubject(db, "SELECT COUNT(*) AS c FROM user_grants WHERE subject_id = ?", subjectId);
    actions = ["deleted_grants"];
  } else {
    return { ok: false, storeName, error: "unknown_store" };
  }

  if (residual !== 0) {
    return { ok: false, storeName, residual, actions, verified_at: now };
  }
  return { ok: true, storeName, residual: 0, actions, verified_at: now };
}

export async function advanceDeletionJob(db, jobId) {
  const job = await db.prepare("SELECT * FROM deletion_jobs WHERE id = ?").bind(jobId).first();
  if (!job) return null;
  if (job.status === "completed" || job.status === "cancelled") return job;

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const staleCutoff = new Date(nowMs - 5 * 60 * 1000).toISOString();
  await db.prepare(`UPDATE deletion_jobs SET status = 'running' WHERE id = ? AND status = 'pending'`).bind(jobId).run();

  const stores = await db
    .prepare("SELECT * FROM deletion_job_stores WHERE job_id = ? ORDER BY store_name LIMIT 100")
    .bind(jobId)
    .all();
  const list = stores.results || [];
  const storeResults = [];

  for (const store of list) {
    if (store.status === "completed") {
      storeResults.push({ store_name: store.store_name, status: "already_completed" });
      continue;
    }

    // QA-BE-09: Atomic per-store claim prevents overlapping cron/ops runs from writing duplicate purge receipts
    const claim = await db
      .prepare(
        `UPDATE deletion_job_stores
         SET status = 'running', updated_at = ?
         WHERE id = ? AND (status IN ('pending', 'failed') OR (status = 'running' AND updated_at < ?))`
      )
      .bind(now, store.id, staleCutoff)
      .run();
    if (!claim?.meta?.changes) {
      storeResults.push({ store_name: store.store_name, status: "claimed_by_other_worker" });
      continue;
    }

    const purge = await purgeStore(db, { jobId, subjectId: job.subject_id, storeName: store.store_name });
    storeResults.push(purge);

    if (!purge.ok) {
      await db.prepare(`UPDATE deletion_job_stores SET status = 'failed', updated_at = ? WHERE id = ?`).bind(now, store.id).run();
      await db
        .prepare(`UPDATE deletion_jobs SET status = 'failed', error_json = ? WHERE id = ?`)
        .bind(JSON.stringify({ store: store.store_name, residual: purge.residual }), jobId)
        .run();
      return { ...(await db.prepare("SELECT * FROM deletion_jobs WHERE id = ?").bind(jobId).first()), store_results: storeResults };
    }

    await db.batch([
      db
        .prepare(`UPDATE deletion_job_stores SET status = 'completed', updated_at = ?, completed_at = ? WHERE id = ? AND status = 'running'`)
        .bind(now, now, store.id),
      db
        .prepare(
          `INSERT INTO deletion_purge_receipts (id, job_id, store_name, purged_at, irreversible)
           SELECT ?, ?, ?, ?, 1
           WHERE NOT EXISTS (SELECT 1 FROM deletion_purge_receipts WHERE job_id = ? AND store_name = ?)`
        )
        .bind(generateId(), jobId, store.store_name, now, jobId, store.store_name),
    ]);
  }

  const remaining = await db
    .prepare(`SELECT COUNT(*) AS c FROM deletion_job_stores WHERE job_id = ? AND status != 'completed'`)
    .bind(jobId)
    .first();

  if ((remaining?.c || 0) === 0) {
    const inventory = await verifySubjectInventoryEmpty(db, job.subject_id);
    if (inventory.residual > 0) {
      await db
        .prepare(`UPDATE deletion_jobs SET status = 'failed', error_json = ? WHERE id = ?`)
        .bind(JSON.stringify({ error: "post_purge_residual", inventory }), jobId)
        .run();
    } else {
      await db.prepare(`UPDATE deletion_jobs SET status = 'completed', completed_at = ? WHERE id = ?`).bind(now, jobId).run();
    }
  }

  const finalJob = await db.prepare("SELECT * FROM deletion_jobs WHERE id = ?").bind(jobId).first();
  return { ...finalJob, store_results: storeResults };
}

export async function restoreSubjectIfAllowed(db, subjectId) {
  const job = await db
    .prepare(`SELECT * FROM deletion_jobs WHERE subject_id = ? ORDER BY created_at DESC LIMIT 1`)
    .bind(subjectId)
    .first();
  if (!job) {
    return { ok: false, reason: "no_deletion_job" };
  }

  const receipts = await db
    .prepare(
      `SELECT COUNT(*) AS c FROM deletion_purge_receipts
       WHERE job_id IN (SELECT id FROM deletion_jobs WHERE subject_id = ?)`
    )
    .bind(subjectId)
    .first();
  if ((receipts?.c || 0) > 0) {
    return { ok: false, reason: "irreversible_purge_receipts_present", receipts: receipts.c };
  }

  if (job.status === "completed") {
    return { ok: false, reason: "job_already_completed" };
  }

  const now = new Date().toISOString();
  await db.batch([
    db.prepare(`UPDATE subjects SET status = 'active', updated_at = ? WHERE id = ?`).bind(now, subjectId),
    db.prepare(`UPDATE deletion_jobs SET status = 'cancelled', completed_at = ? WHERE subject_id = ? AND status IN ('pending', 'running')`).bind(now, subjectId),
    db
      .prepare(
        `UPDATE deletion_job_stores SET status = 'cancelled', updated_at = ?
         WHERE job_id IN (SELECT id FROM deletion_jobs WHERE subject_id = ?) AND status != 'completed'`
      )
      .bind(now, subjectId),
  ]);
  return { ok: true, subject_id: subjectId, restored_at: now };
}

/** Restore subject from an offline backup snapshot JSON (pre-tombstone). Never rehydrates purged stores after receipts. */
export async function restoreFromBackupSnapshot(db, { subjectId, backup, jobId }) {
  // QA-BE-01: Unconditionally enforce irreversible purge receipts across ALL deletion jobs for this subject
  const anyReceipts = await db
    .prepare(
      `SELECT COUNT(*) AS c FROM deletion_purge_receipts
       WHERE job_id IN (SELECT id FROM deletion_jobs WHERE subject_id = ?)`
    )
    .bind(subjectId)
    .first();
  if ((anyReceipts?.c || 0) > 0) {
    return { ok: false, reason: "irreversible_purge_receipts_present" };
  }
  if (jobId) {
    const specificReceipts = await db
      .prepare(`SELECT COUNT(*) AS c FROM deletion_purge_receipts WHERE job_id = ?`)
      .bind(jobId)
      .first();
    if ((specificReceipts?.c || 0) > 0) {
      return { ok: false, reason: "irreversible_purge_receipts_present" };
    }
  }
  const completedJobs = await db
    .prepare(`SELECT COUNT(*) AS c FROM deletion_jobs WHERE subject_id = ? AND status = 'completed'`)
    .bind(subjectId)
    .first();
  if ((completedJobs?.c || 0) > 0) {
    return { ok: false, reason: "job_already_completed" };
  }

  const subject = await db.prepare(`SELECT id, status FROM subjects WHERE id = ? LIMIT 1`).bind(subjectId).first();
  if (!subject || subject.status !== "deleted") {
    return { ok: false, reason: "subject_not_deleted" };
  }
  if (!backup?.subject || backup.subject.id !== subjectId) {
    return { ok: false, reason: "backup_subject_mismatch" };
  }
  const targetHead = backup.subject.head_version_id || null;
  if (targetHead) {
    const ver = await db
      .prepare(`SELECT id FROM profile_versions WHERE id = ? AND subject_id = ? LIMIT 1`)
      .bind(targetHead, subjectId)
      .first();
    if (!ver) {
      return { ok: false, reason: "backup_head_version_not_found" };
    }
  }

  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(`UPDATE subjects SET status = 'active', head_version_id = ?, updated_at = ? WHERE id = ? AND status = 'deleted'`)
      .bind(targetHead, now, subjectId),
    db
      .prepare(`UPDATE deletion_jobs SET status = 'cancelled', completed_at = ? WHERE subject_id = ? AND status IN ('pending', 'running')`)
      .bind(now, subjectId),
    db
      .prepare(
        `UPDATE deletion_job_stores SET status = 'cancelled', updated_at = ?
         WHERE job_id IN (SELECT id FROM deletion_jobs WHERE subject_id = ?) AND status != 'completed'`
      )
      .bind(now, subjectId),
  ]);
  return { ok: true, subject_id: subjectId, restored_at: now, from_backup: true };
}
