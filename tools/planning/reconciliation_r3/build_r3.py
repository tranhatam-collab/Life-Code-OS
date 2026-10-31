#!/usr/bin/env python3
"""Build the additive, no-loss 2026-10-30-r3 reconciled planning overlay."""
from __future__ import annotations
import copy
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
R1 = ROOT / "docs/upgrade/2026-10-29"
R2 = ROOT / "docs/upgrade/2026-10-29-r2"
R3 = ROOT / "docs/upgrade/2026-10-30-r3"


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def obj(props: dict, required=None):
    return {
        "type": "object",
        "additionalProperties": False,
        "properties": props,
        "required": list(props.keys()) if required is None else required,
    }


def nullable(schema: dict) -> dict:
    return {"anyOf": [schema, {"type": "null"}]}


def arr(item_schema: dict, min_items: int = 0, max_items: int = 100) -> dict:
    return {"type": "array", "items": item_schema, "minItems": min_items, "maxItems": max_items}


def ref(name: str) -> dict:
    return {"$ref": f"#/components/schemas/{name}"}


def build_openapi_and_queue() -> None:
    l1_r2 = read_json(R2 / "backend/OPENAPI_L1_DESIGN.json")
    queue_r2 = read_json(R2 / "backend/API_WORK_QUEUE.json")
    domain_r2 = read_json(R2 / "backend/API_DOMAIN_CONTRACT_MATRIX.json")
    domain_by_id = {c["operation_id"]: c for c in domain_r2["contracts"]}

    api = copy.deepcopy(l1_r2)
    api["info"] = {
        "title": "Life Code OS — Complete Level 1 Vertical Slice OpenAPI (2026-10-30.r3)",
        "version": "2026-10-30.r3-proposed",
        "description": (
            "Self-contained 25-operation typed OpenAPI 3.1 contract for the first safe adult Level 1 "
            "vertical slice (13 operations preserved from 2026-10-29-r2 + 12 canonical prerequisite "
            "and lifecycle operations closing NEW-AUD-02). Design specification only; runtime not yet migrated."
        ),
    }
    api["x-runtime-verified"] = False
    api["x-codegen-ready"] = True
    api["x-slice-scope"] = "COMPLETE_L1_VERTICAL_SLICE_25_OPS"

    S = {"type": "string", "minLength": 1, "maxLength": 200}
    ID = {"type": "string", "format": "uuid"}
    DT = {"type": "string", "format": "date-time"}
    H64 = {"type": "string", "pattern": "^[a-f0-9]{64}$"}

    schemas = api["components"]["schemas"]
    schemas["HealthStatus"] = obj({
        "ok": {"type": "boolean"},
        "service": {"const": "life-code-api"},
        "release_mode": {"enum": ["containment_pilot", "staging", "production"]},
        "legacy_engine_enabled": {"const": False},
        "checked_at": DT,
    })
    schemas["AuthChallengeResponse"] = obj({
        "challenge_id": ID,
        "authorization_url": {"type": "string", "format": "uri", "maxLength": 1000},
        "pkce_method": {"const": "S256"},
        "state": {"type": "string", "minLength": 16, "maxLength": 128},
        "expires_at": DT,
    })
    # Explicitly forbids token_tail / session_token hash leakage via additionalProperties: false (NEW-AUD-01)
    schemas["SessionSummary"] = obj({
        "session_id": ID,
        "principal_id": ID,
        "device_label": {"type": "string", "minLength": 1, "maxLength": 120},
        "scheme": {"const": "lc_s2"},
        "created_at": DT,
        "last_seen_at": DT,
        "expires_at": DT,
        "revoked_at": nullable(DT),
        "is_current": {"type": "boolean"},
    })
    schemas["SessionEstablishedResponse"] = obj({
        "access_token": {"type": "string", "pattern": "^lc_s2_[a-f0-9]{64}$"},
        "session": ref("SessionSummary"),
    })
    schemas["LogoutResponse"] = obj({
        "revoked": {"const": True},
        "session_id": ID,
        "revoked_at": DT,
    })
    schemas["MethodReleasePage"] = obj({
        "items": arr(ref("MethodRelease"), 0, 100),
        "next_cursor": nullable(S),
    })
    schemas["SubjectPage"] = obj({
        "items": arr(ref("Subject"), 0, 100),
        "next_cursor": nullable(S),
    })
    schemas["ConsentInput"] = obj({
        "purpose_id": {"const": "self_reflection"},
        "policy_version": {"type": "string", "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}(\\.[a-z0-9-]+)?$"},
        "decision": {"enum": ["granted", "withdrawn"]},
        "field_scope": arr({"type": "string", "pattern": "^F[0-9]{3}$"}, 1, 60),
    })
    schemas["ConsentReceipt"] = obj({
        "consent_id": ID,
        "subject_id": ID,
        "principal_id": ID,
        "purpose_id": {"const": "self_reflection"},
        "policy_version": {"type": "string", "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}(\\.[a-z0-9-]+)?$"},
        "decision": {"enum": ["granted", "withdrawn"]},
        "field_scope": arr({"type": "string", "pattern": "^F[0-9]{3}$"}, 1, 60),
        "epoch": {"type": "integer", "minimum": 1, "maximum": 1000000},
        "recorded_at": DT,
    })
    schemas["ConsentReceiptPage"] = obj({
        "items": arr(ref("ConsentReceipt"), 0, 100),
        "next_cursor": nullable(S),
    })
    schemas["GrantRevocationReceipt"] = obj({
        "grant_id": ID,
        "subject_id": ID,
        "status": {"const": "revoked"},
        "new_authorization_epoch": {"type": "integer", "minimum": 1, "maximum": 1000000},
        "revoked_at": DT,
    })
    schemas["DeletionRequestInput"] = obj({
        "reason": {"enum": ["user_requested", "consent_withdrawn", "account_closure"]},
        "confirm_irreversible": {"const": True},
    })
    schemas["DeletionJobStatus"] = obj({
        "deletion_job_id": ID,
        "subject_id": ID,
        "status": {"enum": ["queued", "scrubbing", "completed_tombstoned", "failed_retryable"]},
        "tombstone_digest": nullable(H64),
        "requested_at": DT,
        "completed_at": nullable(DT),
    })

    err_ref = {"$ref": "#/components/schemas/Problem"}

    def json_resp(schema_name: str, desc: str) -> dict:
        return {
            "description": desc,
            "content": {"application/json": {"schema": ref(schema_name)}},
        }

    def err_resps(*codes: str) -> dict:
        out = {}
        labels = {
            "400": "Malformed request or invalid parameters",
            "401": "Missing, malformed, expired, revoked, or digest-replayed credential",
            "403": "Principal lacks active ownership, purpose basis, or grant epoch",
            "404": "Target resource not found in principal scope",
            "409": "Idempotency conflict or stale version/state transition",
            "422": "Domain invariant or schema validation failed",
            "429": "Rate limit exceeded",
            "503": "Backing store unavailable (fail-closed)",
        }
        for c in codes:
            out[c] = {
                "description": labels[c],
                "content": {"application/problem+json": {"schema": err_ref}},
            }
        return out

    idempotency_param = {
        "name": "Idempotency-Key",
        "in": "header",
        "required": True,
        "schema": {"type": "string", "minLength": 16, "maxLength": 128, "pattern": "^[!-~]+$"},
    }
    subject_param = {
        "name": "subjectId",
        "in": "path",
        "required": True,
        "schema": ID,
    }

    added_paths = {
        "/health": {
            "get": {
                "operationId": "health",
                "summary": "Fail-closed service health and legacy-isolation status",
                "responses": {"200": json_resp("HealthStatus", "Service healthy"), **err_resps("503")},
            }
        },
        "/auth/login": {
            "get": {
                "operationId": "login",
                "summary": "Initiate OAuth2/OIDC PKCE or verified OTP login challenge",
                "parameters": [
                    {"name": "code_challenge", "in": "query", "required": True, "schema": {"type": "string", "minLength": 43, "maxLength": 128}},
                    {"name": "redirect_uri", "in": "query", "required": True, "schema": {"type": "string", "format": "uri", "maxLength": 500}},
                ],
                "responses": {"200": json_resp("AuthChallengeResponse", "PKCE challenge created"), **err_resps("400", "429", "503")},
            }
        },
        "/auth/callback": {
            "get": {
                "operationId": "authCallback",
                "summary": "Complete PKCE callback and mint lc_s2 digest-only session",
                "parameters": [
                    {"name": "code", "in": "query", "required": True, "schema": {"type": "string", "minLength": 8, "maxLength": 256}},
                    {"name": "state", "in": "query", "required": True, "schema": {"type": "string", "minLength": 16, "maxLength": 128}},
                    {"name": "code_verifier", "in": "query", "required": True, "schema": {"type": "string", "minLength": 43, "maxLength": 128}},
                ],
                "responses": {"200": json_resp("SessionEstablishedResponse", "Authenticated session minted"), **err_resps("400", "401", "429", "503")},
            }
        },
        "/auth/logout": {
            "post": {
                "operationId": "logout",
                "summary": "Immediately revoke current authenticated session",
                "security": [{"bearerSession": []}],
                "responses": {"200": json_resp("LogoutResponse", "Session revoked"), **err_resps("401", "503")},
            }
        },
        "/methods": {
            "get": {
                "operationId": "methods",
                "summary": "List released or pilot-eligible method contracts and configurations",
                "security": [{"bearerSession": []}],
                "responses": {"200": json_resp("MethodReleasePage", "Eligible method releases"), **err_resps("401", "503")},
            }
        },
    }

    api["paths"]["/health"] = added_paths["/health"]
    api["paths"]["/auth/login"] = added_paths["/auth/login"]
    api["paths"]["/auth/callback"] = added_paths["/auth/callback"]
    api["paths"]["/auth/logout"] = added_paths["/auth/logout"]
    api["paths"]["/methods"] = added_paths["/methods"]

    # Add GET /subjects alongside existing POST /subjects
    api["paths"]["/subjects"]["get"] = {
        "operationId": "subjects",
        "summary": "List active subjects owned by authenticated principal",
        "security": [{"bearerSession": []}],
        "responses": {"200": json_resp("SubjectPage", "Owned subjects"), **err_resps("401", "503")},
    }
    api["paths"]["/subjects/{subjectId}/consents"] = {
        "get": {
            "operationId": "consents",
            "summary": "List purpose and field-scope consent receipts for subject",
            "security": [{"bearerSession": []}],
            "parameters": [subject_param],
            "responses": {"200": json_resp("ConsentReceiptPage", "Consent history"), **err_resps("401", "403", "404", "503")},
        },
        "post": {
            "operationId": "consentDecision",
            "summary": "Record explicit purpose consent or withdrawal bumping authorization epoch",
            "security": [{"bearerSession": []}],
            "parameters": [subject_param, idempotency_param],
            "requestBody": {"required": True, "content": {"application/json": {"schema": ref("ConsentInput")}}},
            "responses": {"201": json_resp("ConsentReceipt", "Consent decision recorded"), **err_resps("400", "401", "403", "409", "422", "503")},
        },
    }
    api["paths"]["/grants/{grantId}"] = {
        "delete": {
            "operationId": "revokeGrant",
            "summary": "Revoke access grant immediately and bump subject authorization epoch",
            "security": [{"bearerSession": []}],
            "parameters": [{"name": "grantId", "in": "path", "required": True, "schema": ID}],
            "responses": {"200": json_resp("GrantRevocationReceipt", "Grant revoked"), **err_resps("401", "403", "404", "503")},
        }
    }
    api["paths"]["/analysis-runs/{runId}/cancel"] = {
        "post": {
            "operationId": "cancelAnalysis",
            "summary": "Cancel queued or running analysis run idempotently",
            "security": [{"bearerSession": []}],
            "parameters": [
                {"name": "runId", "in": "path", "required": True, "schema": ID},
                idempotency_param,
            ],
            "responses": {"200": json_resp("AnalysisRun", "Run cancelled or terminal state returned"), **err_resps("401", "403", "404", "409", "503")},
        }
    }
    api["paths"]["/subjects/{subjectId}/deletion-jobs"] = {
        "post": {
            "operationId": "deleteSubject",
            "summary": "Initiate irreversible subject erasure, report withdrawal, and tombstone",
            "security": [{"bearerSession": []}],
            "parameters": [subject_param, idempotency_param],
            "requestBody": {"required": True, "content": {"application/json": {"schema": ref("DeletionRequestInput")}}},
            "responses": {"202": json_resp("DeletionJobStatus", "Deletion job accepted"), **err_resps("400", "401", "403", "409", "422", "503")},
        }
    }
    api["paths"]["/deletion-jobs/{jobId}"] = {
        "get": {
            "operationId": "deletionStatus",
            "summary": "Check subject deletion and tombstone job status",
            "security": [{"bearerSession": []}],
            "parameters": [{"name": "jobId", "in": "path", "required": True, "schema": ID}],
            "responses": {"200": json_resp("DeletionJobStatus", "Deletion status"), **err_resps("401", "403", "404", "503")},
        }
    }

    write_json(R3 / "backend/OPENAPI_L1_COMPLETE_SLICE.json", api)

    typed_ids = set()
    for methods_map in api["paths"].values():
        for m, spec in methods_map.items():
            if m in {"get", "post", "put", "patch", "delete"}:
                typed_ids.add(spec["operationId"])

    queue_r3 = []
    for row in queue_r2:
        item = copy.deepcopy(row)
        oid = item["operation_id"]
        if oid in typed_ids:
            item["r3_contract_status"] = "TYPED_L1_COMPLETE_SLICE"
            item["r3_openapi_ref"] = "docs/upgrade/2026-10-30-r3/backend/OPENAPI_L1_COMPLETE_SLICE.json"
            item["domain_contract_preserved"] = oid in domain_by_id
        else:
            item["r3_contract_status"] = "DOMAIN_CONTRACT_SPECIFIED_WIRE_PENDING"
            item["r3_domain_ref"] = "docs/upgrade/2026-10-29-r2/backend/API_DOMAIN_CONTRACT_MATRIX.json"
            item["domain_contract_preserved"] = oid in domain_by_id
        queue_r3.append(item)

    write_json(R3 / "backend/API_WORK_QUEUE_R3.json", queue_r3)

    # Build 50 schema test vectors (32 preserved + 18 new)
    base_examples = read_json(R2 / "backend/CONTRACT_EXAMPLES.json")["cases"]
    u1 = "00000000-0000-4000-8000-000000000001"
    u2 = "00000000-0000-4000-8000-000000000002"
    dt = "2026-10-30T10:00:00Z"
    h64 = "a" * 64

    extra_examples = [
        {
            "id": "POS-HealthStatus",
            "schema": "HealthStatus",
            "expected_valid": True,
            "value": {"ok": True, "service": "life-code-api", "release_mode": "containment_pilot", "legacy_engine_enabled": False, "checked_at": dt},
            "scope": "L1_PREREQUISITE_SLICE",
        },
        {
            "id": "NEG-HealthStatus-legacy-enabled",
            "schema": "HealthStatus",
            "expected_valid": False,
            "value": {"ok": True, "service": "life-code-api", "release_mode": "production", "legacy_engine_enabled": True, "checked_at": dt},
            "scope": "LC_AUD_03_REJECTION",
        },
        {
            "id": "POS-AuthChallengeResponse",
            "schema": "AuthChallengeResponse",
            "expected_valid": True,
            "value": {"challenge_id": u1, "authorization_url": "https://id.lifecode.iai.one/authorize?client_id=web", "pkce_method": "S256", "state": "state_0123456789abcdef", "expires_at": dt},
            "scope": "L1_AUTH_PKCE",
        },
        {
            "id": "NEG-AuthChallengeResponse-plain-pkce",
            "schema": "AuthChallengeResponse",
            "expected_valid": False,
            "value": {"challenge_id": u1, "authorization_url": "https://id.lifecode.iai.one/authorize", "pkce_method": "plain", "state": "state_0123456789abcdef", "expires_at": dt},
            "scope": "L1_AUTH_PKCE_REJECTION",
        },
        {
            "id": "POS-SessionSummary-no-token-tail",
            "schema": "SessionSummary",
            "expected_valid": True,
            "value": {"session_id": u1, "principal_id": u2, "device_label": "MacBook Safari", "scheme": "lc_s2", "created_at": dt, "last_seen_at": dt, "expires_at": dt, "revoked_at": None, "is_current": True},
            "scope": "NEW_AUD_01_SAFE_SESSION_VIEW",
        },
        {
            "id": "NEG-SessionSummary-leaks-token-tail",
            "schema": "SessionSummary",
            "expected_valid": False,
            "value": {"session_id": u1, "principal_id": u2, "device_label": "MacBook Safari", "scheme": "lc_s2", "created_at": dt, "last_seen_at": dt, "expires_at": dt, "revoked_at": None, "is_current": True, "token_tail": "deadbeef"},
            "scope": "NEW_AUD_01_TOKEN_TAIL_FORBIDDEN",
        },
        {
            "id": "NEG-SessionSummary-null-expires-at",
            "schema": "SessionSummary",
            "expected_valid": False,
            "value": {"session_id": u1, "principal_id": u2, "device_label": "MacBook Safari", "scheme": "lc_s2", "created_at": dt, "last_seen_at": dt, "expires_at": None, "revoked_at": None, "is_current": True},
            "scope": "LC_AUD_12_NULL_EXPIRY_FORBIDDEN",
        },
        {
            "id": "POS-SessionEstablishedResponse",
            "schema": "SessionEstablishedResponse",
            "expected_valid": True,
            "value": {
                "access_token": f"lc_s2_{h64}",
                "session": {"session_id": u1, "principal_id": u2, "device_label": "iPhone PWA", "scheme": "lc_s2", "created_at": dt, "last_seen_at": dt, "expires_at": dt, "revoked_at": None, "is_current": True},
            },
            "scope": "LC_AUD_01_VERSIONED_CREDENTIAL",
        },
        {
            "id": "NEG-SessionEstablishedResponse-raw-sha256-without-prefix",
            "schema": "SessionEstablishedResponse",
            "expected_valid": False,
            "value": {
                "access_token": h64,
                "session": {"session_id": u1, "principal_id": u2, "device_label": "iPhone PWA", "scheme": "lc_s2", "created_at": dt, "last_seen_at": dt, "expires_at": dt, "revoked_at": None, "is_current": True},
            },
            "scope": "LC_AUD_01_DIGEST_AS_BEARER_REJECTED",
        },
        {
            "id": "POS-LogoutResponse",
            "schema": "LogoutResponse",
            "expected_valid": True,
            "value": {"revoked": True, "session_id": u1, "revoked_at": dt},
            "scope": "L1_SESSION_REVOKE",
        },
        {
            "id": "POS-ConsentInput",
            "schema": "ConsentInput",
            "expected_valid": True,
            "value": {"purpose_id": "self_reflection", "policy_version": "2026-10-30.r3", "decision": "granted", "field_scope": ["F002", "F011"]},
            "scope": "L1_PURPOSE_BASIS",
        },
        {
            "id": "NEG-ConsentInput-empty-fields",
            "schema": "ConsentInput",
            "expected_valid": False,
            "value": {"purpose_id": "self_reflection", "policy_version": "2026-10-30.r3", "decision": "granted", "field_scope": []},
            "scope": "L1_PURPOSE_BASIS_REJECTION",
        },
        {
            "id": "POS-ConsentReceipt",
            "schema": "ConsentReceipt",
            "expected_valid": True,
            "value": {"consent_id": u1, "subject_id": u2, "principal_id": u1, "purpose_id": "self_reflection", "policy_version": "2026-10-30.r3", "decision": "granted", "field_scope": ["F002", "F011"], "epoch": 1, "recorded_at": dt},
            "scope": "L1_CONSENT_RECEIPT",
        },
        {
            "id": "POS-GrantRevocationReceipt",
            "schema": "GrantRevocationReceipt",
            "expected_valid": True,
            "value": {"grant_id": u1, "subject_id": u2, "status": "revoked", "new_authorization_epoch": 2, "revoked_at": dt},
            "scope": "D05_GRANT_EPOCH_BUMP",
        },
        {
            "id": "POS-DeletionRequestInput",
            "schema": "DeletionRequestInput",
            "expected_valid": True,
            "value": {"reason": "user_requested", "confirm_irreversible": True},
            "scope": "D11_SUBJECT_ERASURE",
        },
        {
            "id": "NEG-DeletionRequestInput-unconfirmed",
            "schema": "DeletionRequestInput",
            "expected_valid": False,
            "value": {"reason": "user_requested", "confirm_irreversible": False},
            "scope": "D11_UNCONFIRMED_DELETE_REJECTED",
        },
        {
            "id": "POS-DeletionJobStatus",
            "schema": "DeletionJobStatus",
            "expected_valid": True,
            "value": {"deletion_job_id": u1, "subject_id": u2, "status": "completed_tombstoned", "tombstone_digest": h64, "requested_at": dt, "completed_at": dt},
            "scope": "D11_TOMBSTONE_STATUS",
        },
        {
            "id": "POS-Problem-401",
            "schema": "Problem",
            "expected_valid": True,
            "value": {"type": "urn:lifecode:problem:unauthorized", "title": "Unauthorized", "status": 401, "code": "INVALID_OR_EXPIRED_SESSION", "request_id": u1, "detail": "Credential rejected without mutating session state."},
            "scope": "RFC9457_PROBLEM_ENVELOPE",
        },
    ]

    write_json(
        R3 / "backend/CONTRACT_EXAMPLES_R3.json",
        {
            "version": "2026-10-30.r3",
            "scope": "JSON_SCHEMA_2020_12_VALIDATION_VECTORS_ONLY",
            "preserved_r2_cases": len(base_examples),
            "added_r3_cases": len(extra_examples),
            "total_cases": len(base_examples) + len(extra_examples),
            "cases": base_examples + extra_examples,
        },
    )


def build_decisions_and_backlog() -> None:
    dec_r1 = read_json(R1 / "execution/DECISION_EXECUTION_PACKETS.json")
    rows_r1 = dec_r1["decisions"] if isinstance(dec_r1, dict) and "decisions" in dec_r1 else dec_r1
    ad_r2 = read_json(R2 / "execution/DECISION_ADDENDUM.json")

    lock_map = {
        "Q5": "LOCK-01",
        "Q6": "LOCK-02",
        "Q22": "LOCK-03",
        "Q24": "LOCK-03",
        "Q27": "LOCK-03",
        "Q28": "LOCK-05",
        "Q29": "LOCK-01",
        "Q30": "LOCK-05",
        "Q46": "LOCK-02",
        "Q47": "LOCK-01",
        "Q49": "LOCK-05",
        "Q50": "LOCK-03",
        "Q51": "LOCK-04",
        "Q52": "LOCK-05",
    }

    ad_affected_packages = {
        "AD-01": ["AF-02", "AF-03", "AF-07"],
        "AD-02": ["AF-03", "AF-08", "AF-13"],
        "AD-03": ["AF-13", "AF-14", "AF-22"],
        "AD-04": ["AF-05", "AF-17", "AF-20"],
        "AD-05": ["AF-10", "AF-11", "AF-16"],
        "AD-06": ["AF-12"],
        "AD-07": ["AF-01", "AF-28"],
        "AD-08": ["AF-21", "AF-26", "AF-27"],
    }

    unified_decisions = []
    for row in rows_r1:
        did = row["decision_id"]
        unified_decisions.append({
            "decision_id": did,
            "legacy_addendum_id": None,
            "origin_layer": row.get("packet_version", "2026-10-20"),
            "topic": row["topic"],
            "recommended_proposal": next(
                (o["scope"] for o in row.get("options", []) if o["option_id"] == row.get("recommended_option_id")),
                row.get("source_proposal") or row["topic"],
            ),
            "rationale": row.get("recommendation_rationale", ""),
            "approver_roles": row.get("approver_roles", ["Founder"]),
            "affected_items": row.get("affected_task_ids", []),
            "preserved_status": row["status"],
            "founder_direction_lock": lock_map.get(did),
            "planning_governance_state": (
                "DIRECTION_LOCKED_FOR_STAGE_1_2_PLANNING"
                if did in lock_map
                else "PENDING_FOUNDER_AND_FUNCTIONAL_REVIEW"
            ),
            "production_permission": False,
        })

    for idx, ad in enumerate(ad_r2, start=46):
        qid = f"Q{idx}"
        aid = ad["id"]
        unified_decisions.append({
            "decision_id": qid,
            "legacy_addendum_id": aid,
            "origin_layer": "2026-10-29-r2-audit",
            "topic": ad["proposal"],
            "recommended_proposal": ad["proposal"],
            "rationale": ad["rationale"],
            "approver_roles": ["Founder", ad["owner_role"]],
            "affected_items": ad_affected_packages[aid],
            "preserved_status": ad["status"],
            "founder_direction_lock": lock_map.get(qid),
            "planning_governance_state": (
                "DIRECTION_LOCKED_FOR_STAGE_1_2_PLANNING"
                if qid in lock_map
                else "PENDING_FOUNDER_AND_FUNCTIONAL_REVIEW"
            ),
            "production_permission": False,
        })

    write_json(
        R3 / "execution/DECISION_LEDGER_UNIFIED.json",
        {
            "version": "2026-10-30.r3",
            "total_decisions": len(unified_decisions),
            "founder_locks_recorded": ["LOCK-01", "LOCK-02", "LOCK-03", "LOCK-04", "LOCK-05"],
            "note": (
                "Unifies Q1-Q45 and AD-01..AD-08 (mapped to Q46-Q53) into one strict schema (closing NEW-AUD-03). "
                "Founder architectural locks unblock Stage 1-2 engineering on an isolated branch; "
                "production_permission remains false across all 53 entries until release gate receipts exist."
            ),
            "decisions": unified_decisions,
        },
    )

    # Normalize all 316 tasks to dependencies: list[str]
    b_r1 = read_json(R1 / "execution/BACKLOG_UNIFIED.json")
    tasks_r1 = b_r1["tasks"] if isinstance(b_r1, dict) and "tasks" in b_r1 else b_r1
    graph_r1 = read_json(R1 / "execution/TASK_DEPENDENCY_GRAPH.json")
    c316 = {x["task_id"]: x for x in read_json(R2 / "execution/ALL_316_CONTINUITY.json")}
    gnodes = (
        graph_r1["nodes"]
        if isinstance(graph_r1["nodes"], dict)
        else {n["task_id"]: n for n in graph_r1["nodes"]}
    )

    normalized_316 = []
    for t in tasks_r1:
        tid = t["task_id"]
        gn = gnodes[tid]
        item = copy.deepcopy(t)
        item["raw_dependencies_preserved"] = t.get("dependencies")
        item["dependencies"] = list(gn["task_dependencies"])
        item["decision_dependencies"] = list(gn["decision_dependencies"])
        item["gate_dependencies"] = list(gn["gate_dependencies"])
        item["trace_review_status"] = c316[tid]["trace_review_status"]
        normalized_316.append(item)

    write_json(
        R3 / "execution/BACKLOG_316_NORMALIZED.json",
        {
            "version": "2026-10-30.r3",
            "total_tasks": len(normalized_316),
            "dependency_field_type": "array_of_task_ids",
            "role": "CONTINUITY_SCOPE_LEDGER_DO_NOT_SUM_WITH_AF_PACKAGES",
            "tasks": normalized_316,
        },
    )

    # Build upgraded 28 AF Sprint Execution Queue
    wps = read_json(R2 / "execution/WORK_PACKAGES.json")
    waves = {
        "AF-01": "Wave_0_Foundation",
        "AF-10": "Wave_0_Foundation",
        "AF-28": "Wave_0_Foundation",
        "AF-02": "Wave_1_P0_Containment",
        "AF-03": "Wave_1_P0_Containment",
        "AF-04": "Wave_1_P0_Containment",
        "AF-05": "Wave_1_P0_Containment",
        "AF-06": "Wave_1_P0_Containment",
        "AF-07": "Wave_2_Trust_Data_Method_Core",
        "AF-08": "Wave_2_Trust_Data_Method_Core",
        "AF-09": "Wave_2_Trust_Data_Method_Core",
        "AF-11": "Wave_2_Trust_Data_Method_Core",
        "AF-12": "Wave_2_Trust_Data_Method_Core",
        "AF-13": "Wave_2_Trust_Data_Method_Core",
        "AF-14": "Wave_2_Trust_Data_Method_Core",
        "AF-15": "Wave_2_Trust_Data_Method_Core",
        "AF-16": "Wave_3_L1_Report_UX_E2E",
        "AF-17": "Wave_3_L1_Report_UX_E2E",
        "AF-18": "Wave_3_L1_Report_UX_E2E",
        "AF-19": "Wave_3_L1_Report_UX_E2E",
        "AF-20": "Wave_3_L1_Report_UX_E2E",
        "AF-21": "Wave_3_L1_Report_UX_E2E",
        "AF-22": "Wave_4_Portfolio_Expansion",
        "AF-23": "Wave_4_Portfolio_Expansion",
        "AF-24": "Wave_4_Portfolio_Expansion",
        "AF-25": "Wave_4_Portfolio_Expansion",
        "AF-26": "Wave_4_Portfolio_Expansion",
        "AF-27": "Wave_4_Portfolio_Expansion",
    }

    r3_upgrades = {
        "AF-01": ["Closes NEW-AUD-03 & NEW-AUD-05 via unified sprint queue and normalized dependency arrays."],
        "AF-02": [
            "Closes LC-AUD-01, LC-AUD-12, and NEW-AUD-01: enforce lc_s2_ prefix + SHA-256 digest-only lookup, remove token_tail from sessionView, remove ACAO: *, always send Vary: Origin."
        ],
        "AF-03": [
            "Closes LC-AUD-02, LC-AUD-13, and NEW-AUD-01: reject any invalid/expired Authorization header with 401 across all routes including /session/start; zero anonymous DB writes; separate session creation from profile updates."
        ],
        "AF-04": ["Closes LC-AUD-03: disable /api/v1/lci and /api/v1/timeline legacy scoring by default."],
        "AF-05": ["Closes LC-AUD-05: replace rsync denylist in prepare-pages.sh with strict public file allowlist excluding engine-lab.html, monitor.html, tools/, api/, engine/."],
        "AF-06": ["Closes LC-AUD-04: split CI validate-and-build from gated main-only deploy without --commit-dirty=true."],
        "AF-11": ["Closes V2-AUD-05 & V2-AUD-06: never hardcode y_policy='exclude'; use <=15m or tzdb transition scan for localTimeCandidates."],
        "AF-12": ["Closes V2-AUD-04: ban V2 digits.replace(/5/g, '') global strip; preserve raw [i, i+2) spans and strict unresolved 0/5 rules."],
        "AF-13": ["Closes NEW-AUD-02 & V2-AUD-03: implement the complete 25-operation typed L1 OpenAPI slice in OPENAPI_L1_COMPLETE_SLICE.json."],
        "AF-28": ["Closes LC-AUD-14, V2-AUD-01, V2-AUD-02, and NEW-AUD-04: ignore node_modules symlinks, write test receipts outside MANIFEST, freeze new large ZIP commits."],
    }

    sprint_queue = []
    for wp in wps:
        wid = wp["id"]
        entry = copy.deepcopy(wp)
        entry["wave"] = waves[wid]
        entry["dependencies"] = list(wp["dependencies"])
        entry["r3_acceptance_additions"] = r3_upgrades.get(wid, [])
        entry["branch_policy"] = (
            "PLANNING_BRANCH_ALLOWED"
            if wid in {"AF-01", "AF-10", "AF-28"}
            else "DEDICATED_CODE_BRANCH_FROM_CLEAN_MAIN_REQUIRED"
        )
        sprint_queue.append(entry)

    write_json(
        R3 / "execution/SPRINT_EXECUTION_QUEUE.json",
        {
            "version": "2026-10-30.r3",
            "canonical_sprint_backlog": True,
            "package_count": len(sprint_queue),
            "packages": sprint_queue,
        },
    )


def build_findings_ledger() -> None:
    lc_findings = read_json(R2 / "AUDIT_RESPONSE_MATRIX.json")
    ledger = []
    for f in lc_findings:
        orig = f["original_finding"]
        ledger.append({
            "finding_id": f["finding_id"],
            "origin_audit": "audit-a0a3bd64-2026-10-29",
            "severity": orig["priority"],
            "area": orig["area"],
            "summary": orig["finding"],
            "work_packages": f["work_packages"],
            "plan_status": "REMEDIATION_SPECIFIED_IN_R2_AND_R3",
            "runtime_status": "OPEN_ON_CANDIDATE_A0A3BD64",
        })

    extra_findings = [
        ("V2-AUD-01", "V2_PACKAGE_AUDIT_2026-10-30", "P3", "demo_tooling", "Running npm run demo overwrites tracked 06_DEMO_LAB/receipts/demo-results.json, breaking MANIFEST hash.", ["AF-28"], "CLOSED_IN_R3_TOOLING_POLICY", "NOT_APPLICABLE_REFERENCE_ONLY"),
        ("V2-AUD-02", "V2_PACKAGE_AUDIT_2026-10-30", "P2", "repo_import", "V2 importer hardcodes plural docs/upgrades/2026-10-20-v2/ colliding with canonical docs/upgrade/ and duplicating V1.", ["AF-28"], "CLOSED_BY_IMMUTABLE_SOURCE_CROSSWALK", "NOT_APPLICABLE_PLANNING_ONLY"),
        ("V2-AUD-03", "V2_PACKAGE_AUDIT_2026-10-30", "P2", "openapi_v2", "70/83 operations in V2 openapi.target.v2.json return untyped generic Resource or empty 2xx schemas.", ["AF-13", "AF-22"], "CLOSED_FOR_25_OP_L1_SLICE_IN_R3", "OPEN_ON_CANDIDATE_A0A3BD64"),
        ("V2-AUD-04", "V2_PACKAGE_AUDIT_2026-10-30", "P1", "bat_cuc_math", "V2 pairAnalysis bridge5_diagnostic strips all 5s globally (5555 -> 0 pairs, 15559 -> 19), shifting indices and violating single-bridge rules.", ["AF-12"], "BANNED_BY_LOCK_04_AND_BAT_CUC_SPEC", "OPEN_PENDING_NEW_ADAPTER"),
        ("V2-AUD-05", "V2_PACKAGE_AUDIT_2026-10-30", "P2", "num23_pipeline", "V2 profilePipeline hardcodes y_policy='exclude' on Vietnamese names and canonical.mjs crashes on non-integers.", ["AF-11"], "CLOSED_IN_NUM23_SPEC_AND_LOCK_03", "OPEN_PENDING_NEW_ADAPTER"),
        ("V2-AUD-06", "V2_PACKAGE_AUDIT_2026-10-30", "P3", "timezone_adapter", "V2 localTimeCandidates scans offsets in 3-hour increments, risking missed sub-3h historical zone transitions.", ["AF-11", "AF-23"], "SPECIFIED_IN_R3_ACCEPTANCE", "OPEN_PENDING_NEW_ADAPTER"),
        ("V2-AUD-07", "V2_PACKAGE_AUDIT_2026-10-30", "P3", "v2_registries", "V2 Q21-Q30 omit 4 governance columns, store string dependencies, map 68 tasks to 7 coarse parents, and contain spacing typos.", ["AF-01"], "CLOSED_IN_R3_NORMALIZED_REGISTRIES", "NOT_APPLICABLE_PLANNING_ONLY"),
        ("NEW-AUD-01", "FULL_PLAN_AUDIT_2026-10-30", "P1", "worker_auth_cors", "Worker /api/v1/session/start mints PII profiles without AuthN and silently creates orphan user on expired Bearer; sessionView leaks token_tail of SHA-256 digest; corsHeaders returns ACAO: * without Vary: Origin.", ["AF-02", "AF-03"], "SPECIFIED_IN_P0_CONTAINMENT_SPEC", "OPEN_ON_CANDIDATE_A0A3BD64"),
        ("NEW-AUD-02", "FULL_PLAN_AUDIT_2026-10-30", "P1", "l1_openapi_slice", "13-op OPENAPI_L1_DESIGN lacked typed Auth/PKCE, Consent/Purpose receipt, Eligible Methods, Cancel, Grant Revoke, and Deletion endpoints.", ["AF-07", "AF-13"], "CLOSED_IN_OPENAPI_L1_COMPLETE_SLICE_25_OPS", "OPEN_ON_CANDIDATE_A0A3BD64"),
        ("NEW-AUD-03", "FULL_PLAN_AUDIT_2026-10-30", "P2", "schema_uniformity", "BACKLOG_UNIFIED mixed str/list/null dependencies and DECISION_ADDENDUM opened a separate AD-01..08 namespace.", ["AF-01"], "CLOSED_IN_R3_UNIFIED_LEDGERS", "NOT_APPLICABLE_PLANNING_ONLY"),
        ("NEW-AUD-04", "FULL_PLAN_AUDIT_2026-10-30", "P2", "worktree_hygiene", "Untracked tools/planning/node_modules host symlink escaped .gitignore (node_modules/) alongside 133.78 MiB nested ZIP archives.", ["AF-01", "AF-28"], "CLOSED_GITIGNORE_UPDATED_AND_ZIP_FREEZE_LOCKED", "CLOSED_IN_WORKTREE"),
        ("NEW-AUD-05", "FULL_PLAN_AUDIT_2026-10-30", "P2", "dev_entrypoint", "Five overlapping plan generations and three task namespaces (316 tasks, 20 INT, 28 AF) risked duplicate scoping.", ["AF-01"], "CLOSED_BY_SINGLE_AF_SPRINT_QUEUE", "NOT_APPLICABLE_PLANNING_ONLY"),
    ]

    for fid, orig, sev, area, summary, wps, pstat, rstat in extra_findings:
        ledger.append({
            "finding_id": fid,
            "origin_audit": orig,
            "severity": sev,
            "area": area,
            "summary": summary,
            "work_packages": wps,
            "plan_status": pstat,
            "runtime_status": rstat,
        })

    write_json(
        R3 / "CROSS_GENERATION_AUDIT_LEDGER.json",
        {
            "version": "2026-10-30.r3",
            "total_findings": len(ledger),
            "counts_by_origin": {
                "audit_a0a3bd64": 14,
                "v2_package_audit": 7,
                "full_plan_and_runtime_audit": 5,
            },
            "findings": ledger,
        },
    )


def main() -> None:
    build_openapi_and_queue()
    build_decisions_and_backlog()
    build_findings_ledger()
    print("Built 2026-10-30-r3 registries successfully.")


if __name__ == "__main__":
    main()
