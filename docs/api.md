# WUBRG'r API

94 endpoints, served from `https://api.navypirate83.com`. The code is in `server/routes/`.

## Rules for every endpoint

- Send and receive JSON. Signed-in requests carry the header "Authorization: Bearer <access token>".
- Every error is { "error": "message" }.
- Any signed-in address can answer 401 (please sign in). Any address can answer 429 (too many requests) or 500.
- A request body is at most 100 KB unless a bigger size is given. A badly formed ID answers 400.
- Asking for someone else's record gives the same 404 as one that doesn't exist.
- Limits per minute: 100 per visitor in general; 5 for sign-in tries; 60 card lookups per person (10 for the many-cards one); 20 deck imports. New accounts: 10 per hour.

## Health

Who can use it: Anyone

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `GET /api/health` | — | { ok: true } | — |
| `GET /api/hello` | — | { message } | — |
| `GET /api/health/deep` | Header: x-health-token (the secret HEALTH_TOKEN set on the server) | { checkedAt, overall: ok, slow or down, services: [ { id, label, status: ok, slow, busy, down or off, ms, detail } ] }: asks the database, Scryfall, file storage and Commander Spellbook a tiny read-only question each (the combo services are shown but never make `overall` down). For the watcher on GitHub; without the HEALTH_TOKEN setting the route does not exist | 401, 404, 503 |

## Accounts

Who can use it: Anyone, except the last two (signed in)

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `POST /auth/signup` | { email, name, password, username (optional) } | 201: { accessToken, refreshToken, user: { id, username, email, name, roles } }. The website gets refreshToken as a locked cookie instead | 400, 409 taken, 429 |
| `POST /auth/login` | { username (or email), password } | { accessToken, refreshToken, user: { id, username, email, name, roles } }. The website gets refreshToken as a locked cookie instead | 400, 401, 429 |
| `POST /auth/google` | { accessToken } (switched off) | { accessToken, refreshToken, user: { id, username, email, name, roles } }. The website gets refreshToken as a locked cookie instead | 403 while off |
| `POST /auth/refresh` | { refreshToken } (website: the cookie) | a new pair, same shape as login | 400, 401, 429 (a 401 for a login of a deleted account also carries `code: "account_deleted"`) |
| `POST /auth/logout` | { refreshToken } (website: the cookie) | 204, nothing | — |
| `POST /auth/forgot` | { email } | { message }, the same whether or not the account exists | 400, 429, 503 |
| `POST /auth/reset` | { email, code, password } | { message } | 400, 429 |
| `POST /auth/logout-all` | — | 204, nothing | 401 |
| `PUT /auth/username` | { username }: picks one, once, for an account whose username is still its email | { username } | 400 (not allowed, or already has one), 401, 409 taken, 429 |
| `DELETE /auth/account` | { password } (Google-only account: { confirm: true }) | 204, nothing | 400, 401, 403, 409 last admin, 429 |

## Binders

Who can use it: Signed in, own records only

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `GET /binders` | Address options: page, limit (up to 100) | list of { _id, owner, name, color, cover, pages, pageLayout, createdAt, updatedAt } + cardCount; total in X-Total-Count | 400 |
| `POST /binders` | { name, color, cover, pages, pageLayout } (name required) | 201: { _id, owner, name, color, cover, pages, pageLayout, createdAt, updatedAt } | 400, 409 name used |
| `GET /binders/:id` | — | { _id, owner, name, color, cover, pages, pageLayout, createdAt, updatedAt } | 404 |
| `PUT /binders/:id` | any of { name, color, cover, pages, pageLayout } | { _id, owner, name, color, cover, pages, pageLayout, createdAt, updatedAt } | 400, 404, 409 |
| `DELETE /binders/:id` | — | 204, nothing (its cards go too) | 404 |
| `GET /binders/:id/cards` | — | list of { page, pocket } + { name, set, number, face, image, lang, count, foil, added, extra } (page and pocket only keep the order) | 404 |
| `PUT /binders/:id/cards` | { cards: [ { page, pocket, name, image, ... } ] }: replaces them all (up to 25 MB; no per-binder card limit, only the account's limits) | { saved: number } | 400, 404, 413 |
| `POST /binders/import` | { csv: text of the file, name (optional) } | 201: { binder: { id, name }, imported, skipped: [ { row, reason } ] } | 400, 413 |
| `GET /binders/:id/export` | — | a .csv file | 404 |

## Lists

Who can use it: Signed in, own records only

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `GET /lists` | Address options: page, limit (up to 100) | list of { _id, owner, name, nameLayout, color, cover, createdAt, updatedAt } + cardCount; total in X-Total-Count | 400 |
| `POST /lists` | { name } and optionally nameLayout (front or spine), color (cover symbol or null), cover (color name or #rrggbb) | 201: { _id, owner, name, nameLayout, color, cover, createdAt, updatedAt } | 400, 409 |
| `GET /lists/:id` | — | { _id, owner, name, nameLayout, color, cover, createdAt, updatedAt } | 404 |
| `PUT /lists/:id` | { name } and optionally nameLayout (front or spine), color (cover symbol or null), cover (color name or #rrggbb) | { _id, owner, name, nameLayout, color, cover, createdAt, updatedAt } | 400, 404, 409 |
| `DELETE /lists/:id` | — | 204, nothing | 404 |
| `GET /lists/:id/cards` | — | list, in order, of { name, set, number, face, image, lang, count, foil, added, extra } + manaCost, typeLine | 404 |
| `PUT /lists/:id/cards` | { cards: [...] }: replaces them all, keeping the order | { saved: number } | 400, 404, 413 |

## Decks

Who can use it: Signed in, own records only

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `GET /decks` | Address options: page, limit (up to 100) | list of { _id, owner, name, format, bracket, createdAt, updatedAt } + cardCount; total in X-Total-Count | 400 |
| `POST /decks` | { name, format, bracket } | 201: { _id, owner, name, format, bracket, createdAt, updatedAt } | 400, 409 |
| `GET /decks/:id` | — | { _id, owner, name, format, bracket, createdAt, updatedAt } | 404 |
| `PUT /decks/:id` | { name (required), format, bracket } | { _id, owner, name, format, bracket, createdAt, updatedAt } | 400, 404, 409 |
| `DELETE /decks/:id` | — | 204, nothing | 404 |
| `GET /decks/:id/cards` | — | list, in order, of { name, set, number, face, image, lang, count, foil, added, extra } + manaCost, typeLine, zone, slot | 404 |
| `PUT /decks/:id/cards` | { cards: [...] }: replaces them all, keeping the order | { saved: number } | 400, 404, 413 |

## Chat editing switches

Who can use it: Signed in with the app's own login, own records only. A chat assistant's token is refused here, so a chat assistant can never flip a switch for itself.

A chat assistant can only look at an account. It can change a deck only while the account's `deckEditing` switch AND that deck's `editable` switch are on; both are off until the person turns them on. It changes a deck's cards, commander and bracket (never its name, never a binder or list), a card it takes out moves to the deck's maybe board, and nothing is deleted. The chat door's own tools are in `server/utils/mcpDoor.js` and `server/utils/mcpDeckEdit.js`. Every tool call at the chat door (a look, a change, a refusal, or asking for an ability that does not exist) and every undo leaves one line in the `chat_audit_log` table (when, who, the ability, the deck by name, what happened, and looked / changed / refused / undone). A change writes its line in the same all-or-nothing step as the change, nothing ever removes a line except the one-year clean-up, and the only route that reads it is `GET /admin/chat-activity` (an admin sees their own lines on the Chat activity page).

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `GET /chat-access` | — | { deckEditing, newDecks, decks: [ { id, name, editable, madeByChat, rules: { pool: any, owned or binders, binders: [binder ids], budget: number or null, freeBasics: true or false (basic lands don't count against the card rule) }, changes: [ { id, summary, madeBy, at } ] (newest first, at most 10) } ] } | 401 |
| `PUT /chat-access` | { deckEditing and/or newDecks: true or false } | { deckEditing, newDecks } | 400, 401 |
| `PUT /chat-access/decks/:id` | { editable: true or false, and/or rules: { pool, binders, budget, freeBasics } (parts left out stay as they are) } | that deck, as in the list above | 400, 401, 404 |
| `POST /chat-access/decks/:id/undo` | { change: the change's id } | that deck, as in the list above. What that change and the later ones touched (the cards and bracket, the rules, or both) goes back to how it was just before; they all leave the list | 400 over an account limit, 401, 404 |

## Chat assistant sign-in (OAuth)

Who can use it: A chat assistant (like Claude) signing in on someone's behalf, and the person themselves for the yes/no and connection rows (signed in with the app's own login). This is how an assistant is allowed to use the chat door below without ever seeing a password. It follows OAuth 2.1 with PKCE; the tokens it hands out open only the chat door, never the rest of the API. The OAuth steps' own errors come back as { error, error_description } in the OAuth way; a sign-in (401), a rate limit (429) or a server problem (500) comes back as the plain { error } used everywhere else.

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `GET /.well-known/oauth-protected-resource` | — | the chat door's "business card": its address and where to sign in | — |
| `GET /.well-known/oauth-protected-resource/mcp` | — | the same card, for the chat door's own address | — |
| `GET /.well-known/oauth-authorization-server` | — | where each sign-in step lives (authorize, token, register, revoke) and what is supported (PKCE S256, no client secret) | — |
| `POST /oauth/register` | { client_name, redirect_uris: 1 to 5 https (or localhost) addresses } | 201: { client_id, client_name, redirect_uris, grant_types, response_types, token_endpoint_auth_method: none } | 400, 429 |
| `GET /oauth/authorize` | Address options: client_id, redirect_uri, state, code_challenge, resource | a redirect to the website's "Connect" page (or back to the assistant with an error) | 400, 429 |
| `GET /oauth/consent` | The same options as above | { clientName, returnTo, scope } so the page can ask the person yes or no | 400, 401 |
| `POST /oauth/consent` | The same options, plus { approve: true or false } | { redirect }: back to the assistant, with a one-time code (yes) or access_denied (no) | 400, 401, 429 |
| `POST /oauth/token` | A form: grant_type authorization_code (code, code_verifier, redirect_uri) or refresh_token | { access_token, token_type: Bearer, expires_in, refresh_token, scope: mcp:read } | 400, 429 |
| `POST /oauth/revoke` | A form: token | {} (the assistant forgets a token; it answers 200 whether or not the token was known, as the standard asks) | — |
| `GET /oauth/connections` | — | the signed-in person's connections, newest first: [ { id, name, since } ] | 401 |
| `DELETE /oauth/connections/:id` | — | 204, nothing (the connection and its tokens are gone at once) | 401, 404 |

## Chat door (the chat assistant's address)

Who can use it: A chat assistant holding a token from the sign-in above (the app's own login is refused here). It looks at one person's collection and decks, and changes a deck only where that person has switched it on (see Chat editing switches). Each connection gets 60 requests a minute. The tools it offers are in `server/utils/mcpDoor.js` (look only) and `server/utils/mcpDeckEdit.js` (changes); there is no tool that deletes a deck.

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `POST /mcp` | An MCP message (JSON-RPC), such as listing the tools or calling one | the MCP answer, as JSON. Every tool call, including a refused one or one for an ability that does not exist, leaves a line in the chat door activity log; listing the tools and turned-away requests (401, 405, 429) do not | 401 (with a header saying where to sign in), 405 for any other method, 429, 500 |

## Sharing

Who can use it: Signed in, your own records only; except the last row, which anyone holding a link may use.

A share link lets anyone who has it look at one binder, list or deck. The first three need a login; the last needs none.

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `GET /shares` | — | list of { kind, itemId, token, since (when it was shared) }: what you are sharing | 401 |
| `POST /shares` | { kind: binder, list or deck, itemId } | 201: { kind, itemId, token, since } (the same token if already shared) | 400, 401, 404, 409 pick a username first |
| `DELETE /shares/:kind/:itemId` | — | 204, nothing (the link stops working) | 401, 404 |
| `GET /shared/:token` | no login | { kind, name, username, format (decks), updatedAt, cards: [ { name, set, number, face, image, lang, count, foil, extra (condition, rarity and the like, never prices paid), manaCost, typeLine, zone, slot } ] } | 404 not shared (any more), 429 (30 a minute) |

## Settings

Who can use it: Signed in, own records only

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `GET /usage` | — | { bytes, bytesLimit, cards, cardsLimit, binders, bindersLimit, lists, listsLimit, decks, decksLimit }: how full the account is (the storage bar) | — |
| `GET /settings` | — | { settings (or null), savedAt } | — |
| `PUT /settings` | { theme, hiddenFormats, pageLayout } plus any other setting | { settings, savedAt } | 400 |

## Feedback

Who can use it: Anyone (signed in or not; a signed-in person is recognised by the server). Limited to 5 a hour per visitor.

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `POST /feedback` | { message (required, up to 2,000 characters), username, email (both optional), app: { version, platform } } | { message }: the text is emailed to the owner (the address is a server setting, never sent to the app); the email's Reply goes to the typed email when there is one | 400, 429, 502 sending failed, 503 not set up |

## Help search

Who can use it: Signed in only; 10 searches a minute for each person.

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `POST /help-search` | { question (1 to 300 characters) } | { results: [{ topic, section, title, snippet, score }], answer, covered, source: { topic, section, title } }: the 3 Help sections closest in meaning, and a short AI-written answer (null if not covered, over the daily limit or the AI failed). source names the one Help section the answer came from (null when there is no answer). left is { left, sharedUp }: the written answers this person has left today. Help text that looks like instructions to the AI is left out before the AI sees it | 400, 401, 429 too many, 503 AI unavailable |

## PRISM

Who can use it: Signed in with the prism right

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `GET /prism` | — | list of { clientId, name, corner, decks, pins, painted, scrape, names, editedAt } | 403 |
| `PUT /prism/:clientId` | { name, corner, decks, pins, painted, scrape, names, editedAt } | the saved set | 400, 403, 413 |
| `DELETE /prism/:clientId` | — | 204, nothing | 403 |

## Card information

Who can use it: Signed in (nothing here belongs to a user)

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `GET /scryfall/names` | — | { names: [text], stale } | 502 |
| `GET /scryfall/sets` | — | { icons: { set code: picture address }, stale } | 502 |
| `GET /scryfall/cards/named` | ?exact=NAME or ?fuzzy=NAME | { card, stale } | 400, 404 |
| `POST /scryfall/cards/collection` | { identifiers: [ { id } or { set, number } ] }, up to 150 | { cards, notFound, unavailable, stale } | 400 |
| `GET /scryfall/cards/set/:set/:number` | — | { card, stale } | 400, 404 |
| `GET /scryfall/cards/set/:set/:number/languages` | — | { cards, stale } | 400, 404 |
| `GET /scryfall/cards/id/:id` | — | { card, stale } | 400, 404 |
| `GET /scryfall/cards/id/:id/prints` | — | { cards, stale } | 400, 404 |
| `GET /scryfall/cards/id/:id/rulings` | — | { rulings: [ { source, published_at, comment } ], stale } | 400, 404 |
| `POST /combos` | { commanders: [card names] (up to 4), cards: [card names] (1 to 400) } | { combos: [ { id, cards: [a, b], produces: [text], url } ], stale }: the two-card combos in a deck, from Commander Spellbook (only card names are sent on). 6 checks a minute per person | 400, 429, 502, 503 |
| `GET /import/deck` | ?url=link to an Archidekt or Moxfield deck | { source, data: the deck as that site sent it } | 400, 404, 502 |

## Admin

Who can use it: Signed in with the admin right

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `GET /admin/storage` | — | { usedMb, limitMb, percent } | 403 |
| `GET /admin/health` | Address option: range (1h, 24h, 7d or 30d; 24h if left out) | { range, requests, requestsPerMin, errors, errorPercent, p95Ms, p95Open, slowest: [{ route, requests, avgMs, p95Ms, p95Open }], recentErrors: [{ at, route, message }] } (counts only, nothing about who asked) | 400, 403 |
| `GET /answers-left` | nothing | { help: { left, sharedUp }, rules: { left, sharedUp } }: how many AI-written answers this person can still have today in each search (the smaller of their own and what is left of everyone's together; sharedUp is true when everyone's together has run out). Read-only: uses no AI and no turns | 401 |
| `POST /rules-search` | { question (1 to 300 characters) } | { results: [{ title, snippet, text }], answer, covered, source: { title }, left: { left, sharedUp } }: the best matching Magic Comprehensive Rules (rules, keywords, glossary), and a short AI-written answer (null if the rules don't cover it, over the daily limit or the AI failed). The rules are fetched from an outside MCP server (mtg-oracle) that the API server starts as a helper program. Text that looks like instructions to the AI is left out. Written answers have their own daily limit, separate from the Help's (15 each, 45 for everyone) | 400, 401, 429 too many, 503 rules not ready |
| `GET /admin/services` | — | { overall, services: [ { id, label, status: ok, slow, busy, down or off, ms, detail } ], checkedAt }: are the database, Scryfall, file storage and the combo list answering (kept for one minute) | 403 |
| `GET /admin/help-search` | nothing | { chunks, checkedAt }: how full the Help search is | 403 |
| `POST /admin/help-search/update` | nothing | { changed, removed, total, chunks, checkedAt } | 403, 503 |
| `GET /admin/chat-activity` | Address options: limit (1 to 100, 100 if left out), offset (0 or more, 0 if left out) | { lines: [{ id, at, madeBy, ability, deckName, what, result }], more } (the signed-in admin's OWN chat door activity lines, newest first; `more` is true when older lines exist) | 400, 403 |
| `GET /admin/gatekeeper` | nothing | { latest, lastGood, waiting, lastHeard }: the photo Gatekeeper's newest run (and the newest good one if that failed) | 403 |
| `GET /admin/users` | Address options: page, limit (up to 100) | list of { _id, email, username, name, roles, createdAt, lastAccessAt } | 400, 403 |
| `GET /admin/users/:id/usage` | nothing | { bytes, bytesLimit, cards } (numbers only, the same as that person's own `/usage`) | 403, 404 |
| `PATCH /admin/users/:id` | { roles: [text] } | { id, roles } | 400, 403, 404, 409 |
| `DELETE /admin/users/:id` | { name: the person's name, typed out } | 204, nothing | 400, 403, 404, 409 |

## Gatekeeper

The photo Gatekeeper runs on the owner's computer. It sends its results with a secret key in the `x-gatekeeper-key` header instead of a sign-in. Without the `GATEKEEPER_KEY` setting on the server this route does not exist (404).

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `POST /gatekeeper/report` | { name, ranAt, ok, problems: [text], items: [{ n, verdict, reason, fix }], approved, streak } | { ok } | 400, 401, 404 |

## Scanner files and training photos

Who can use it: Signed in with the aiscan right (files) or trainer right (photos)

| Method and address | You send | You get back | Errors |
|---|---|---|---|
| `GET /ai/:file` | — | one of the 5 scanner files | 403, 404, 503 |
| `POST /training` | { scanId, reason, photo (JPEG written as text), said, final, reading, status, card, width, height, takenAt, timings } | 201: { id } | 400, 403, 409, 413, 503 |
| `DELETE /training/scan/:scanId` | — | 204, nothing | 403 |
| `GET /training` | — | list of your own photos' records | 403 |
| `GET /training/:id/photo` | — | the JPEG picture | 403, 404 |
