-- Little River Farm Planner — watering history database (D1: lrf-history, binding: HISTORY).
-- Applied before deploying a sync Worker that writes to HISTORY:
--   npx wrangler@4.173.1 d1 migrations apply lrf-history --remote -c worker/lrf-plan-sync.wrangler.jsonc
--
-- Each farm's rows are isolated by `farm` ('' for the root owner farm, 'farms/<slug>/' for a friend farm,
-- matching the R2 bucket prefix). No passphrase, API key, or auth token is ever stored here.
-- A watering is kept as it stood that day: zone, start, seconds, who started it, and (in step 2)
-- snapshots of the beds reached, flow, and feed strength/recipe so later renames or tape changes do not alter history.

CREATE TABLE IF NOT EXISTS waterings (
  farm TEXT NOT NULL,
  id TEXT NOT NULL,
  source TEXT NOT NULL,
  month TEXT NOT NULL,
  started_at TEXT NOT NULL,
  seconds INTEGER NOT NULL,
  planned_seconds INTEGER NOT NULL DEFAULT 0,
  by TEXT NOT NULL,
  confirmed INTEGER NOT NULL DEFAULT 1,
  controller_id INTEGER,
  controller_name TEXT NOT NULL DEFAULT '',
  station INTEGER,
  relay_id INTEGER,
  zone TEXT NOT NULL DEFAULT '',
  zone_name TEXT NOT NULL DEFAULT '',
  zone_id TEXT,
  beds_json TEXT,
  flow_json TEXT,
  feed_json TEXT,
  voided_at TEXT,
  replaces_id TEXT,
  recorded_at TEXT NOT NULL,
  PRIMARY KEY (farm, id)
);

CREATE INDEX IF NOT EXISTS waterings_farm_start
  ON waterings (farm, started_at, id);

CREATE INDEX IF NOT EXISTS waterings_farm_zone_start
  ON waterings (farm, zone, started_at, id);

CREATE INDEX IF NOT EXISTS waterings_farm_zone_id_start
  ON waterings (farm, zone_id, started_at, id);

CREATE INDEX IF NOT EXISTS waterings_farm_month
  ON waterings (farm, month);

-- Tracks which R2 monthly Hydrawise log files (hw/log/YYYY-MM) have been synced into `waterings`.
-- When a write to D1 misses (database missing, full, slow, or failing), the monthly file's etag
-- diverges from this table so a later run catches up the missed rows without scanning unchanged months.
CREATE TABLE IF NOT EXISTS history_months (
  farm TEXT NOT NULL,
  month TEXT NOT NULL,
  etag TEXT NOT NULL,
  file_count INTEGER NOT NULL DEFAULT 0,
  synced_at TEXT NOT NULL,
  PRIMARY KEY (farm, month)
);
