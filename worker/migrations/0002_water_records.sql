-- Little River Farm Planner — the plan's own water records (D1: lrf-history, binding: HISTORY).
-- Applied before deploying a sync Worker that writes to it, and changes nothing that is there:
--   npx wrangler@4.173.1 d1 migrations apply lrf-history --remote -c worker/lrf-plan-sync.wrangler.jsonc
--
-- One row for each report of a watering, tank refill and soil meter's day that the plan holds, whole, as the plan has it.
-- `waterings` is what the clocks themselves say they ran. A clock's run the grower added to the plan stands in both, here with its
-- beds, flow and feed: whoever adds water up reads one of the two tables, never both.
-- `farm` keeps farms apart as in `waterings`. No passphrase, API key or token is ever stored here.

CREATE TABLE IF NOT EXISTS water_records (
  farm TEXT NOT NULL,
  id TEXT NOT NULL,
  kind TEXT NOT NULL,               -- 'run', 'refill' or 'soil-day'
  month TEXT NOT NULL,              -- 'YYYY-MM' of `at`, or 'none' for a record with no readable time
  at TEXT NOT NULL,                 -- the time, or for a soil meter's day the date, as the plan has it
  garden_id TEXT NOT NULL DEFAULT '',
  zone_id TEXT NOT NULL DEFAULT '',
  taken_back INTEGER NOT NULL DEFAULT 0,
  body TEXT NOT NULL,               -- { r: the record, m: what the plan says of it (taken back, accepted, kept apart) }
  sum INTEGER NOT NULL,             -- a checksum of `body`, worked out here and in the planner alike (js/waterfeed.js)
  plan_at TEXT NOT NULL,            -- when the plan this came from was stored: an older plan never writes over a newer one's record
  left_at TEXT,                     -- when a plan was seen that no longer holds it. The row stays
  recorded_at TEXT NOT NULL,
  PRIMARY KEY (farm, id)
);

CREATE INDEX IF NOT EXISTS water_records_farm_month
  ON water_records (farm, left_at, month, sum);

CREATE INDEX IF NOT EXISTS water_records_farm_at
  ON water_records (farm, at, id);
