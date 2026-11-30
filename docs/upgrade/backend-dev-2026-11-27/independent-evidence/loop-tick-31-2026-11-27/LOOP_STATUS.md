# All-loop tick 31 — local saturation note

**release_status:** HOLD

## Local (dirty worktree SQLite)
- Cap report revisions list (`LIMIT 100`).
- Cap deletion-job stores response (`ORDER BY store_name LIMIT 100`).
- `latestAnalysisConsent` filters purpose IN allowlist + `LIMIT 1` (no full table scan of consents).
- New test: revisions + deletion-job stores capped lists.

## Still NOT_CHECKED (block GO)
- Worker/D1 provider binding
- Real IdP (OIDC) verification
- Staging/runtime acceptance
- Provider-side restore
- Assignees/reviewers for BE-01…BE-10 (remain null; not invented)
- Commerce WAITING_PROVIDER; psychomatrix 501

Local greens alone do not authorize GO.
