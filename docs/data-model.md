# WUBRG'r data model

The server keeps its data in MongoDB (through Mongoose). The definitions are in `server/models/`.
Every collection name starts with `wubrgr_` because the database is shared with another project.

**Types used below:** text, number, true/false, date, ID (of another record), list, and group (fields inside a field).

**★ OWNER** marks the field that says who a record belongs to. Every route filters by the signed-in user's id,
so a person can only read or change their own records. `LoginTry`, `ScryfallCache` and the AI files have no owner.

## How the records connect

```mermaid
erDiagram
  User ||--o{ Binder : owns
  Binder ||--o{ Card : holds
  User ||--o{ List : owns
  List ||--o{ ListCard : holds
  User ||--o{ Deck : owns
  Deck ||--o{ DeckCard : holds
  User ||--o{ PrismSet : owns
  PrismSet }o--o{ Deck : "points at"
  User ||--o{ RefreshToken : "stays signed in"
  User ||--o| PasswordReset : "reset codes"
```

## User

`wubrgr_users` · One account. Every "owner" field points here.

| Field | Type | Required | Notes |
|---|---|---|---|
| _id | ID | yes | made by MongoDB |
| email | text | yes | unique, lower-case, up to 254 |
| name | text | no | up to 100 |
| username | text | yes | unique; 3 to 30 characters, or the email |
| password | text | unless googleId | stored scrambled (bcrypt), never sent back; chosen password is 12 to 72 |
| googleId | text | no | unique when present |
| roles | list of text | no | prism, aiscan, trainer, admin |
| settings | group | no | see "User.settings" below |
| failedLogins | number | no | wrong passwords in a row |
| lockedUntil | date | no | login paused until then |
| mustResetPassword | true/false | no | password must be reset by email |
| resetEmailsSent | number | no | reset emails this hour |
| resetEmailsSince | date | no | when that hour started |
| cardSaves | number | no | counter used while saving cards |
| settingsSavedAt | date | no | — |
| lastAccessAt | date | no | last sign-in or renewal |
| createdAt | date | yes | set by itself |
| updatedAt | date | yes | set by itself |

## User.settings

`inside wubrgr_users` · App settings that follow the account.

| Field | Type | Required | Notes |
|---|---|---|---|
| theme | text | no | system, light or dark |
| hiddenFormats | list of text | no | formats hidden in Format Legality |
| priceStore | text | no | tcgplayer, cardkingdom or cardmarket |
| tcgplayerPrice, cardkingdomPrice, cardmarketPrice | text (3 fields) | no | which price of each store |
| phoneView, wideView | text | no | list, grid or binder |
| phoneListView, wideListView | text | no | list or grid |
| binderSort, listSort, deckSort, prismSort | text | no | how cards are sorted |
| binderSortReversed, listSortReversed, deckSortReversed, prismSortReversed | true/false | no | sort turned round |
| shelfBinders, shelfLists, shelfDecks, shelfPrisms, shelfPrismDecks | text | no | how each shelf page is sorted |
| sortHeaders | true/false | no | show header bars between groups |
| pageLayout.across, pageLayout.down | number | no | 1 to 6; the layout cards are stored in |
| phoneAcross | number | no | cards across the Grid on a phone-sized window, 1 to 4 |
| wideAcross | number | no | cards across the Grid on a wide window, 2 to 12 |
| phoneLayout.across, phoneLayout.down | number | no | 1 to 6 |
| wideLayout.across, wideLayout.down | number | no | 1 to 6 |

## Binder

`wubrgr_binders` · One binder. Its cards are separate records.

| Field | Type | Required | Notes |
|---|---|---|---|
| _id | ID | yes | made by MongoDB |
| **owner ★ OWNER** | ID of a User | yes | filled in from the login, never from the request |
| name | text | yes | 1 to 60 characters (40 across the front, 60 along the spine), unique per owner |
| nameLayout | text | no | front or spine: where the name is written on the cover, default front |
| color | text | no | cover symbol, like W or set:lea; may be empty |
| cover | text | no | a color name or #rrggbb, default black |
| pages | number | no | whole number 1 to 100000, default 10 |
| pageLayout | text | no | like 4x4 |
| createdAt | date | yes | set by itself |
| updatedAt | date | yes | set by itself |

## Card

`wubrgr_cards` · One card in one binder pocket (one card per pocket).

| Field | Type | Required | Notes |
|---|---|---|---|
| _id | ID | yes | made by MongoDB |
| **owner ★ OWNER** | ID of a User | yes | filled in from the login, never from the request |
| binder | ID of a Binder | yes | — |
| page | number | yes | whole number, 1 or more |
| pocket | number | yes | whole number, 1 or more |
| name | text | yes | 1 to 200 letters |
| set | text | no | set code, lower-case, up to 10 |
| number | text | no | collector number, up to 20 |
| face | number | no | 0 front, 1 back |
| image | text | yes | https web address, up to 500 |
| lang | text | no | language, default "en" |
| count | number | no | whole number 1 to 999, default 1 |
| foil | true/false | no | default false |
| added | date | no | when the card was added |
| extra | group of text values | no | notes such as condition |
| createdAt | date | yes | set by itself |
| updatedAt | date | yes | set by itself |

## List

`wubrgr_lists` · A named list of cards.

| Field | Type | Required | Notes |
|---|---|---|---|
| _id | ID | yes | made by MongoDB |
| **owner ★ OWNER** | ID of a User | yes | filled in from the login, never from the request |
| name | text | yes | 1 to 100, unique per owner |
| createdAt | date | yes | set by itself |
| updatedAt | date | yes | set by itself |

## ListCard

`wubrgr_listcards` · One card on a list.

| Field | Type | Required | Notes |
|---|---|---|---|
| _id | ID | yes | made by MongoDB |
| **owner ★ OWNER** | ID of a User | yes | filled in from the login, never from the request |
| list | ID of a List | yes | — |
| position | number | yes | order in the list, from 0 |
| manaCost | text | no | up to 100 |
| typeLine | text | no | up to 200 |
| name | text | yes | 1 to 200 letters |
| set | text | no | set code, lower-case, up to 10 |
| number | text | no | collector number, up to 20 |
| face | number | no | 0 front, 1 back |
| image | text | yes | https web address, up to 500 |
| lang | text | no | language, default "en" |
| count | number | no | whole number 1 to 999, default 1 |
| foil | true/false | no | default false |
| added | date | no | when the card was added |
| extra | group of text values | no | notes such as condition |
| createdAt | date | yes | set by itself |
| updatedAt | date | yes | set by itself |

## Deck

`wubrgr_decks` · A deck in one format.

| Field | Type | Required | Notes |
|---|---|---|---|
| _id | ID | yes | made by MongoDB |
| **owner ★ OWNER** | ID of a User | yes | filled in from the login, never from the request |
| name | text | yes | 1 to 100, unique per owner |
| format | text | no | one of 16 formats, default commander |
| bracket | number | no | 1 to 5 |
| createdAt | date | yes | set by itself |
| updatedAt | date | yes | set by itself |

## DeckCard

`wubrgr_deckcards` · One card in a deck.

| Field | Type | Required | Notes |
|---|---|---|---|
| _id | ID | yes | made by MongoDB |
| **owner ★ OWNER** | ID of a User | yes | filled in from the login, never from the request |
| deck | ID of a Deck | yes | — |
| position | number | yes | order in the deck, from 0 |
| manaCost | text | no | up to 100 |
| typeLine | text | no | up to 200 |
| zone | text | no | side, command or maybe; empty means main deck |
| slot | number | no | 0 commander, 1 partner |
| name | text | yes | 1 to 200 letters |
| set | text | no | set code, lower-case, up to 10 |
| number | text | no | collector number, up to 20 |
| face | number | no | 0 front, 1 back |
| image | text | yes | https web address, up to 500 |
| lang | text | no | language, default "en" |
| count | number | no | whole number 1 to 999, default 1 |
| foil | true/false | no | default false |
| added | date | no | when the card was added |
| extra | group of text values | no | notes such as condition |
| createdAt | date | yes | set by itself |
| updatedAt | date | yes | set by itself |

## PrismSet

`wubrgr_prismsets` · Commander decks that share physical cards.

| Field | Type | Required | Notes |
|---|---|---|---|
| _id | ID | yes | made by MongoDB |
| **owner ★ OWNER** | ID of a User | yes | filled in from the login, never from the request |
| clientId | text | yes | made on the device, unique per owner |
| name | text | yes | 1 to 60 |
| corner | number | no | 0 to 3 |
| decks[].deckId | text (holds a Deck ID) | yes | — |
| decks[].slot | number | yes | 1 to 48 |
| pins[].deckId | text (holds a Deck ID) | yes | — |
| pins[].key | text | yes | card name |
| pins[].print | text | no | one printing only |
| painted | group | no | card name → decks marked on each copy |
| scrape | group | no | card name → marks to remove |
| names | group of text values | no | card names as shown |
| editedAt | number | yes | time in milliseconds; newer copy wins |
| createdAt | date | yes | set by itself |
| updatedAt | date | yes | set by itself |

## RefreshToken

`wubrgr_refreshtokens` · "Stay signed in". Expired rows delete themselves.

| Field | Type | Required | Notes |
|---|---|---|---|
| _id | ID | yes | made by MongoDB |
| **user ★ OWNER** | ID of a User | yes | the owner link |
| tokenHash | text | yes | unique fingerprint, never the token |
| family | text | yes | shared by all tokens of one login |
| parent | text | no | the token this one replaced |
| usedAt | date | no | — |
| cancelledAt | date | no | — |
| expiresAt | date | yes | 60 days |
| createdAt | date | yes | set by itself |
| updatedAt | date | yes | set by itself |

## DeletedLogin

`wubrgr_deletedlogins` · When an account is deleted, the fingerprints of its logins are kept here (nothing else: no name, email or account ID) so a device still holding one is told "This account was deleted". Expired rows delete themselves.

| Field | Type | Required | Notes |
|---|---|---|---|
| _id | ID | yes | made by MongoDB |
| tokenHash | text | yes | unique fingerprint, never the token |
| expiresAt | date | yes | the login's own end date (60 days at most) |
| createdAt | date | yes | set by itself |
| updatedAt | date | yes | set by itself |

## PasswordReset

`wubrgr_passwordresets` · Emailed reset codes. Expired rows delete themselves.

| Field | Type | Required | Notes |
|---|---|---|---|
| _id | ID | yes | made by MongoDB |
| **user ★ OWNER** | ID of a User | yes | the owner link; one row per user |
| codes[].hash | text | yes | fingerprint of a code |
| codes[].expiresAt | date | yes | up to 5 codes at once |
| expiresAt | date | yes | when the newest code ends |
| codeHash | text | no | old design, no longer used |
| attempts | number | no | old design, no longer used |
| createdAt | date | yes | set by itself |
| updatedAt | date | yes | set by itself |

## LoginTry

`wubrgr_logintries` · Wrong passwords typed for names with no account. No owner.

| Field | Type | Required | Notes |
|---|---|---|---|
| _id | ID | yes | made by MongoDB |
| key | text | yes | unique fingerprint of the typed name |
| failedLogins | number | no | — |
| lockedUntil | date | no | — |
| mustResetPassword | true/false | no | — |
| expiresAt | date | yes | 30 days after the last try |
| createdAt | date | yes | set by itself |
| updatedAt | date | yes | set by itself |

## ScryfallCache

`wubrgr_scryfallcache` · Saved answers from Scryfall, shared by everyone. No owner.

| Field | Type | Required | Notes |
|---|---|---|---|
| _id | ID | yes | made by MongoDB |
| key | text | yes | unique, what was asked |
| kind | text | yes | card, prints, rulings... |
| data | any (the answer) | yes | — |
| fetchedAt | date | yes | — |
| expiresAt | date | yes | old after this |
| deleteAt | date | yes | removed after this |

## Training photos

`wubrgr_training (file storage)` · Scanner photos from accounts with the trainer right.

| Field | Type | Required | Notes |
|---|---|---|---|
| _id | ID | yes | made by MongoDB |
| filename | text | yes | — |
| length | number | yes | size in bytes |
| uploadDate | date | yes | — |
| **metadata.owner ★ OWNER** | text (holds a User ID) | yes | the owner link |
| metadata.scanId | text | yes | — |
| metadata.reason | text | yes | unsure, unread, changed or wrong |
| metadata.said, metadata.final | group of text values | no | what the scanner said, and the right card |
| metadata.reading | group of text values | no | words read from the card |
| metadata.status | text | no | — |
| metadata.card | group of numbers | no | where the card was in the photo |
| metadata.width, height, takenAt | number | no | — |
| metadata.timings | group of numbers | no | time each step took |
| metadata.savedAt | date | yes | — |

## AI files

`wubrgr_aifiles (file storage)` · The scanner's AI model files. No owner; only some accounts may download them.

| Field | Type | Required | Notes |
|---|---|---|---|
| _id | ID | yes | made by MongoDB |
| filename | text | yes | one of 5 fixed names |
| length | number | yes | size in bytes |
| uploadDate | date | yes | — |

## On the device (not the server)

The app keeps a working copy in the phone's or browser's storage, and the card catalogue as a SQLite file.
The catalogue is reference data and has no owner.
