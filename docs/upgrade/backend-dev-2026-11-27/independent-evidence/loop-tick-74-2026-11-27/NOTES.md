# Loop tick 74 — HOLD

Local suite 106/106.

Hardening:
- rateLimitHit: bucket charset/length; bound limit/window; id length cap
- auditLog: action charset; sanitizeAuditDetails shallow scalars
- hypotheses/resolve: note typed/bounded; metadata shallow sanitize + 8KiB cap
- data-exports: auth before body; deleted subject refuse; allowlisted fields; format json|zip

Assignees/reviewers: null.
NOT_CHECKED: Worker/D1 provider, real IdP, staging, provider restore.
No GO.
