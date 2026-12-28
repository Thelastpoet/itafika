-- An office price and a door price can share a route and weight (ADR 0041).
DROP INDEX idx_rates_band;
CREATE UNIQUE INDEX idx_rates_band
  ON rates (provider_id, origin_zone_id, destination_zone_id, coalesce(max_weight_kg, 0), collection_type);

-- What someone needs before they go to an office, and the day each detail was checked (ADR 0042).
ALTER TABLE zones ADD COLUMN directions TEXT;
ALTER TABLE zones ADD COLUMN phone TEXT;
ALTER TABLE zones ADD COLUMN hours TEXT;
ALTER TABLE zones ADD COLUMN directions_checked_on TEXT;
ALTER TABLE zones ADD COLUMN phone_checked_on TEXT;
ALTER TABLE zones ADD COLUMN hours_checked_on TEXT;

-- What a transporter says it takes. NULL means we don't know (ADR 0043).
ALTER TABLE providers ADD COLUMN accepted TEXT;
ALTER TABLE providers ADD COLUMN accepted_with_conditions TEXT;
ALTER TABLE providers ADD COLUMN max_size TEXT;

-- The whole quote as the shop saw it, as JSON, so that a booking can repeat it.
ALTER TABLE quotes ADD COLUMN shown TEXT;

-- Searches that found no price: two towns and a count, nothing about who searched (ADR 0045).
CREATE TABLE empty_searches (
  from_town     TEXT NOT NULL,
  to_town       TEXT NOT NULL,
  reason        TEXT NOT NULL CHECK (reason IN ('no_route', 'too_heavy')),
  searches      INTEGER NOT NULL,
  last_searched TEXT NOT NULL,
  PRIMARY KEY (from_town, to_town, reason)
);

-- Prices that visitors say are wrong. One open row for each price shown and reason (ADR 0045).
CREATE TABLE price_reports (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_id         TEXT NOT NULL,
  origin_zone_id      TEXT NOT NULL,
  destination_zone_id TEXT NOT NULL,
  collection_type     TEXT NOT NULL,
  reason              TEXT NOT NULL CHECK (reason IN ('wrong_price', 'not_offered', 'wrong_place')),
  weight_kg           REAL NOT NULL,
  max_weight_kg       REAL,
  cost_kes            INTEGER NOT NULL,
  reports             INTEGER NOT NULL DEFAULT 1,
  last_reported       TEXT NOT NULL,
  closed_at           TEXT,
  closed_by           TEXT
);
CREATE UNIQUE INDEX idx_price_reports_open
  ON price_reports (provider_id, origin_zone_id, destination_zone_id, collection_type, coalesce(max_weight_kg, 0), cost_kes, reason)
  WHERE closed_at IS NULL;
