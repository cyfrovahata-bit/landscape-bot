CREATE TABLE IF NOT EXISTS "additional_mileage" (
  "id" text PRIMARY KEY,
  "car_id" text NOT NULL REFERENCES "cars"("id"),
  "date" text NOT NULL,
  "km_hundredths" integer NOT NULL CHECK ("km_hundredths" > 0),
  "created_by" bigint NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "additional_mileage_date_idx" ON "additional_mileage" ("date");
