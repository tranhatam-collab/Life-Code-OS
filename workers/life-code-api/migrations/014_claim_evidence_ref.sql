-- Migration 014: Persist claim evidence_ref for BE-07 provenance
ALTER TABLE claim_graph_entries ADD COLUMN evidence_ref TEXT;
