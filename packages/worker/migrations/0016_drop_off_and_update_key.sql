-- Where the shop takes the parcel, kept with the quote so the booking shows it too (ADR 0032).
ALTER TABLE quotes ADD COLUMN drop_off_zone_id TEXT;
ALTER TABLE quotes ADD COLUMN drop_off_name TEXT;
ALTER TABLE quotes ADD COLUMN drop_off_town TEXT;

-- Only the hash of the key that lets a shop update its delivery (ADR 0033).
ALTER TABLE deliveries ADD COLUMN update_key_hash TEXT;
