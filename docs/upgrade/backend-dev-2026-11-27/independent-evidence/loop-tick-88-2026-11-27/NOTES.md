# Loop tick 88 — HOLD

Local suite 120/120.

Hardening:
- consents list shaped (granted boolean, evidence_ref bound)
- subjects list shaped fields only
- auth sessions device_label bound
- hypotheses list label/source_ref bound
- profile-version GET string bounds
- advance-deletion store_results tightened (no error/actions leak)

Assignees/reviewers: null.
NOT_CHECKED: Worker/D1 provider, real IdP, staging, provider restore.
No GO.
