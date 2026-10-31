#!/usr/bin/env python3
"""Zero-dependency cross-generation verifier for Life Code OS 2026-10-30-r3 and all preserved baselines."""
from __future__ import annotations
import argparse
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[3]
U20 = ROOT / "docs/upgrade/2026-10-20"
U29 = ROOT / "docs/upgrade/2026-10-29"
U29R2 = ROOT / "docs/upgrade/2026-10-29-r2"
U30R3 = ROOT / "docs/upgrade/2026-10-30-r3"
V2_SRC = ROOT / "docs/upgrade/sources/2026-10-29/v2/package/LIFE_CODE_OS_V2_2026-10-20"

UUID_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
URI_RE = re.compile(r"^[a-zA-Z][a-zA-Z0-9+.-]*://[^\s]+$")


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def check_format(fmt: str, val: str) -> bool:
    if fmt == "uuid":
        return bool(UUID_RE.match(val))
    if fmt == "date":
        if not DATE_RE.match(val):
            return False
        try:
            datetime.strptime(val, "%Y-%m-%d")
            return True
        except ValueError:
            return False
    if fmt == "date-time":
        try:
            if val.endswith("Z"):
                datetime.fromisoformat(val[:-1] + "+00:00")
            else:
                dt = datetime.fromisoformat(val)
                if dt.tzinfo is None:
                    return False
            return True
        except ValueError:
            return False
    if fmt == "uri":
        return bool(URI_RE.match(val))
    return True


def matches_type(expected_type: str, val) -> bool:
    if expected_type == "null":
        return val is None
    if expected_type == "boolean":
        return isinstance(val, bool)
    if expected_type == "integer":
        return not isinstance(val, bool) and isinstance(val, int)
    if expected_type == "number":
        return not isinstance(val, bool) and isinstance(val, (int, float))
    if expected_type == "string":
        return isinstance(val, str)
    if expected_type == "array":
        return isinstance(val, list)
    if expected_type == "object":
        return isinstance(val, dict)
    return True


def validate_schema(schema: dict | bool, val, components: dict) -> bool:
    if isinstance(schema, bool):
        return schema
    if "$ref" in schema:
        ref_path = schema["$ref"]
        assert ref_path.startswith("#/components/schemas/"), f"Unsupported ref: {ref_path}"
        target = components["schemas"][ref_path.split("/")[-1]]
        if not validate_schema(target, val, components):
            return False

    if "const" in schema and val != schema["const"]:
        return False
    if "enum" in schema and val not in schema["enum"]:
        return False
    if "not" in schema and validate_schema(schema["not"], val, components):
        return False
    if "anyOf" in schema and not any(validate_schema(sub, val, components) for sub in schema["anyOf"]):
        return False
    if "oneOf" in schema and sum(validate_schema(sub, val, components) for sub in schema["oneOf"]) != 1:
        return False
    if "allOf" in schema and not all(validate_schema(sub, val, components) for sub in schema["allOf"]):
        return False
    if "if" in schema:
        if validate_schema(schema["if"], val, components):
            if "then" in schema and not validate_schema(schema["then"], val, components):
                return False
        else:
            if "else" in schema and not validate_schema(schema["else"], val, components):
                return False

    if "type" in schema:
        t = schema["type"]
        if isinstance(t, list):
            if not any(matches_type(sub_t, val) for sub_t in t):
                return False
        elif not matches_type(t, val):
            return False

    if isinstance(val, (int, float)) and not isinstance(val, bool):
        if "minimum" in schema and val < schema["minimum"]:
            return False
        if "maximum" in schema and val > schema["maximum"]:
            return False

    if isinstance(val, str):
        if "minLength" in schema and len(val) < schema["minLength"]:
            return False
        if "maxLength" in schema and len(val) > schema["maxLength"]:
            return False
        if "pattern" in schema and not re.search(schema["pattern"], val):
            return False
        if "format" in schema and not check_format(schema["format"], val):
            return False

    if isinstance(val, list):
        if "minItems" in schema and len(val) < schema["minItems"]:
            return False
        if "maxItems" in schema and len(val) > schema["maxItems"]:
            return False
        if schema.get("uniqueItems"):
            serialized = [json.dumps(x, sort_keys=True) for x in val]
            if len(set(serialized)) != len(serialized):
                return False
        if "items" in schema and not all(validate_schema(schema["items"], item, components) for item in val):
            return False

    if isinstance(val, dict):
        for req in schema.get("required", []):
            if req not in val:
                return False
        props = schema.get("properties", {})
        addl = schema.get("additionalProperties", True)
        for k, v in val.items():
            if k in props:
                if not validate_schema(props[k], v, components):
                    return False
            else:
                if addl is False:
                    return False
                if isinstance(addl, dict) and not validate_schema(addl, v, components):
                    return False

    return True


def walk_refs(node):
    if isinstance(node, dict):
        if "$ref" in node:
            yield node["$ref"]
        for v in node.values():
            yield from walk_refs(v)
    elif isinstance(node, list):
        for v in node:
            yield from walk_refs(v)


def is_acyclic(nodes_by_id: dict[str, list[str]]) -> bool:
    state: dict[str, int] = {}

    def dfs(u: str) -> None:
        st = state.get(u, 0)
        if st == 1:
            raise ValueError(f"Cycle at {u}")
        if st == 2:
            return
        if u not in nodes_by_id:
            raise KeyError(f"Missing node {u}")
        state[u] = 1
        for dep in nodes_by_id[u]:
            dfs(dep)
        state[u] = 2

    try:
        for k in nodes_by_id:
            dfs(k)
        return True
    except (ValueError, KeyError):
        return False


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seal", action="store_true", help="Write VERIFICATION_R3.json and seal MANIFEST.json in 2026-10-30-r3")
    parser.add_argument("--report", type=Path, default=Path("/tmp/lifecode-r3-verification.json"))
    args = parser.parse_args()

    checks: list[dict] = []

    def check(name: str, ok: bool) -> None:
        checks.append({"check": name, "passed": bool(ok)})

    # 1. Verify all historical manifests remain 100% intact
    for label, pkg_dir in [
        ("2026-10-20.r2", U20),
        ("V2-source", V2_SRC),
        ("2026-10-29.r1", U29),
        ("2026-10-29-r2", U29R2),
    ]:
        mp = read_json(pkg_dir / "MANIFEST.json")
        rows = mp["files"] if isinstance(mp, dict) and "files" in mp else mp
        all_ok = all((pkg_dir / r["path"]).is_file() and sha256(pkg_dir / r["path"]) == r["sha256"] for r in rows)
        check(f"historical manifest intact: {label} ({len(rows)} files)", all_ok)

    # 2. Verify all 29 protected runtime files remain untouched on this planning branch
    cand = read_json(U29R2 / "evidence/CANDIDATE_BASELINE_RECEIPT.json")
    for rf in cand["runtime_files"]:
        check(f"protected runtime byte unchanged: {rf['path']}", sha256(ROOT / rf["path"]) == rf["worktree_sha256"])

    # 3. Verify .gitignore protects against host node_modules symlinks (NEW-AUD-04)
    gi = (ROOT / ".gitignore").read_text(encoding="utf-8").splitlines()
    git_ignored = subprocess.run(
        ["git", "check-ignore", "-q", "tools/planning/node_modules"],
        cwd=ROOT,
        capture_output=True,
    ).returncode == 0
    check("gitignore blocks node_modules symlinks", "node_modules" in gi and git_ignored)

    # 4. Verify OpenAPI L1 Complete Slice (25 typed ops) + 99-op queue parity
    oa = read_json(U30R3 / "backend/OPENAPI_L1_COMPLETE_SLICE.json")
    comps = oa["components"]
    all_refs = list(walk_refs(oa))
    check(
        "all OpenAPI $refs resolve",
        all(r.startswith("#/components/schemas/") and r.split("/")[-1] in comps["schemas"] for r in all_refs),
    )

    # Ensure 9 canonical schemas match 2026-10-29 exactly
    old_schemas = read_json(U29 / "backend/OPENAPI_UNIFIED_TARGET.json")["components"]["schemas"]
    for cname in ["Claim", "Metric", "ProfileVersion", "MethodRelease", "MethodResult", "JobEnvelope", "ReportSnapshot", "ReleaseReceipt", "Tail80Result"]:
        check(f"canonical schema preserved: {cname}", comps["schemas"][cname] == old_schemas[cname])

    ops_l1 = []
    for path, methods_map in oa["paths"].items():
        for m, spec in methods_map.items():
            if m in {"get", "post", "put", "patch", "delete"}:
                ops_l1.append((m.upper(), path, spec["operationId"]))
    check("25 unique typed L1 operations", len(ops_l1) == 25 and len({x[2] for x in ops_l1}) == 25)

    q_r2 = read_json(U29R2 / "backend/API_WORK_QUEUE.json")
    q_r3 = read_json(U30R3 / "backend/API_WORK_QUEUE_R3.json")
    check(
        "API_WORK_QUEUE_R3 preserves all 99 canonical operations",
        len(q_r3) == 99
        and [(x["http_method"], x["path"], x["operation_id"]) for x in q_r3]
        == [(x["http_method"], x["path"], x["operation_id"]) for x in q_r2],
    )
    typed_in_q = {x["operation_id"] for x in q_r3 if x["r3_contract_status"] == "TYPED_L1_COMPLETE_SLICE"}
    dom_in_q = {x["operation_id"] for x in q_r3 if x["r3_contract_status"] == "DOMAIN_CONTRACT_SPECIFIED_WIRE_PENDING"}
    check(
        "25 typed L1 + 74 domain-specified partition 99 operations cleanly",
        typed_in_q == {x[2] for x in ops_l1} and len(dom_in_q) == 74 and not (typed_in_q & dom_in_q),
    )

    # 5. Validate all 50 schema test vectors
    examples = read_json(U30R3 / "backend/CONTRACT_EXAMPLES_R3.json")["cases"]
    check("50 contract test vectors present", len(examples) == 50)
    for case in examples:
        actual = validate_schema({"$ref": f"#/components/schemas/{case['schema']}"}, case["value"], comps)
        check(f"schema vector {case['id']}", actual == case["expected_valid"])

    # 6. Verify 53 unified decisions, 26 findings, 28 AF packages, and 316 normalized tasks
    decs = read_json(U30R3 / "execution/DECISION_LEDGER_UNIFIED.json")["decisions"]
    check(
        "53 unified decisions Q1..Q53 with production_permission=False",
        len(decs) == 53
        and [d["decision_id"] for d in decs] == [f"Q{i}" for i in range(1, 54)]
        and not any(d["production_permission"] for d in decs),
    )

    findings = read_json(U30R3 / "CROSS_GENERATION_AUDIT_LEDGER.json")["findings"]
    sq = read_json(U30R3 / "execution/SPRINT_EXECUTION_QUEUE.json")["packages"]
    af_ids = {w["id"] for w in sq}
    check(
        "26 cross-generation findings all map to valid AF packages",
        len(findings) == 26 and len({f["finding_id"] for f in findings}) == 26 and all(set(f["work_packages"]) <= af_ids for f in findings),
    )
    check(
        "28 AF sprint packages form an acyclic DAG",
        len(sq) == 28 and is_acyclic({w["id"]: w["dependencies"] for w in sq}),
    )

    b316 = read_json(U30R3 / "execution/BACKLOG_316_NORMALIZED.json")["tasks"]
    check(
        "316 tasks strictly use list dependencies and form an acyclic DAG",
        len(b316) == 316
        and all(isinstance(t["dependencies"], list) for t in b316)
        and is_acyclic({t["task_id"]: t["dependencies"] for t in b316}),
    )

    # 7. Check all relative Markdown links inside 2026-10-30-r3 and root coordination docs
    md_files = list(U30R3.rglob("*.md")) + [
        ROOT / "README.md",
        ROOT / "PROJECT_STATUS_MASTER.md",
        ROOT / "docs/PRE_CODE_LOCK_CHECKLIST.md",
        ROOT / "docs/upgrade/README.md",
    ]
    for md in md_files:
        text = md.read_text(encoding="utf-8")
        for target in re.findall(r"\[[^\]]+\]\(([^)]+)\)", text):
            clean = target.strip("<>").split("#")[0]
            if not clean or re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", clean):
                continue
            resolved = (md.parent / unquote(clean)).resolve()
            check(f"markdown link {md.relative_to(ROOT)} -> {clean}", resolved.exists())

    # 8. Check no .zip/.patch files inside 2026-10-30-r3 (LOCK-05 / NEW-AUD-04)
    check(
        "zero binary archive bloat in 2026-10-30-r3",
        not any(p.suffix in {".zip", ".patch"} for p in U30R3.rglob("*")),
    )

    manifest_path = U30R3 / "MANIFEST.json"
    if manifest_path.exists() and not args.seal:
        mrows = read_json(manifest_path)["files"]
        actual_set = {p.relative_to(U30R3).as_posix() for p in U30R3.rglob("*") if p.is_file() and p != manifest_path}
        check("2026-10-30-r3 exact file set matches MANIFEST", actual_set == {r["path"] for r in mrows})
        for r in mrows:
            check(f"2026-10-30-r3 hash {r['path']}", sha256(U30R3 / r["path"]) == r["sha256"])

    passed = sum(1 for c in checks if c["passed"])
    failed = sum(1 for c in checks if not c["passed"])
    report = {
        "version": "2026-10-30.r3",
        "scope": "CROSS_GENERATION_PLANNING_SCHEMA_AND_PRESERVATION_VERIFICATION",
        "audited_baseline_sha": cand["candidate_sha"],
        "passed": passed,
        "failed": failed,
        "schema_vectors_tested": len(examples),
        "runtime_revalidated": False,
        "release_status": "HOLD",
        "checks": checks,
    }

    if args.seal and failed == 0:
        ver_path = U30R3 / "evidence/VERIFICATION_R3.json"
        ver_path.parent.mkdir(parents=True, exist_ok=True)
        ver_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        mrows = [
            {"path": p.relative_to(U30R3).as_posix(), "bytes": p.stat().st_size, "sha256": sha256(p)}
            for p in sorted(U30R3.rglob("*"))
            if p.is_file() and p != manifest_path
        ]
        manifest_path.write_text(
            json.dumps({"version": "2026-10-30.r3", "self_excluded": True, "files": mrows}, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
    else:
        args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(json.dumps({k: v for k, v in report.items() if k != "checks"}, ensure_ascii=False))
    for c in checks:
        if not c["passed"]:
            print("FAIL:", c["check"])
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
