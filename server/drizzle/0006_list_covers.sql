ALTER TABLE "lists" ADD COLUMN "name_layout" text DEFAULT 'front' NOT NULL;--> statement-breakpoint
ALTER TABLE "lists" ADD COLUMN "color" text;--> statement-breakpoint
ALTER TABLE "lists" ADD COLUMN "cover" text DEFAULT 'black' NOT NULL;--> statement-breakpoint
ALTER TABLE "lists" ADD CONSTRAINT "lists_name_layout" CHECK ("lists"."name_layout" in ('front', 'spine'));