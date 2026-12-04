ALTER TABLE "prism_sets" DROP CONSTRAINT "prism_sets_corner";--> statement-breakpoint
ALTER TABLE "prism_sets" ALTER COLUMN "corner" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "prism_sets" ALTER COLUMN "corner" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "prism_sets" ALTER COLUMN "painted" SET DEFAULT '{}'::jsonb;--> statement-breakpoint
ALTER TABLE "prism_sets" ALTER COLUMN "painted" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "prism_sets" ALTER COLUMN "scrape" SET DEFAULT '{}'::jsonb;--> statement-breakpoint
ALTER TABLE "prism_sets" ALTER COLUMN "scrape" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "prism_sets" ALTER COLUMN "names" SET DEFAULT '{}'::jsonb;--> statement-breakpoint
ALTER TABLE "prism_sets" ALTER COLUMN "names" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "prism_sets" ADD CONSTRAINT "prism_sets_client_id_length" CHECK (char_length("prism_sets"."client_id") between 1 and 80);--> statement-breakpoint
ALTER TABLE "prism_sets" ADD CONSTRAINT "prism_sets_edited_at" CHECK ("prism_sets"."edited_at" >= 0);--> statement-breakpoint
ALTER TABLE "prism_sets" ADD CONSTRAINT "prism_sets_corner" CHECK ("prism_sets"."corner" between 0 and 3);