# Loop tick 60 — HOLD

Local suite 92/92.

Hardening:
- CF-Connecting-IP allowlist (IPv4/IPv6 only); User-Agent length/control reject
- birth_time must be string; store normalized HH:MM[/SS]
- check-in status must be string; y_policy must be string allowlist
- expires_at must be string; consent purpose response uses trimmed value
- report create rejects client content_markdown/provenance/content

Assignees/reviewers: null.
NOT_CHECKED: Worker/D1 provider, real IdP, staging, provider restore.
No GO.
