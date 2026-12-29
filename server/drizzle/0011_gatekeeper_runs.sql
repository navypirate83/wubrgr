CREATE TABLE "gatekeeper_runs" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"name" text NOT NULL,
	"ran_at" timestamp with time zone NOT NULL,
	"ok" boolean DEFAULT true NOT NULL,
	"problems" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"approved" boolean DEFAULT false NOT NULL,
	"streak" integer DEFAULT 0 NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gatekeeper_runs_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE INDEX "gatekeeper_runs_ran_at" ON "gatekeeper_runs" USING btree ("ran_at");