-- One route can hold several prices, one for each weight band (ADR 0034). The old primary key
-- allowed only one, and SQLite can't change a key, so the table is rebuilt.
CREATE TABLE rates_new (
  provider_id         TEXT NOT NULL REFERENCES providers(id),
  origin_zone_id      TEXT NOT NULL REFERENCES zones(id),
  destination_zone_id TEXT NOT NULL REFERENCES zones(id),
  base_cost_kes       INTEGER NOT NULL,
  cost_per_kg_kes     INTEGER NOT NULL,
  est_time            TEXT NOT NULL,
  max_weight_kg       REAL,
  source              TEXT NOT NULL,
  collection_type     TEXT NOT NULL DEFAULT 'office_pickup'
    CHECK (collection_type IN ('office_pickup', 'door_delivery'))
);
INSERT INTO rates_new (provider_id, origin_zone_id, destination_zone_id, base_cost_kes, cost_per_kg_kes, est_time, max_weight_kg, source, collection_type)
  SELECT provider_id, origin_zone_id, destination_zone_id, base_cost_kes, cost_per_kg_kes, est_time, max_weight_kg, source, collection_type FROM rates;
DROP TABLE rates;
ALTER TABLE rates_new RENAME TO rates;

-- NULL means no limit. SQLite treats NULLs as different, so 0 stands in for it here.
CREATE UNIQUE INDEX idx_rates_band ON rates (provider_id, origin_zone_id, destination_zone_id, coalesce(max_weight_kg, 0));
CREATE INDEX idx_rates_route ON rates (origin_zone_id, destination_zone_id);
