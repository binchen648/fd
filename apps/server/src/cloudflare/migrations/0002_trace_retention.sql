ALTER TABLE player_match_traces ADD COLUMN deletion_hash TEXT;
ALTER TABLE player_match_traces ADD COLUMN expires_at INTEGER;
-- Unknown receipt time and owner: expire legacy rows at migration, purge on next cleanup.
UPDATE player_match_traces SET expires_at = unixepoch() WHERE expires_at IS NULL;
CREATE INDEX idx_trace_expiry ON player_match_traces(expires_at);
CREATE INDEX idx_trace_owner ON player_match_traces(deletion_hash, expires_at);
CREATE TABLE telemetry_revocations (
  deletion_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_revocation_expiry ON telemetry_revocations(expires_at);
