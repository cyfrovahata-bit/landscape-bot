ALTER TABLE object_locations ADD COLUMN IF NOT EXISTS street_address text;
ALTER TABLE object_locations ADD COLUMN IF NOT EXISTS notes text;
ALTER TABLE object_locations ALTER COLUMN latitude DROP NOT NULL;
ALTER TABLE object_locations ALTER COLUMN longitude DROP NOT NULL;
