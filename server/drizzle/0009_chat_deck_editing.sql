CREATE TABLE "chat_access" (
	"owner" text PRIMARY KEY NOT NULL,
	"deck_editing" boolean DEFAULT false NOT NULL,
	"new_decks" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "deck_chat" (
	"deck_id" text PRIMARY KEY NOT NULL,
	"owner" text NOT NULL,
	"editable" boolean DEFAULT false NOT NULL,
	"made_by_chat" boolean DEFAULT false NOT NULL,
	"rules" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "deck_chat_changes" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"owner" text NOT NULL,
	"deck_id" text NOT NULL,
	"summary" text NOT NULL,
	"made_by" text DEFAULT '' NOT NULL,
	"before" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deck_chat_changes_summary_length" CHECK (char_length("deck_chat_changes"."summary") between 1 and 300)
);
--> statement-breakpoint
ALTER TABLE "chat_access" ADD CONSTRAINT "chat_access_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deck_chat" ADD CONSTRAINT "deck_chat_deck_id_decks_id_fk" FOREIGN KEY ("deck_id") REFERENCES "public"."decks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deck_chat" ADD CONSTRAINT "deck_chat_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deck_chat_changes" ADD CONSTRAINT "deck_chat_changes_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deck_chat_changes" ADD CONSTRAINT "deck_chat_changes_deck_id_decks_id_fk" FOREIGN KEY ("deck_id") REFERENCES "public"."decks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "deck_chat_owner" ON "deck_chat" USING btree ("owner");--> statement-breakpoint
CREATE INDEX "deck_chat_changes_deck" ON "deck_chat_changes" USING btree ("deck_id","created_at");