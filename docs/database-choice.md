# Which database should WUBRG'r use? (MongoDB or PostgreSQL)

Written 2026-12-02. This is a research note for the class requirement to
"do full research, find the best choice and be deliberate about it". It
is a recommendation, not a change: nothing in the app has been changed.

## The short answer

PostgreSQL (a SQL database) fits this app's data better than MongoDB, and
the move is worth doing, but at the **data rework (stage 3)**, not now.
The Express server can stay. Swapping the whole server is not needed.

## What the app's data looks like

- A person owns binders, lists and decks. Binders, lists and decks hold
  cards. Every card points at a person and a container (see
  data-model.md). That is a web of links between records, which is what
  SQL databases are built for.
- The rules the owner decided depend on counting: "how many copies do I
  own", "is this card in a deck", "decks never reserve cards". Those are
  questions SQL answers in one step.
- The worst bugs found in the feature review were half-finished changes
  (a partial move that empties a list). Those are exactly what database
  transactions protect against.
- Deleting an account must remove everything linked to it. In SQL one
  rule ("delete the person and everything that points at them") does it.
  In MongoDB the code must remember every place (this is how the training
  photos were missed).

## Options compared

| | Stay on MongoDB | Move to PostgreSQL, keep the Express server (recommended) | Replace the server too (e.g. an all-in-one service) |
|---|---|---|---|
| Fits linked data | Weakly: links are not checked by the database | Strongly: links and types are enforced | Strongly |
| Changes that must fully happen or not at all | Possible (transactions) but fiddly | Standard and simple | Standard |
| Work needed | None | Rewrite the data layer, convert existing users' data | Rewrite almost everything, including login |
| Risk | Lowest | Medium, and done once at stage 3 | Highest |
| Cost today | Free tier, 512 MB | Free tiers exist (below) | Free tiers exist |
| Class rubric | Allowed | Allowed (MongoDB is not required) | Allowed |

## What I found about hosting (check each company's own page first)

These numbers come from third-party comparison articles written in 2026
and some disagree with each other, so treat them as a guide only.

- **Neon:** free plan, no time limit, reported at 1 GB per project (some
  sources say 0.5 GB), compute pauses at a monthly limit but data is not
  deleted.
- **Supabase:** free plan, 500 MB, up to two projects, pauses a project
  after about a week with no activity (restorable). Also offers login and
  file storage, which we do not need but could use.
- **Render Postgres free:** expires 30 days after creation. Not suitable.
- **MongoDB Atlas (today):** 512 MB, 500 connections, about 100
  operations a second. Paid steps start around $9 a month for 2 GB.

## Other things to decide with it

- **Library for talking to the database.** Most 2026 comparisons suggest
  Drizzle or Prisma for a new Express project. Prisma reads like a plain
  description of the tables, which helps someone learning. This is my
  lean, not a certainty.
- **Photos.** The scanner training photos live inside MongoDB (GridFS).
  A SQL database is not the place for them; they would move to file
  storage. Cloudflare (already the domain's host) has such a service; its
  free amount and terms must be checked first.
- **Moving existing users.** A one-time script copies every account's
  data into the new tables. It must be tested on a copy first, and the
  old database kept until everyone is confirmed moved.
- **Server location.** Keep the server and database in the same region so
  requests stay fast.

## To-do for the move: let the database sleep

Checked 2026-12-02. The health routes (`/api/health`, `/api/hello`) do
not touch the database, and nothing before them does. But
`startTidyingOnAClock()` (server/server.js, defined in
server/utils/scryfallCache.js) runs a tidy-up of the saved Scryfall
answers every 10 minutes while the server is awake. That asks the
database a question each time.

Why it matters on Neon's free plan: Neon sleeps after 5 minutes idle, so
a request every 10 minutes means it never sleeps. All month awake is
about 720 hours, and the free plan gives 100 compute-hours (about 400
hours at the smallest size). It would run out mid-month and the app would
stop until the next period. If Render lets the server sleep, the timer
stops too, but a monitor that keeps the server awake keeps the timer
running.

Fix at the move: remove the 10-minute clock (or slow it to once a day) and
only tidy right after something is saved, which the code already does.
Then the database wakes only when a real person uses the app. This is a
server change, so ask before pushing it.

## What I would do, in order

1. Finish the feature review, so the data rules are settled.
2. Design the tables from those rules (the data model page already lists
   every field and its type).
3. Build the new data layer beside the old one and test it on a copy.
4. Convert real data as part of stage 3, then switch over.
5. Keep MongoDB read-only for a while as a safety copy.

## Sources

- [Free PostgreSQL hosting, 2026 comparison](https://dev.to/octave_nkurunziza_afb0512/free-tier-hosting-for-side-projects-in-2026-real-limits-6ab)
- [Move a local Postgres database online (Prisma)](https://www.prisma.io/blog/from-local-to-production-with-prisma-postgres)
- [MongoDB vs PostgreSQL (AWS)](https://aws.amazon.com/compare/the-difference-between-mongodb-and-postgresql)
- [MongoDB vs PostgreSQL (MongoDB)](https://www.mongodb.com/resources/compare/mongodb-postgresql)
- [PostgreSQL vs MongoDB (Better Stack)](https://betterstack.com/community/guides/databases/postgresql-vs-mongodb/)
- [Drizzle vs Prisma 2026 (Makerkit)](https://makerkit.dev/blog/tutorials/drizzle-vs-prisma)
- [MongoDB Atlas free tier limits](https://mongodb.com/docs/atlas/reference/free-shared-limitations/)
