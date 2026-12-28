-- Additive, backwards-compatible operational tables for:
-- 1. Durable D1-backed resumable Broadcast System 2.0
-- 2. Two-way Support Ticket conversation threads
-- 3. Persistent user Notification Delivery retry queue
-- 4. Transaction rejection reasons & ticket close timestamps

CREATE TABLE IF NOT EXISTS broadcast_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  message_html TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'PROMOTIONAL' CHECK(category IN ('PROMOTIONAL', 'SERVICE', 'SPORTS')),
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK(status IN ('DRAFT', 'QUEUED', 'PROCESSING', 'PAUSED', 'COMPLETED', 'CANCELLED')),
  total_recipients INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  blocked_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_broadcast_jobs_status ON broadcast_jobs(status, created_at);

CREATE TABLE IF NOT EXISTS broadcast_deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER NOT NULL REFERENCES broadcast_jobs(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'SENT', 'FAILED', 'BLOCKED', 'SKIPPED')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_retry_at TEXT,
  last_error TEXT,
  sent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(job_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_broadcast_deliveries_queue ON broadcast_deliveries(job_id, status, next_retry_at);

CREATE TABLE IF NOT EXISTS support_ticket_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL CHECK(sender_role IN ('USER', 'ADMIN')),
  sender_id INTEGER NOT NULL,
  message TEXT NOT NULL,
  attachment_r2_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_support_ticket_messages_ticket ON support_ticket_messages(ticket_id, created_at);

CREATE TABLE IF NOT EXISTS notification_deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  category TEXT NOT NULL DEFAULT 'TRANSACTION' CHECK(category IN ('TRANSACTION', 'SUPPORT', 'SPORTS', 'SYSTEM')),
  reference_type TEXT,
  reference_id INTEGER,
  payload_html TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'SENT', 'FAILED', 'BLOCKED')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_retry_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notification_deliveries_queue ON notification_deliveries(status, next_retry_at);

ALTER TABLE deposits ADD COLUMN rejection_reason TEXT;
ALTER TABLE withdrawals ADD COLUMN rejection_reason TEXT;
ALTER TABLE support_tickets ADD COLUMN closed_at TEXT;
