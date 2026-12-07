-- Switch on "pgvector", the database add-on that stores lists of numbers and finds the closest ones.
-- (This is what makes the database our "vector store". It must come before the table that uses it.)
CREATE EXTENSION IF NOT EXISTS vector;--> statement-breakpoint
CREATE TABLE "help_chunks" (
	"id" text PRIMARY KEY NOT NULL,
	"topic" text NOT NULL,
	"section" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"fingerprint" text NOT NULL,
	"embedding" vector(384) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "help_search_state" (
	"id" text PRIMARY KEY NOT NULL,
	"checked_at" timestamp with time zone NOT NULL
);
