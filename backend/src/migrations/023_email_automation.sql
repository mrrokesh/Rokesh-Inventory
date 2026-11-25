-- Automatic emails (Settings → Email → Automatic emails): payment receipts and advices, shipment updates,
-- overdue payment reminders and low-stock alerts. Keys and defaults live in lib/emailExtras.ts (AUTO_DEFAULTS).
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS email_auto JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS email_log_created_idx ON email_log (org_id, entity_type, created_at);
