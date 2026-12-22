-- STAGING ONLY — schema-only D1 fixture for combinze-account-deletion-staging.
-- Apply only to the dedicated staging account-deletion D1 database.
-- Never apply this file to the production combinze-usage-ledger database.
-- The production usage ledger uses migrations/0005_account_deletion_operations.sql
-- as its own separately reviewed production migration. This file is a distinct
-- staging schema copy plus the staging-only rate-limit table.

-- Durable per-account deletion serialization and reconciliation state.
-- user_key is a SHA-256 digest of a purpose-prefixed verified Supabase user ID;
-- do not store bearer tokens, emails, passwords, or confirmation text here.
CREATE TABLE IF NOT EXISTS account_deletion_operations (
  user_key TEXT PRIMARY KEY NOT NULL CHECK (length(user_key) = 64),
  operation_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (
    status IN ('started', 'auth_delete_pending', 'needs_reconciliation', 'complete')
  ),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_account_deletion_operations_status_updated
  ON account_deletion_operations (status, updated_at);


-- STAGING ONLY — apply only to the dedicated account-deletion staging D1 database.
-- Never apply this file to the production usage-ledger database.
-- Per-user account-deletion attempt limiter.
-- Stores only a purpose-prefixed SHA-256 user key and a short rolling window.
CREATE TABLE IF NOT EXISTS account_deletion_rate_limits (
  user_key TEXT PRIMARY KEY NOT NULL CHECK (length(user_key) = 64),
  window_started_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts >= 1)
);
CREATE INDEX IF NOT EXISTS idx_account_deletion_rate_limits_window
  ON account_deletion_rate_limits (window_started_at);
