CREATE TABLE IF NOT EXISTS "material_requests" (
  "id" text PRIMARY KEY, "foreman_tg_id" bigint NOT NULL, "foreman_name" text NOT NULL,
  "status" text NOT NULL DEFAULT 'SENT' CHECK ("status" IN ('SENT','PREPARED','COMPLETED')),
  "items" text NOT NULL, "created_at" timestamp NOT NULL DEFAULT now(),
  "prepared_at" timestamp, "prepared_by" text, "completed_at" timestamp, "completed_by" text,
  "sheet_status" text
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "material_requests_foreman_idx" ON "material_requests" ("foreman_tg_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "material_requests_status_idx" ON "material_requests" ("status");
