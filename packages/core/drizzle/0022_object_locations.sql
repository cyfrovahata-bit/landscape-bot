CREATE TABLE IF NOT EXISTS object_locations (
  object_id text PRIMARY KEY REFERENCES objects(id) ON DELETE CASCADE,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  updated_by bigint NOT NULL,
  updated_at timestamp NOT NULL DEFAULT now()
);
