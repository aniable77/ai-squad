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
