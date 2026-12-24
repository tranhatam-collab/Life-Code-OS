-- Migration 015: report lifecycle status for review/publish/withdraw (BE-07/10)
ALTER TABLE l1_reports ADD COLUMN status TEXT NOT NULL DEFAULT 'draft';
ALTER TABLE l1_reports ADD COLUMN updated_at TEXT;
