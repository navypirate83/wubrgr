# Moving WUBRG'r from MongoDB to PostgreSQL: a step-by-step walkthrough

Written 2026-12-04 for someone doing this for the first time. Nothing here
has been started. Read docs/database-choice.md for WHY; this note is HOW.

## The big picture in plain words

- Today the server (the Express program on Render) keeps everything in
  MongoDB Atlas: accounts, binders, cards, lists, decks, settings, and the
  scanner training photos.
- After the move the same server keeps it all in PostgreSQL (hosted on
  Neon). The app on the website and the phone does not change: it talks to
  the same addresses (api.navypirate83.com) and gets the same answers.
- A database is just a program that stores your data. "Moving" means three
  things: (1) build the new empty database with the right tables, (2)
  rewrite the server code that talks to it, (3) copy the real data across
  and switch the server over.

Nobody using the app should notice, and you are the only full-time user
right now, so the risk of the switch is small.

## Two safety rules for the whole job

1. **All the work happens on a separate git branch called `postgres`.**
   The main branch deploys to Render on every push, so building on main
   would put half-finished code on your live server. The branch is only
   merged at the very end.
2. **MongoDB stays untouched until the new database is proven.** It is the
   safety copy. We only turn it off weeks later.

## Words you will meet

- **Table:** like a spreadsheet tab. One for users, one for binders, one
  for cards...
- **Row:** one line in a table (one card).
- **Foreign key:** a column that says "this card belongs to binder 17". The
  database refuses a card pointing at a binder that doesn't exist, and can
  delete a person's cards automatically when the person is deleted.
- **Transaction:** a group of changes that either ALL happen or NONE do
  (this is what fixes the "half-finished move empties a list" bug).
- **Migration:** a saved instruction that creates or changes tables. They
  are kept in git so the database can always be rebuilt.
- **Connection string:** the secret address plus password of a database.
  Treated like a password: it goes in the server's .env file and in
  Render's settings, never in git and never in chat.
- **ORM (Prisma):** a library that lets the server code say "find this
  user's binders" without writing raw database language by hand.

## Decisions made (2026-12-04)

1. Library: **Drizzle**.
2. Host: **Neon** (free plan).
3. Training photos: **Cloudflare R2 file storage**, done as its own step after the main move (Step 8 below), so the big move stays small.
4. The old MongoDB data is kept read-only for **2 weeks** after the switch.

## The steps

### Step 0: decisions (we make these together first, nothing is built)

1. **Library:** Prisma (recommended: its table description reads like plain
   English, and it writes the migrations for you) or Drizzle.
2. **Host:** Neon free plan (recommended; sleeps when idle, which is why the
   10-minute timer must go) or Supabase.
3. **Scanner training photos:** these live in MongoDB now. Options: (a)
   move them to Cloudflare R2 file storage in the same job, or (b) leave
   them in MongoDB for now and move them as a separate later step. (b) means
   the free Atlas database stays alive, but the main move is smaller and
   safer. Recommended: (b), then (a) afterwards.
4. **How long the old data stays:** recommended at least a month read-only.

### Step 1: you make the new database (about 15 minutes, no code)

I will walk you through each screen when you get here.

1. Make a free account at neon.tech.
2. Create a project named `wubgr`, choose the region closest to your Render
   server (this keeps it fast), Postgres version 17.
3. Neon gives you a **connection string** (starts with `postgresql://`).
   You put it in the file `server/.env` as a new line
   `DATABASE_URL=...`. I will tell you exactly where. You do not paste it
   to me.
4. Make a second database (a "branch" in Neon) called `test`, with its own
   string, as `TEST_DATABASE_URL`. The tests wipe their database, so they
   must never point at real data.

### Step 2: I design the tables (you review, nothing is created yet)

From docs/data-model.md I write the Prisma description of every table
(users, binders, cards, lists, list cards, decks, deck cards, PRISM sets,
refresh tokens, password resets, login tries, deleted logins, Scryfall
cache, settings). I show it to you in plain English first: what each table
holds and how they link. You say yes or ask questions. The rules that fall
out of it:
- deleting an account removes everything linked to it in one rule;
- a card must belong to a binder, list or deck that exists;
- counts (copies, 999 max) are checked by the database as well as the code.

### Step 3: build the new tables (small, safe)

I run the first migration against your Neon database. You can then look at
the empty tables on Neon's website. Nothing else changes.

### Step 4: rewrite the server's data code, one piece at a time

There are 13 model files and 12 route files that talk to MongoDB. I do them
in this order, running the tests after each, and showing you what changed:

1. Connection and the test setup (tests use the `test` database).
2. Accounts: sign up, log in, tokens, password reset, delete account.
3. Settings.
4. Binders and cards (the biggest piece).
5. Lists, then decks.
6. Usage / storage limit, admin, Scryfall cache.
7. PRISM and the import routes.

At each piece: the old Mongo tests are rewritten for Postgres and must pass.
The training photos and AI files (GridFS) are not touched here (Step 0,
option b).

### Step 5: the copy script (practice first)

A one-time script reads every account from MongoDB and writes it into
Postgres, then counts both sides and checks they match (same number of
accounts, binders, cards, copies per account). I run it first against the
`test` database as many times as needed. Only when the counts match
perfectly does it run against the real Neon database.

### Step 6: the switch (planned, with you present)

Status 2026-12-04: Steps 1 to 5 are done on the `postgres` branch (tables, rewritten server code, copy script).
The real Neon database is still EMPTY (the tables have only been built in the test copy). Nothing live has changed.

Switch-day checklist, in this order. Plan about 30 minutes, with you at your computer or phone and not using the app
from step 4 until step 7 finishes (anything saved in that window would only reach the old database).
1. (me) Run the whole test suite on the branch one last time.
2. (me) Build the tables in the REAL Neon database: `MIGRATE_TARGET=real npx drizzle-kit migrate` (from the server folder).
3. (you) In Render, open the server, then Environment, and add `DATABASE_URL` with the same value as the `DATABASE_URL`
   line in your server/.env (copied by you; it never goes through chat). Keep `MONGODB_URI` and everything else.
   Render redeploys the old code when settings change; that is harmless.
4. (me) The final copy: `node scripts/copy-mongo-to-postgres.mjs --target real --yes`. It must say every count matches.
5. (me) Merge the `postgres` branch into `main`. Render builds and starts the new server (a few minutes). The website
   needs no change: it talks to the same addresses.
6. (you and me) Check, once Render says "Live": log in on the website, open the shelf, a binder, a list, a deck, Settings
   (storage bar) and the Admin page; add one card and see it saved. Then on your phone.
7. Tell me it works. If anything is wrong: in Render, press "Rollback" to the previous deploy. The old server uses
   MongoDB, which still holds everything up to step 4.

After the switch, MongoDB is only used for the scanner photos and AI files. It stays untouched as the safety copy for
2 weeks (Step 7 below), then the MongoDB code is removed.

### Step 7: tidy up (days or weeks later)

- Remove the 10-minute Scryfall tidy-up clock so Neon can sleep.
- After 2 weeks of calm: remove the Mongo code and library from the server,
  keep Atlas only if the training photos still live there.
- Stage 3 pieces that go with it: save the Google Drive notes in
  docs/googledrive.md, then delete the Drive code.
- Update docs/data-model.md, docs/api.md and the diagrams.
- Then the one Android build.

### Step 8: the training photos move to Cloudflare R2 (DONE 2026-12-05)

Done: the 67 photos and 5 AI files were copied to two private R2 buckets (wubrgr-training, wubrgr-ai) and each was
downloaded back and checked. The photo records are in the Postgres table training_photos. The server (routes/training.js,
aiFiles.js) and the nightly photo download use R2; the five R2_* settings live in Render. MongoDB is no longer used by the
server and stays untouched until 2026-12-18. The 03:00 nightly download still uses the Cloudflare sign-in (wrangler) on the
owner's computer. The text below is the plan as it was written before the move.

Own small job after the switch: set up an R2 bucket, change server/routes/training.js and aiFiles.js to store files there (the database keeps only the file name and details), copy the existing photos across, check the count, then Atlas can be shut down for good.

Where the files go (checked 2026-12-04): Neon's own Object Storage and Cloudflare R2 both speak the same
"S3" language, so the server code is the same for either. Sizes today: the AI files are about 42 MB in all
(model 24 MB, art vectors 15 MB, ids 2 MB, projection 0.8 MB), and a training photo is about 90 KB (53 so far,
about 5 MB). Neon's free plan gives Object Storage 5 GB per project, BUT its download allowance (5 GB a month)
is shared with the database itself, and going over it suspends the database until the next month. Every phone
that downloads the 42 MB AI model uses part of it, so about 100 downloads would use it all. R2 keeps files and
database separate (R2's free amount and no-charge downloads must be re-checked on Cloudflare's own pages when we
get here). Recommendation: R2 for the AI files; the training photos could go either way.

## What I need from you, in order

1. Answers to the four decisions in Step 0.
2. Time for Step 1 (the Neon account) when you are ready; I will talk you
   through it.
3. A yes on the table design in Step 2.
4. Your attention at the switch in Step 6.

Everything else I do, one piece at a time, showing you the code first.
