CREATE TABLE "binder_cards" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"owner" text NOT NULL,
	"binder_id" text NOT NULL,
	"page" integer NOT NULL,
	"pocket" integer NOT NULL,
	"name" text NOT NULL,
	"set" text DEFAULT '' NOT NULL,
	"number" text DEFAULT '' NOT NULL,
	"face" integer DEFAULT 0 NOT NULL,
	"image" text NOT NULL,
	"lang" text DEFAULT 'en' NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"foil" boolean DEFAULT false NOT NULL,
	"added" timestamp with time zone,
	"extra" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "binder_cards_page" CHECK ("binder_cards"."page" >= 1),
	CONSTRAINT "binder_cards_pocket" CHECK ("binder_cards"."pocket" >= 1),
	CONSTRAINT "binder_cards_name_length" CHECK (char_length("binder_cards"."name") between 1 and 200),
	CONSTRAINT "binder_cards_set_length" CHECK (char_length("binder_cards"."set") <= 10),
	CONSTRAINT "binder_cards_number_length" CHECK (char_length("binder_cards"."number") <= 20),
	CONSTRAINT "binder_cards_face" CHECK ("binder_cards"."face" in (0, 1)),
	CONSTRAINT "binder_cards_image_https" CHECK ("binder_cards"."image" like 'https://%' and char_length("binder_cards"."image") <= 500),
	CONSTRAINT "binder_cards_count" CHECK ("binder_cards"."count" between 1 and 999)
);
--> statement-breakpoint
CREATE TABLE "binders" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"owner" text NOT NULL,
	"name" text NOT NULL,
	"name_layout" text DEFAULT 'front' NOT NULL,
	"color" text,
	"cover" text DEFAULT 'black' NOT NULL,
	"pages" integer DEFAULT 10 NOT NULL,
	"page_layout" text DEFAULT '4x4' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "binders_name_length" CHECK (char_length("binders"."name") between 1 and 60),
	CONSTRAINT "binders_name_layout" CHECK ("binders"."name_layout" in ('front', 'spine')),
	CONSTRAINT "binders_pages" CHECK ("binders"."pages" between 1 and 100000),
	CONSTRAINT "binders_page_layout" CHECK ("binders"."page_layout" ~ '^[0-9]{1,2}x[0-9]{1,2}$')
);
--> statement-breakpoint
CREATE TABLE "deck_cards" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"owner" text NOT NULL,
	"deck_id" text NOT NULL,
	"position" integer NOT NULL,
	"mana_cost" text DEFAULT '' NOT NULL,
	"type_line" text DEFAULT '' NOT NULL,
	"zone" text,
	"slot" integer,
	"name" text NOT NULL,
	"set" text DEFAULT '' NOT NULL,
	"number" text DEFAULT '' NOT NULL,
	"face" integer DEFAULT 0 NOT NULL,
	"image" text NOT NULL,
	"lang" text DEFAULT 'en' NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"foil" boolean DEFAULT false NOT NULL,
	"added" timestamp with time zone,
	"extra" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deck_cards_position" CHECK ("deck_cards"."position" >= 0),
	CONSTRAINT "deck_cards_zone" CHECK ("deck_cards"."zone" is null or "deck_cards"."zone" in ('side', 'command', 'maybe')),
	CONSTRAINT "deck_cards_slot" CHECK ("deck_cards"."slot" is null or "deck_cards"."slot" in (0, 1)),
	CONSTRAINT "deck_cards_mana_cost_length" CHECK (char_length("deck_cards"."mana_cost") <= 100),
	CONSTRAINT "deck_cards_type_line_length" CHECK (char_length("deck_cards"."type_line") <= 200),
	CONSTRAINT "deck_cards_name_length" CHECK (char_length("deck_cards"."name") between 1 and 200),
	CONSTRAINT "deck_cards_set_length" CHECK (char_length("deck_cards"."set") <= 10),
	CONSTRAINT "deck_cards_number_length" CHECK (char_length("deck_cards"."number") <= 20),
	CONSTRAINT "deck_cards_face" CHECK ("deck_cards"."face" in (0, 1)),
	CONSTRAINT "deck_cards_image_https" CHECK ("deck_cards"."image" like 'https://%' and char_length("deck_cards"."image") <= 500),
	CONSTRAINT "deck_cards_count" CHECK ("deck_cards"."count" between 1 and 999)
);
--> statement-breakpoint
CREATE TABLE "decks" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"owner" text NOT NULL,
	"name" text NOT NULL,
	"format" text DEFAULT 'commander' NOT NULL,
	"bracket" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "decks_name_length" CHECK (char_length("decks"."name") between 1 and 100),
	CONSTRAINT "decks_bracket" CHECK ("decks"."bracket" is null or "decks"."bracket" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "deleted_logins" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "list_cards" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"owner" text NOT NULL,
	"list_id" text NOT NULL,
	"position" integer NOT NULL,
	"mana_cost" text DEFAULT '' NOT NULL,
	"type_line" text DEFAULT '' NOT NULL,
	"name" text NOT NULL,
	"set" text DEFAULT '' NOT NULL,
	"number" text DEFAULT '' NOT NULL,
	"face" integer DEFAULT 0 NOT NULL,
	"image" text NOT NULL,
	"lang" text DEFAULT 'en' NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"foil" boolean DEFAULT false NOT NULL,
	"added" timestamp with time zone,
	"extra" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "list_cards_position" CHECK ("list_cards"."position" >= 0),
	CONSTRAINT "list_cards_mana_cost_length" CHECK (char_length("list_cards"."mana_cost") <= 100),
	CONSTRAINT "list_cards_type_line_length" CHECK (char_length("list_cards"."type_line") <= 200),
	CONSTRAINT "list_cards_name_length" CHECK (char_length("list_cards"."name") between 1 and 200),
	CONSTRAINT "list_cards_set_length" CHECK (char_length("list_cards"."set") <= 10),
	CONSTRAINT "list_cards_number_length" CHECK (char_length("list_cards"."number") <= 20),
	CONSTRAINT "list_cards_face" CHECK ("list_cards"."face" in (0, 1)),
	CONSTRAINT "list_cards_image_https" CHECK ("list_cards"."image" like 'https://%' and char_length("list_cards"."image") <= 500),
	CONSTRAINT "list_cards_count" CHECK ("list_cards"."count" between 1 and 999)
);
--> statement-breakpoint
CREATE TABLE "lists" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"owner" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lists_name_length" CHECK (char_length("lists"."name") between 1 and 100)
);
--> statement-breakpoint
CREATE TABLE "login_tries" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"key" text NOT NULL,
	"failed_logins" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"must_reset_password" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "password_resets" (
	"user_id" text PRIMARY KEY NOT NULL,
	"codes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prism_sets" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"owner" text NOT NULL,
	"client_id" text NOT NULL,
	"name" text NOT NULL,
	"corner" integer,
	"decks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pins" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"painted" jsonb,
	"scrape" jsonb,
	"names" jsonb,
	"edited_at" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prism_sets_name_length" CHECK (char_length("prism_sets"."name") between 1 and 60),
	CONSTRAINT "prism_sets_corner" CHECK ("prism_sets"."corner" is null or "prism_sets"."corner" between 0 and 3)
);
--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"user_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"family" text NOT NULL,
	"parent" text,
	"used_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scryfall_cache" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"data" jsonb NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"delete_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24) NOT NULL,
	"email" text NOT NULL,
	"name" text,
	"username" text NOT NULL,
	"password" text,
	"google_id" text,
	"roles" text[] DEFAULT '{}'::text[] NOT NULL,
	"failed_logins" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"must_reset_password" boolean DEFAULT false NOT NULL,
	"reset_emails_sent" integer DEFAULT 0 NOT NULL,
	"reset_emails_since" timestamp with time zone,
	"card_saves" integer DEFAULT 0 NOT NULL,
	"settings_saved_at" timestamp with time zone,
	"last_access_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_has_a_way_in" CHECK ("users"."password" is not null or "users"."google_id" is not null),
	CONSTRAINT "users_email_length" CHECK (char_length("users"."email") <= 254),
	CONSTRAINT "users_name_length" CHECK ("users"."name" is null or char_length("users"."name") <= 100),
	CONSTRAINT "users_roles_allowed" CHECK ("users"."roles" <@ array['prism','aiscan','trainer','admin']::text[])
);
--> statement-breakpoint
ALTER TABLE "binder_cards" ADD CONSTRAINT "binder_cards_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "binder_cards" ADD CONSTRAINT "binder_cards_binder_id_binders_id_fk" FOREIGN KEY ("binder_id") REFERENCES "public"."binders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "binders" ADD CONSTRAINT "binders_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deck_cards" ADD CONSTRAINT "deck_cards_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deck_cards" ADD CONSTRAINT "deck_cards_deck_id_decks_id_fk" FOREIGN KEY ("deck_id") REFERENCES "public"."decks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decks" ADD CONSTRAINT "decks_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "list_cards" ADD CONSTRAINT "list_cards_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "list_cards" ADD CONSTRAINT "list_cards_list_id_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lists" ADD CONSTRAINT "lists_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prism_sets" ADD CONSTRAINT "prism_sets_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "binder_cards_pocket_unique" ON "binder_cards" USING btree ("binder_id","page","pocket");--> statement-breakpoint
CREATE INDEX "binder_cards_owner_name" ON "binder_cards" USING btree ("owner","name");--> statement-breakpoint
CREATE UNIQUE INDEX "binders_owner_name_unique" ON "binders" USING btree ("owner",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "deck_cards_position_unique" ON "deck_cards" USING btree ("deck_id","position");--> statement-breakpoint
CREATE INDEX "deck_cards_owner" ON "deck_cards" USING btree ("owner");--> statement-breakpoint
CREATE UNIQUE INDEX "decks_owner_name_unique" ON "decks" USING btree ("owner",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "deleted_logins_hash_unique" ON "deleted_logins" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "deleted_logins_expires" ON "deleted_logins" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "list_cards_position_unique" ON "list_cards" USING btree ("list_id","position");--> statement-breakpoint
CREATE INDEX "list_cards_owner" ON "list_cards" USING btree ("owner");--> statement-breakpoint
CREATE UNIQUE INDEX "lists_owner_name_unique" ON "lists" USING btree ("owner",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "login_tries_key_unique" ON "login_tries" USING btree ("key");--> statement-breakpoint
CREATE INDEX "login_tries_expires" ON "login_tries" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "password_resets_expires" ON "password_resets" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "prism_sets_owner_client_unique" ON "prism_sets" USING btree ("owner","client_id");--> statement-breakpoint
CREATE UNIQUE INDEX "refresh_tokens_hash_unique" ON "refresh_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "refresh_tokens_user" ON "refresh_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_family" ON "refresh_tokens" USING btree ("family");--> statement-breakpoint
CREATE INDEX "refresh_tokens_expires" ON "refresh_tokens" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "scryfall_cache_key_unique" ON "scryfall_cache" USING btree ("key");--> statement-breakpoint
CREATE INDEX "scryfall_cache_delete" ON "scryfall_cache" USING btree ("delete_at");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_unique" ON "users" USING btree (lower("email"));--> statement-breakpoint
CREATE UNIQUE INDEX "users_username_unique" ON "users" USING btree (lower("username"));--> statement-breakpoint
CREATE UNIQUE INDEX "users_google_id_unique" ON "users" USING btree ("google_id") WHERE "users"."google_id" is not null;