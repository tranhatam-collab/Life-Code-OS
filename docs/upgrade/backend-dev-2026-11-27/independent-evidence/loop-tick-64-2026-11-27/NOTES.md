# Loop tick 64 — HOLD

Local suite 96/96.

Hardening:
- Origin allowlist rejects oversize/control-char origins
- monitor x-monitor-key uses timing-safe compare
- device_label typed + control reject on session/start and update-label
- session_id id-format on update-label
- publish/withdraw propagate 413/400 from body drain

Assignees/reviewers: null.
NOT_CHECKED: Worker/D1 provider, real IdP, staging, provider restore.
No GO.
