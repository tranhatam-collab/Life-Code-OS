# All-loop tick 33 — local saturation note

**release_status:** HOLD

## Local (dirty worktree SQLite)
- `X-Frame-Options: DENY` on v2 JSON/problem responses.
- Reject forbidden Content-Types (html/xml/multipart/urlencoded) with 415; allow missing/`text/plain` (Fetch default).
- Drain body on no-payload POSTs: deletion-jobs, restore, cancel, report review/publish/withdraw, data-exports.
- New test: 415 + security response headers.

## Still NOT_CHECKED (block GO)
- Worker/D1 provider binding
- Real IdP (OIDC) verification
- Staging/runtime acceptance
- Provider-side restore
- Assignees/reviewers for BE-01…BE-10 (remain null; not invented)
- Commerce WAITING_PROVIDER; psychomatrix 501

Local greens alone do not authorize GO.
