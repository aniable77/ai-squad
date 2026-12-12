-- Privacy-conscious admin analytics. No prompts, message bodies, emails, or raw IPs are stored.
CREATE TABLE IF NOT EXISTS analytics_errors (
  id TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL,
  status INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_analytics_errors_created
  ON analytics_errors (created_at);
