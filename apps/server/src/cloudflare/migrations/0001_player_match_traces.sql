CREATE TABLE IF NOT EXISTS player_match_traces (
  trace_id TEXT PRIMARY KEY,
  rules_version TEXT NOT NULL,
  catalog_hash TEXT NOT NULL,
  player_style_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  master_id TEXT NOT NULL,
  servant_id TEXT NOT NULL,
  final_vp INTEGER NOT NULL,
  final_rank INTEGER NOT NULL,
  total_battles INTEGER NOT NULL,
  peak_power INTEGER NOT NULL,
  finished INTEGER NOT NULL,
  resumed_from_save INTEGER NOT NULL DEFAULT 0,
  trace_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_traces_score
  ON player_match_traces (rules_version, finished, final_vp DESC, total_battles DESC);

CREATE INDEX IF NOT EXISTS idx_traces_pairing
  ON player_match_traces (rules_version, master_id, servant_id, final_vp DESC);

CREATE INDEX IF NOT EXISTS idx_traces_player_style
  ON player_match_traces (player_style_id, created_at DESC);
