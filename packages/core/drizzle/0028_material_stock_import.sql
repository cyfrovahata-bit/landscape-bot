CREATE TABLE IF NOT EXISTS material_stock (
 warehouse text NOT NULL, material_id text NOT NULL REFERENCES materials(id),
 quantity_milli bigint NOT NULL,
 CONSTRAINT material_stock_key UNIQUE (warehouse,material_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS material_imports (
 id text PRIMARY KEY, file_hash text NOT NULL, content_hash text NOT NULL,
 mode text NOT NULL, filename text NOT NULL, actor text NOT NULL,
 created_at timestamp NOT NULL DEFAULT now(), items text NOT NULL,
 exported boolean NOT NULL DEFAULT false
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS material_imports_file_idx ON material_imports(file_hash);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS material_imports_content_idx ON material_imports(content_hash);
