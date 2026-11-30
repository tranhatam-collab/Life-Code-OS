# All-loop tick 32 — local saturation note

**release_status:** HOLD

## Local (dirty worktree SQLite)
- Global JSON body ceiling 256 KiB in `readJsonBody` (413) + invalid JSON → 400 at v2 mount.
- Content-Length pre-check on POST/PUT/PATCH; `POST /subjects` now drains body through the ceiling.
- `advanceDeletionJob` store scan capped `LIMIT 100`.
- `restoreSubjectIfAllowed` uses `COUNT(*)` for purge receipts.
- New test: oversized/invalid JSON body guards — **64/64**.

## Still NOT_CHECKED (block GO)
- Worker/D1 provider binding
- Real IdP (OIDC) verification
- Staging/runtime acceptance
- Provider-side restore
- Assignees/reviewers for BE-01…BE-10 (remain null; not invented)
- Commerce WAITING_PROVIDER; psychomatrix 501

Local greens alone do not authorize GO.
