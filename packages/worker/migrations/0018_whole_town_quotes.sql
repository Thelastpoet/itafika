-- Whether the shop takes the parcel to the transporter, or the transporter fetches it (ADR 0036).
ALTER TABLE rates ADD COLUMN drop_off_type TEXT NOT NULL DEFAULT 'office_drop_off'
  CHECK (drop_off_type IN ('office_drop_off', 'shop_pickup'));

-- What a transporter refuses to carry: package types separated by ";" (ADR 0037).
ALTER TABLE providers ADD COLUMN not_accepted TEXT;

-- Every place where the customer can collect at the quoted price, as JSON (ADR 0035).
ALTER TABLE quotes ADD COLUMN collection_points TEXT;
ALTER TABLE quotes ADD COLUMN drop_off_type TEXT;
