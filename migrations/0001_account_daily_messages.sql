-- Daily message allowance: one unique submission per signed-in account or guest IP hash.
-- UTC day boundaries are returned by the Worker so the UI can show an accurate countdown.
CREATE TABLE IF NOT EXISTS account_daily_messages (
  account_key TEXT NOT NULL,
  usage_day TEXT NOT NULL,
  request_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  call_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_key, usage_day, request_id)
);
CREATE INDEX IF NOT EXISTS idx_account_daily_messages_day
  ON account_daily_messages (usage_day, account_key);
