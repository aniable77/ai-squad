-- STAGING ONLY: per-user account-deletion attempt limiter.
-- Stores only a purpose-prefixed SHA-256 user key and a short rolling window.
CREATE TABLE IF NOT EXISTS account_deletion_rate_limits (
  user_key TEXT PRIMARY KEY NOT NULL CHECK (length(user_key) = 64),
  window_started_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts >= 1)
);
CREATE INDEX IF NOT EXISTS idx_account_deletion_rate_limits_window
  ON account_deletion_rate_limits (window_started_at);