# WUBRG'r Binder

**Website: [wubrgr.navypirate83.com](https://wubrgr.navypirate83.com/)**
(the phone app's web version, published with GitHub Pages)

**Server: [api.navypirate83.com](https://api.navypirate83.com/api/health)**
(accounts and saved collections; hosted on Render, status at
[stats.uptimerobot.com/WQDbcwUml0](https://stats.uptimerobot.com/WQDbcwUml0))

A Magic: The Gathering card binder app for **iPhone, Android and the
web**: keep your cards in binders that look and work like real ones,
find any card with the Card Finder, and keep everything in your own
WUBRG'r account (with a copy on your device, so it works offline). (A
Google Drive backup exists in the code but is switched off for now.)

This repository is the **Expo (React Native)** version of
[WUBRG'r](https://github.com/navypirate83/WUBRGr), which was a React
website, itself a rewrite of the original
[card-binder](https://github.com/navypirate83/card-binder). All three
use the same `.csv` binder files.

**How it works:** [system diagram](docs/system-diagram.md) ·
[data model](docs/data-model.md) · [API](docs/api.md)

## What it does

- **The Shelf** (a tab): your binders side by side as closed binders,
  with colored covers and Magic symbols, filling the screen as you make
  more. Tap Add binder to make one (name, cover symbol and color), or
  upload a `.csv`. Drag a binder to move it, hold it for Edit and
  Delete, and pull down to load again. Search the cards in every binder.
- **Binder pages**: pockets of cards. Swipe to turn the page (one page on
  a phone, two side by side on a wide screen), change copy counts, see
  foil borders, and rest a finger on a card then slide it to drag it to
  another pocket. Hold a card still for its menu (copies, remove it, or
  move it to another binder). The bell sets a reminder notification
  (phones). On a computer, card pictures can be dropped in from Scryfall
  or EDHREC.
- **Card Finder** (a tab): search any card, pick its set, version and
  language, see its rulings, format legality and prices (a tab each for
  TCGplayer, Card Kingdom and Cardmarket, refreshed daily by
  `scripts/prices`), share it, and add it to a binder.
- **Settings** (a tab): theme (Dark, System or Light), the binder page
  layout (pockets across × down), which formats show in Format Legality,
  and your account (log in, log out).
- **Help**: the ? button in every screen's header.
- Binders are `.csv` files in the same layout as a ManaBox export (plus
  each card's page and pocket, and the binder's name, cover and pages).

## Logging in

On the Home screen, **Login** with your username (or email) and password,
or **Create account** (name, email, a password of 12+ characters, and an
optional username). **Forgot username/password?** emails a reset code. **Skip login, local use only** uses the app with binders on that
device only; you can log in later and they are moved up to your account.

## Running it

You need [Node.js](https://nodejs.org). Then, in this folder:

```sh
npm install        # download the libraries (once)
npm run dev        # start the app at http://localhost:3000 (the web version)
```

To try it **on a phone**, install the free **Expo Go** app, then scan the
QR code that `npm run dev` shows in the terminal (iPhone: with the
Camera app; Android: inside Expo Go). The phone and computer must be on
the same Wi-Fi. If the phone can't connect, try `npx expo start --tunnel`.

Other commands:

- `npm run build`: build the website into `dist` (published to GitHub
  Pages by `.github/workflows/deploy.yml` on every push to `main`)
- `npm run typecheck`: check the code for mistakes

### The server (`server/` folder)

An Express + PostgreSQL server keeps the accounts, binders, lists, decks and
settings. The published app and website use the one on Render (set by
`EXPO_PUBLIC_API_URL`); without that setting, the app looks for a server
on `http://localhost:4100`. To run your own:

```sh
cd server
npm install        # once
# copy .env.example to .env and fill in DATABASE_URL (and DATABASE_URL_UNPOOLED and
# TEST_DATABASE_URL, a separate test copy), MONGODB_URI (scanner files, for now), JWT_SECRET,
# GOOGLE_CLIENT_ID and CORS_ORIGINS (never commit .env)
npm start          # listens on port 4100 (PORT in .env changes it)
npm test           # automated checks, on a separate "-test" database
```

Check it is up at `/api/health` (answers `{"ok":true}`).

## How it's built

- **Expo** (React Native) with **Expo Router**: one set of code for the
  phone apps and the website (react-native-web draws it in a browser).
- **TanStack Query** for Scryfall card data, **AsyncStorage** for saving
  on the device, **react-native-gesture-handler** and **Reanimated** for
  swipes, holds, drags and the page turn, **expo-notifications** for
  reminders, **expo-image** for card pictures.

## Where things are

- `src/app/`: the screens. Each file is one address: `(tabs)/` holds the
  four tabs (`index.tsx` Home, `binders/` The Shelf and one binder
  (`[id].tsx`), `search.tsx` Card Finder, `settings.tsx`), plus
  `help.tsx`, `lists.tsx` and `decklists.tsx`.
- `src/components/`: pieces of the screens, in folders by screen
  (`binders/`, `binder/`, `search/`, `settings/`, `help/`, `home/`), plus
  shared ones (buttons, text boxes, pop-up windows).
- `src/hooks/`: shared screen behavior (theme colors, settings, who's
  signed in, shortcut keys, screen-reader messages).
- `server/`: the Express + PostgreSQL server (`routes/`, `db/` for the tables and
  the code that reads and writes them, `middleware/`, `tests/`).
- `src/lib/`: plain TypeScript with no React (binder storage, `.csv`
  files, server sync, Google Drive, Scryfall, the card-name search, prices, settings,
  reminders). A file ending in `.web.ts` is the web's version of the
  file beside it.
- `src/theme/colors.ts`: the light and dark colors.
- `assets/images/`: the app icon, pictures and store logos.
- `legacy-web/`: the old Vite website's code, kept for reference while
  the move to Expo finishes.

## Card scanner (being built)

One Expo project, two scanners (Android and the website) sharing one core.
Files ending in `.native.ts(x)` are bundled only for the phone apps, files ending
in `.web.ts(x)` only for the website; `src/lib/scanner/core/` is plain
TypeScript with no platform imports (the art fingerprint, text helpers and the
catalogue's questions). Nothing browser-only (sql.js, later Tesseract.js) is
imported from a shared or `.native` file, and nothing native (expo-sqlite, later
the camera) from a shared or `.web` file.

**The catalogue** is a SQLite database of every paper printing (with its set,
number, language, border, frame, finishes, picture, colours, type and rarity), one
256-bit art fingerprint for each illustration, and each set's symbol as a 64 x 64
bitmap. The app downloads it once and keeps it on the device, so scanning needs no
internet afterwards. It is built by a script with its own packages
(`scripts/catalogue/`):

```bash
cd scripts/catalogue
npm install                      # once
node build-catalogue.mjs         # downloads Scryfall's bulk files, fingerprints the art,
                                 # draws the set symbols, writes out/catalogue.db(.gz) + catalogue.json
                                 # (the first run takes an hour or two; reruns only do what's new)
node serve.mjs                   # shares ./out at http://localhost:4200 for trying it out
```

To make the app use a catalogue, set `EXPO_PUBLIC_CATALOGUE_URL` to the address that
serves `catalogue.json` and `catalogue.db.gz` (for example `http://localhost:4200`)
when running or building. Settings → Card catalogue downloads it (and shows what's on the
device, checks for a newer one and removes it).

**Running each platform**
- Website: `npm run dev` (development) or `npm run build` (the finished site in `dist/`).
  The website reads the catalogue with sql.js, whose two files are in `public/sqljs/`.
- Android: needs a development build (`npx eas build --profile development --platform
  android`, or a local `npx expo prebuild` and run), because `expo-sqlite` (and
  later the camera and text recognition) are native. Expo Go will not work.

Tests for the shared core (the art fingerprint, the info-line parser for both printed
layouts, set-code checking, fuzzy name matching, set-symbol scoring, narrowing the
printings and how sure a scan is): `node --test src/lib/scanner/core/*.test.ts`.

**The website's scanner** reads one full-size photo per tap (or a photo you choose from the
device) with Tesseract.js in a web worker. Its files are copies in `public/tesseract/`
(see the README there) and load only when the Scan tab opens; the camera is the browser's
`getUserMedia` and needs https. One-card mode (confirm sheet, "Wrong printing?" picker) and
stack mode (a running list, "Add N to binder") are in `src/components/scanner/`, shared with the
phone app; the matching is `src/lib/scanner/scanResolve.ts`. The site is also a PWA: `public/sw.js`
(started by `scripts/finish-web-build.js`) saves the app, the scanner's files and sql.js so it all
opens with no internet; the catalogue itself is kept in the browser's IndexedDB. To try the
built site (service worker included) with no internet: `npm run build` with
`EXPO_PUBLIC_CATALOGUE_URL` set, serve `dist/` at `/wubrgr/`, download the catalogue once,
open the Scan tab once, then stop the servers and reload. The phone app's camera and text
reading are built after the website's.

**Track card** (a button on the website's camera) finds the card without lining it up:
`src/lib/scanner/core/cardFinder.ts` finds the card's four corners in a small copy of each
frame (by how different it is from the surface under it), `core/perspective.ts` straightens it
into a flat upright picture, and the reading code then works as usual. Android can reuse both
files unchanged.

## Card data

Card information and images are provided by [Scryfall](https://scryfall.com).
WUBRG'r Binder is unofficial Fan Content permitted under the
[Wizards of the Coast Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy).
Not approved/endorsed by Wizards. Portions of the materials used are
property of Wizards of the Coast. ©Wizards of the Coast LLC.

<!-- Who made the app. It claims only the app's own code and design, never the cards -->
## Copyright

App code and design © 2026 NavyPirate83. Card names, images and symbols belong to their owners.
