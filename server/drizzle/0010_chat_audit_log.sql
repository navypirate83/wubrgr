CREATE TABLE "chat_audit_log" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"owner" text NOT NULL,
	"made_by" text DEFAULT '' NOT NULL,
	"ability" text NOT NULL,
	"deck_name" text DEFAULT '' NOT NULL,
	"what" text NOT NULL,
	"result" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chat_audit_log_result" CHECK ("chat_audit_log"."result" in ('looked', 'changed', 'refused', 'undone')),
	CONSTRAINT "chat_audit_log_what_length" CHECK (char_length("chat_audit_log"."what") between 1 and 300)
);
--> statement-breakpoint
ALTER TABLE "chat_audit_log" ADD CONSTRAINT "chat_audit_log_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chat_audit_log_owner" ON "chat_audit_log" USING btree ("owner","created_at");