CREATE TABLE "training_photos" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"owner" text,
	"scan_id" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT '' NOT NULL,
	"said" jsonb,
	"final" jsonb,
	"reading" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"card" jsonb,
	"timings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"width" double precision,
	"height" double precision,
	"taken_at" double precision,
	"object_key" text NOT NULL,
	"bytes" integer NOT NULL,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "training_photos_reason" CHECK ("training_photos"."reason" in ('unsure', 'unread', 'changed', 'wrong')),
	CONSTRAINT "training_photos_bytes" CHECK ("training_photos"."bytes" between 1 and 2097152)
);
--> statement-breakpoint
ALTER TABLE "training_photos" ADD CONSTRAINT "training_photos_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "training_photos_owner" ON "training_photos" USING btree ("owner");--> statement-breakpoint
CREATE UNIQUE INDEX "training_photos_scan_unique" ON "training_photos" USING btree ("owner","scan_id") WHERE "training_photos"."owner" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "training_photos_key_unique" ON "training_photos" USING btree ("object_key");