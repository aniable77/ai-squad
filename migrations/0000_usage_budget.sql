-- Baseline schema required by the Combinze Agent Router's D1 usage ledger.
-- Safe to apply to an existing database: all tables/indexes are IF NOT EXISTS,
-- and the default budget row is inserted only when it is absent.
CREATE TABLE IF NOT EXISTS usage_daily (
  day TEXT PRIMARY KEY,
  estimated_usd REAL NOT NULL DEFAULT 0,
  chat_requests INTEGER NOT NULL DEFAULT 0,
  image_requests INTEGER NOT NULL DEFAULT 0,
  blocked_requests INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS budget_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  daily_limit_usd REAL NOT NULL DEFAULT 1.0,
  enabled INTEGER NOT NULL DEFAULT 1
);

INSERT OR IGNORE INTO budget_settings (id, daily_limit_usd, enabled)
VALUES (1, 1.0, 1);
