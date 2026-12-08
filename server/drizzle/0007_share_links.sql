CREATE TABLE "shares" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"owner" text NOT NULL,
	"token" text NOT NULL,
	"binder_id" text,
	"list_id" text,
	"deck_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shares_one_thing" CHECK (num_nonnulls("shares"."binder_id", "shares"."list_id", "shares"."deck_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "shares" ADD CONSTRAINT "shares_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shares" ADD CONSTRAINT "shares_binder_id_binders_id_fk" FOREIGN KEY ("binder_id") REFERENCES "public"."binders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shares" ADD CONSTRAINT "shares_list_id_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shares" ADD CONSTRAINT "shares_deck_id_decks_id_fk" FOREIGN KEY ("deck_id") REFERENCES "public"."decks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "shares_token_unique" ON "shares" USING btree ("token");--> statement-breakpoint
CREATE UNIQUE INDEX "shares_binder_unique" ON "shares" USING btree ("binder_id");--> statement-breakpoint
CREATE UNIQUE INDEX "shares_list_unique" ON "shares" USING btree ("list_id");--> statement-breakpoint
CREATE UNIQUE INDEX "shares_deck_unique" ON "shares" USING btree ("deck_id");--> statement-breakpoint
CREATE INDEX "shares_owner" ON "shares" USING btree ("owner");