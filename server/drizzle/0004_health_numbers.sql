CREATE TABLE "recent_errors" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"route" text NOT NULL,
	"message" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "request_stats" (
	"hour" timestamp with time zone NOT NULL,
	"route" text NOT NULL,
	"requests" integer DEFAULT 0 NOT NULL,
	"errors" integer DEFAULT 0 NOT NULL,
	"total_ms" bigint DEFAULT 0 NOT NULL,
	"speed_under_25" integer DEFAULT 0 NOT NULL,
	"speed_under_50" integer DEFAULT 0 NOT NULL,
	"speed_under_100" integer DEFAULT 0 NOT NULL,
	"speed_under_200" integer DEFAULT 0 NOT NULL,
	"speed_under_400" integer DEFAULT 0 NOT NULL,
	"speed_under_800" integer DEFAULT 0 NOT NULL,
	"speed_under_1600" integer DEFAULT 0 NOT NULL,
	"speed_slower" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "request_stats_hour_route_pk" PRIMARY KEY("hour","route")
);
--> statement-breakpoint
CREATE INDEX "recent_errors_at" ON "recent_errors" USING btree ("at");