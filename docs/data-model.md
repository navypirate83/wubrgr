# WUBRG'r data model

The server keeps its data in **PostgreSQL** (hosted on Neon), through Drizzle. The table definitions are in `server/db/schema.js`,
and the saved changes that build them are in `server/drizzle/`. This page is written from those definitions by
`server/scripts/make-data-model.mjs`, so it cannot disagree with the database.

Ids are text of 24 letters and digits, made by the database (accounts that came from the old MongoDB keep their old ids).
The scanner's training photos and AI model files are NOT in Postgres: they are kept as files in Cloudflare R2 (the photo records are in training_photos).

**Owner** marks the column that says who a row belongs to. Every route filters by the signed-in account, so a person can only read or change their own rows.
`login_tries`, `scryfall_cache`, `oauth_clients` and the AI files have no owner.

**Deleting.** Deleting an account deletes everything that belongs to it, in one step, because every table points at the account with "delete along with it". Deleting a binder, list or deck deletes that container's own cards only. Cards in a deck and cards in a binder are separate rows with no link between them, so removing one never touches the other.

## How the tables connect

```mermaid
erDiagram
  users ||--o{ binders : owns
  binders ||--o{ binder_cards : holds
  users ||--o{ lists : owns
  lists ||--o{ list_cards : holds
  users ||--o{ decks : owns
  decks ||--o{ deck_cards : holds
  users ||--o{ prism_sets : owns
  users ||--o| user_settings : "has one"
  users ||--o{ refresh_tokens : "stays signed in"
  users ||--o| password_resets : "reset codes"
  users ||--o| chat_access : "chat editing switches"
  decks ||--o| deck_chat : "chat settings"
  decks ||--o{ deck_chat_changes : "undo history"
  users ||--o{ chat_audit_log : "chat door activity"
  users ||--o{ oauth_grants : "allowed chat apps"
  oauth_clients ||--o{ oauth_grants : "is allowed by"
  oauth_grants ||--o{ oauth_tokens : "its tokens"
  oauth_clients ||--o{ oauth_codes : "sign-in codes"
```

## User

`users` · One account. Every "owner" link points here. The password is stored scrambled (bcrypt), never sent back; the account needs a password or a Google id; the rights (roles) can only be prism, aiscan, trainer or admin.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| email | text | yes |  |
| name | text | no |  |
| username | text | yes |  |
| password | text | no |  |
| google_id | text | no |  |
| roles | list of text | yes | empty |
| failed_logins | whole number | yes | 0 |
| locked_until | date and time | no |  |
| must_reset_password | true/false | yes | false |
| reset_emails_sent | whole number | yes | 0 |
| reset_emails_since | date and time | no |  |
| card_saves | whole number | yes | 0 |
| settings_saved_at | date and time | no |  |
| last_access_at | date and time | no |  |
| created_at | date and time | yes | the current time |
| updated_at | date and time | yes | the current time |

Rules the database enforces: `users_has_a_way_in`, `users_email_length`, `users_name_length`, `users_roles_allowed`, `users_email_unique`, `users_username_unique`, `users_google_id_unique`.

## Settings

`user_settings` · App settings that follow the account (theme, price store, sorts, cards across...), kept as one box of values. The server checks every value before saving; the box is only ever read and saved as a whole.

| Column | Type | Required | Default |
|---|---|---|---|
| user_id | link to users | yes |  |
| settings | box of values (JSON) | yes | empty |
| updated_at | date and time | yes | the current time |

## Binder

`binders` · One binder. Its cards are separate rows. A person cannot have two binders with the same name (capitals ignored).

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| owner | link to users | yes |  |
| name | text | yes |  |
| name_layout | text | yes | front |
| color | text | no |  |
| cover | text | yes | black |
| pages | whole number | yes | 10 |
| page_layout | text | yes | 4x4 |
| created_at | date and time | yes | the current time |
| updated_at | date and time | yes | the current time |

Rules the database enforces: `binders_name_length`, `binders_name_layout`, `binders_pages`, `binders_page_layout`, `binders_owner_name_unique`.

## Binder card

`binder_cards` · One card in a binder. Its page and pocket numbers only keep the cards in order. Deleting the binder deletes these.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| owner | link to users | yes |  |
| binder_id | link to binders | yes |  |
| page | whole number | yes |  |
| pocket | whole number | yes |  |
| name | text | yes |  |
| set | text | yes |  |
| number | text | yes |  |
| face | whole number | yes | 0 |
| image | text | yes |  |
| lang | text | yes | en |
| count | whole number | yes | 1 |
| foil | true/false | yes | false |
| added | date and time | no |  |
| extra | box of values (JSON) | no |  |
| created_at | date and time | yes | the current time |
| updated_at | date and time | yes | the current time |

Rules the database enforces: `binder_cards_page`, `binder_cards_pocket`, `binder_cards_name_length`, `binder_cards_set_length`, `binder_cards_number_length`, `binder_cards_face`, `binder_cards_image_https`, `binder_cards_lang_length`, `binder_cards_count`, `binder_cards_pocket_unique`.

## List

`lists` · A named list of cards, with how its notebook looks (cover color, symbol, where the name is written). Names are unique per owner (capitals ignored).

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| owner | link to users | yes |  |
| name | text | yes |  |
| name_layout | text | yes | front |
| color | text | no |  |
| cover | text | yes | black |
| created_at | date and time | yes | the current time |
| updated_at | date and time | yes | the current time |

Rules the database enforces: `lists_name_length`, `lists_name_layout`, `lists_owner_name_unique`.

## List card

`list_cards` · One card on a list, in order (position 0, 1, 2...). Deleting the list deletes these.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| owner | link to users | yes |  |
| list_id | link to lists | yes |  |
| position | whole number | yes |  |
| mana_cost | text | yes |  |
| type_line | text | yes |  |
| name | text | yes |  |
| set | text | yes |  |
| number | text | yes |  |
| face | whole number | yes | 0 |
| image | text | yes |  |
| lang | text | yes | en |
| count | whole number | yes | 1 |
| foil | true/false | yes | false |
| added | date and time | no |  |
| extra | box of values (JSON) | no |  |
| created_at | date and time | yes | the current time |
| updated_at | date and time | yes | the current time |

Rules the database enforces: `list_cards_position`, `list_cards_mana_cost_length`, `list_cards_type_line_length`, `list_cards_name_length`, `list_cards_set_length`, `list_cards_number_length`, `list_cards_face`, `list_cards_image_https`, `list_cards_lang_length`, `list_cards_count`, `list_cards_position_unique`.

## Deck

`decks` · A deck in one format (the server checks it against the 16 formats). Names are unique per owner.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| owner | link to users | yes |  |
| name | text | yes |  |
| format | text | yes | commander |
| bracket | whole number | no |  |
| created_at | date and time | yes | the current time |
| updated_at | date and time | yes | the current time |

Rules the database enforces: `decks_name_length`, `decks_bracket`, `decks_owner_name_unique`.

## Deck card

`deck_cards` · One card in a deck. It has NO link to the binder cards: "do I own it" is worked out by counting, never stored. Deleting the deck deletes these.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| owner | link to users | yes |  |
| deck_id | link to decks | yes |  |
| position | whole number | yes |  |
| mana_cost | text | yes |  |
| type_line | text | yes |  |
| zone | text | no |  |
| slot | whole number | no |  |
| name | text | yes |  |
| set | text | yes |  |
| number | text | yes |  |
| face | whole number | yes | 0 |
| image | text | yes |  |
| lang | text | yes | en |
| count | whole number | yes | 1 |
| foil | true/false | yes | false |
| added | date and time | no |  |
| extra | box of values (JSON) | no |  |
| created_at | date and time | yes | the current time |
| updated_at | date and time | yes | the current time |

Rules the database enforces: `deck_cards_position`, `deck_cards_zone`, `deck_cards_slot`, `deck_cards_mana_cost_length`, `deck_cards_type_line_length`, `deck_cards_name_length`, `deck_cards_set_length`, `deck_cards_number_length`, `deck_cards_face`, `deck_cards_image_https`, `deck_cards_lang_length`, `deck_cards_count`, `deck_cards_position_unique`.

## Share link

`shares` · One row while a binder, list or deck is shared by QR code. The token is the secret part of the link. It points at exactly one of the three and goes when that is deleted or sharing stops.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| owner | link to users | yes |  |
| token | text | yes |  |
| binder_id | link to binders | no |  |
| list_id | link to lists | no |  |
| deck_id | link to decks | no |  |
| created_at | date and time | yes | the current time |

Rules the database enforces: `shares_one_thing`, `shares_token_unique`, `shares_binder_unique`, `shares_list_unique`, `shares_deck_unique`.

## Chat app (sign-in)

`oauth_clients` · A chat app (like Claude) that has introduced itself so it can ask people to connect: its name and the web addresses it may send people back to. Shared, no owner. It is kept even after every connection to it is cut off: only expired codes and tokens are cleaned up.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes |  |
| name | text | yes |  |
| redirect_uris | box of values (JSON) | yes |  |
| created_at | date and time | yes | the current time |

## Chat sign-in code

`oauth_codes` · The short-lived, single-use code handed back to a chat app after the person says yes on our own page. The app swaps it for tokens. Only a fingerprint of the code is kept, and it goes when the account does.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| code_hash | text | yes |  |
| owner | link to users | yes |  |
| client_id | link to oauth_clients | yes |  |
| redirect_uri | text | yes |  |
| code_challenge | text | yes |  |
| resource | text | yes |  |
| used_at | date and time | no |  |
| expires_at | date and time | yes |  |
| created_at | date and time | yes | the current time |

Rules the database enforces: `oauth_codes_hash_unique`.

## Chat connection

`oauth_grants` · One row per connection a person has allowed (a chat app and the address it may use). This is the list in Settings, Chat Assistants; deleting a row disconnects the app at once. It goes when the account does.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| owner | link to users | yes |  |
| client_id | link to oauth_clients | yes |  |
| resource | text | yes |  |
| created_at | date and time | yes | the current time |

## Chat connection tokens

`oauth_tokens` · The two tokens of a connection: a short-lived one that opens the chat door and a longer one that is swapped for a new pair. Only fingerprints are kept, never the token itself. They go when their connection does.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| grant_id | link to oauth_grants | yes |  |
| kind | text | yes |  |
| token_hash | text | yes |  |
| used_at | date and time | no |  |
| expires_at | date and time | yes |  |
| created_at | date and time | yes | the current time |

Rules the database enforces: `oauth_tokens_kind`, `oauth_tokens_hash_unique`.

## Chat editing switches

`chat_access` · One row per account that has ever flipped them: may a chat assistant change decks at all (off until the person turns it on), and may it make new decks. Only the app can write here; a chat assistant has no way to.

| Column | Type | Required | Default |
|---|---|---|---|
| owner | link to users | yes |  |
| deck_editing | true/false | yes | false |
| new_decks | true/false | yes | true |
| updated_at | date and time | yes | the current time |

## Deck chat settings

`deck_chat` · One row per deck with something to remember: may a chat assistant change THIS deck, was it made by one, and its rules for chat (which cards may be added, and a budget). Deleting the deck deletes it.

| Column | Type | Required | Default |
|---|---|---|---|
| deck_id | link to decks | yes |  |
| owner | link to users | yes |  |
| editable | true/false | yes | false |
| made_by_chat | true/false | yes | false |
| rules | box of values (JSON) | yes | empty |
| updated_at | date and time | yes | the current time |

## Deck changes from chat

`deck_chat_changes` · The newest 10 changes a chat assistant made to a deck or its rules for chat, each with what was there just before (the deck's cards, or the old rules), so the person can undo it. Deleting the deck deletes these.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| owner | link to users | yes |  |
| deck_id | link to decks | yes |  |
| summary | text | yes |  |
| made_by | text | yes |  |
| before | box of values (JSON) | yes |  |
| created_at | date and time | yes | the current time |

Rules the database enforces: `deck_chat_changes_summary_length`.

## Gatekeeper run

`gatekeeper_runs` · What the photo Gatekeeper on the owner's computer found in one run: which saved scan photos are recorded as the right card, which are wrong and what the real card is, and whether the owner has approved them. Only results are sent, never photos. It belongs to no account, only admins can read it, and only the newest 30 runs are kept.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| name | text | yes |  |
| ran_at | date and time | yes |  |
| ok | true/false | yes | true |
| problems | box of values (JSON) | yes | empty |
| items | box of values (JSON) | yes | empty |
| approved | true/false | yes | false |
| streak | whole number | yes | 0 |
| uploaded_at | date and time | yes | the current time |

## Chat door activity log

`chat_audit_log` · One line for every tool call a chat assistant makes at the chat door (a look, a change, or a refusal, including asking for an ability that does not exist) and for every undo: when, who, what was asked for, the deck it touched (by name, copied in), what happened and the result. It is only ever added to (Undo never removes a line, unlike the undo history above). Lines older than a year are deleted. Deleting a deck keeps its lines; deleting the account deletes them.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| owner | link to users | yes |  |
| made_by | text | yes |  |
| ability | text | yes |  |
| deck_name | text | yes |  |
| what | text | yes |  |
| result | text | yes |  |
| created_at | date and time | yes | the current time |

Rules the database enforces: `chat_audit_log_result`, `chat_audit_log_what_length`.

## PRISM set

`prism_sets` · Commander decks that share physical cards. The app saves a whole set at a time (the newest copy wins), so decks, pins and marks live in boxes inside the row.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| owner | link to users | yes |  |
| client_id | text | yes |  |
| name | text | yes |  |
| corner | whole number | yes | 0 |
| decks | box of values (JSON) | yes | empty |
| pins | box of values (JSON) | yes | empty |
| painted | box of values (JSON) | yes | empty |
| scrape | box of values (JSON) | yes | empty |
| names | box of values (JSON) | yes | empty |
| edited_at | whole number | yes |  |
| created_at | date and time | yes | the current time |
| updated_at | date and time | yes | the current time |

Rules the database enforces: `prism_sets_name_length`, `prism_sets_corner`, `prism_sets_client_id_length`, `prism_sets_edited_at`, `prism_sets_owner_client_unique`.

## Refresh token

`refresh_tokens` · "Stay signed in". Only a fingerprint of the token is kept. Expired rows are cleared when someone signs in (no timer).

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| user_id | link to users | yes |  |
| token_hash | text | yes |  |
| family | text | yes |  |
| parent | text | no |  |
| used_at | date and time | no |  |
| cancelled_at | date and time | no |  |
| expires_at | date and time | yes |  |
| created_at | date and time | yes | the current time |
| updated_at | date and time | yes | the current time |

Rules the database enforces: `refresh_tokens_hash_unique`.

## Deleted login

`deleted_logins` · When an account is deleted, the fingerprints of its logins are kept (and nothing else: no name, email or account id) so a device still holding one is told "This account was deleted".

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| token_hash | text | yes |  |
| expires_at | date and time | yes |  |
| created_at | date and time | yes | the current time |
| updated_at | date and time | yes | the current time |

Rules the database enforces: `deleted_logins_hash_unique`.

## Password reset

`password_resets` · Emailed reset codes: one row per account, up to 5 codes at once (each a fingerprint and an end time).

| Column | Type | Required | Default |
|---|---|---|---|
| user_id | link to users | yes |  |
| codes | box of values (JSON) | yes | empty |
| expires_at | date and time | yes |  |
| created_at | date and time | yes | the current time |
| updated_at | date and time | yes | the current time |

## Login try

`login_tries` · Wrong passwords typed for names with no account, so a made-up name is paused exactly like a real one. No owner.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| key | text | yes |  |
| failed_logins | whole number | yes | 0 |
| locked_until | date and time | no |  |
| must_reset_password | true/false | yes | false |
| expires_at | date and time | yes |  |
| created_at | date and time | yes | the current time |
| updated_at | date and time | yes | the current time |

Rules the database enforces: `login_tries_key_unique`.

## Scryfall cache

`scryfall_cache` · Saved answers from Scryfall, shared by everyone. No owner.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| key | text | yes |  |
| kind | text | yes |  |
| data | box of values (JSON) | yes |  |
| fetched_at | date and time | yes |  |
| expires_at | date and time | yes |  |
| delete_at | date and time | yes |  |

Rules the database enforces: `scryfall_cache_key_unique`.

## Scanner training photos

`training_photos` · The record of each photo sent by a trainer account (what the scanner said, what the card turned out to be, why it was kept). The picture itself is a file in Cloudflare R2. Kept when the account is deleted: the owner just becomes empty.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| owner | link to users | no |  |
| scan_id | text | yes |  |
| reason | text | yes |  |
| status | text | yes |  |
| said | box of values (JSON) | no |  |
| final | box of values (JSON) | no |  |
| reading | box of values (JSON) | yes | empty |
| card | box of values (JSON) | no |  |
| timings | box of values (JSON) | yes | empty |
| width | double precision | no |  |
| height | double precision | no |  |
| taken_at | double precision | no |  |
| object_key | text | yes |  |
| bytes | whole number | yes |  |
| saved_at | date and time | yes | the current time |

Rules the database enforces: `training_photos_reason`, `training_photos_bytes`, `training_photos_scan_unique`, `training_photos_key_unique`.

## Health numbers

`request_stats` · For the admin Health page: one row per route per hour, counting requests, failures, total time and how many fell in each speed group. Counts only: no owner, no person, no request contents. Rows older than 30 days are deleted.

| Column | Type | Required | Default |
|---|---|---|---|
| hour | date and time | yes |  |
| route | text | yes |  |
| requests | whole number | yes | 0 |
| errors | whole number | yes | 0 |
| total_ms | whole number | yes | 0 |
| speed_under_25 | whole number | yes | 0 |
| speed_under_50 | whole number | yes | 0 |
| speed_under_100 | whole number | yes | 0 |
| speed_under_200 | whole number | yes | 0 |
| speed_under_400 | whole number | yes | 0 |
| speed_under_800 | whole number | yes | 0 |
| speed_under_1600 | whole number | yes | 0 |
| speed_slower | whole number | yes | 0 |

## Recent errors

`recent_errors` · For the admin Health page: the newest 200 failed requests (time, route, and a cleaned message with no emails or typed values). No owner. Rows older than 30 days are deleted.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes | made by the database |
| at | date and time | yes | the current time |
| route | text | yes |  |
| message | text | yes |  |

## Searchable Help

`help_chunks` · The vector store for "Ask the Help": each row is a chunk of the Help text with the 384 numbers that stand for its meaning. Kept up to date once a day at midnight UTC. No owner: it is the same instructions for everybody (PRISM and Admin topics are only searched for people with those rights).

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes |  |
| topic | text | yes |  |
| section | text | yes |  |
| title | text | yes |  |
| body | text | yes |  |
| fingerprint | text | yes |  |
| embedding | vector(384) | yes |  |
| updated_at | date and time | yes | the current time |

## Help search check

`help_search_state` · One row remembering when the daily Help check last ran.

| Column | Type | Required | Default |
|---|---|---|---|
| id | text | yes |  |
| checked_at | date and time | yes |  |
