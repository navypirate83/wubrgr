/* =====================================================================
   THE APP'S VERSION NUMBER AND ITS LIST OF CHANGES (plain TypeScript)
   This is the ONE place the version number and the "Latest changes" list
   live. The Home screen shows the list (see components/home/LatestChanges.tsx)
   and Settings → About shows the version number, both read from here, so
   they can never disagree.

   THE RULE: every change to the app adds an entry at the TOP of the list
   below, with the next version number. The number is X.Y.Z:
     - Z goes up for small changes (a fix, a security update): 1.0.0 → 1.0.1
     - Y goes up for bigger changes (a new feature, a reworked screen), and
       Z starts again at 0: 1.0.4 → 1.1.0
     - X goes up only when the owner of the app says a major version has
       been reached. It is never raised otherwise.
   The same number is also written in app.json ("version"), which is what
   Android records as the installed app's version: change both together.
   Each entry is written in plain words for the people using the app.
   Security updates just say "Security fixes" (no details: the list is
   public). Things only some accounts can see (PRISM, the Admin page, AI
   scanning) are not described here, because everyone reads this list.
   ===================================================================== */

// One version: its number, the day it came out (year-month-day), and what changed, one line each
export type Change = {
  version: string;
  date: string;
  lines: string[];
};

// Every version, NEWEST FIRST. Add new ones at the top.
export const CHANGES: Change[] = [
  {
    version: '2.68.0',
    date: '2026-12-28',
    lines: [
      'Behind the scenes: a new page for the app\'s owner. Nothing changes for anyone else.',
    ],
  },
  {
    version: '2.67.1',
    date: '2026-12-27',
    lines: [
      'The card scanner reads Japanese cards better, and no longer mistakes some English cards for Arabic ones.',
    ],
  },
  {
    version: '2.67.0',
    date: '2026-12-21',
    lines: [
      'A deck has a new cart button, Cards to get: a shopping list of the cards you don\'t own yet, with prices from your price store and a Copy list button (with or without set and number). You can also count the cards where you own only another version, and leave out basic lands.',
    ],
  },
  {
    version: '2.66.0',
    date: '2026-12-21',
    lines: [
      'A deck has a new Show box next to the bracket button: choose Cards I don\'t own, Versions I don\'t own or Both to hide the cards you already own and see only what you still need. The red "not in your binders" count at the end of the line of totals can be tapped to do the same.',
    ],
  },
  {
    version: '2.65.0',
    date: '2026-12-21',
    lines: [
      'Chat assistants now leave a lasting record of every tool call at the chat door: what they looked at, changed or were refused, and every undo. It is kept for a year, and undoing or deleting a deck does not erase it.',
    ],
  },
  {
    version: '2.64.1',
    date: '2026-12-20',
    lines: [
      'Help now says exactly what chat assistants do when a card is not added (it lists the reason, which is not always the deck\'s rules) and that only a card search is cut at 50 cards.',
    ],
  },
  {
    version: '2.64.0',
    date: '2026-12-19',
    lines: [
      'In a card\'s pop-up, swipe left to go to the next card and right to go back to the one before it, in the order the cards are showing (binders, lists, decks and set pages). On the website, use the right and left arrow keys.',
    ],
  },
  {
    version: '2.63.5',
    date: '2026-12-18',
    lines: [
      'Help: Format legality display now says that formats you turn off are also left out when you make a new deck.',
    ],
  },
  {
    version: '2.63.4',
    date: '2026-12-18',
    lines: [
      'Help: Settings now says plainly that the other groups appear as soon as you sign in or choose Skip login, local use only.',
    ],
  },
  {
    version: '2.63.3',
    date: '2026-12-18',
    lines: [
      'Help: Settings now tells phone users the gear is at the top right of the Home screen, and the storage bar turns red at 90% or more.',
      'Help: logging out asks whether to clear what is saved on the device, and feedback can be sent a few an hour, not a few a day.',
    ],
  },
  {
    version: '2.63.2',
    date: '2026-12-18',
    lines: [
      'Help: a new "Quick start" at the very top, with five short steps to get your first card in.',
    ],
  },
  {
    version: '2.63.1',
    date: '2026-12-18',
    lines: [
      'Help: the Chat Assistants page now says that "what are my cards worth" gives the total and the priciest cards, not the price of one card you name, and that a deck can be shown with prices.',
    ],
  },
  {
    version: '2.63.0',
    date: '2026-12-18',
    lines: [
      'Decks: the cards in a deck now start sorted by Type and then by Color. If you already picked your own sort for decks, it stays as you chose it.',
    ],
  },
  {
    version: '2.62.1',
    date: '2026-12-17',
    lines: [
      'Chat Assistants: decks built in chat now use only printed cards that are legal in the format (no banned cards, your commander\'s colors, the right number of copies and cards), and a card with no price at your choice gets a stand-in price.',
    ],
  },
  {
    version: '2.62.0',
    date: '2026-12-17',
    lines: [
      "Chat Assistants: you can ask for prices at another store (\"What would this deck cost at Card Kingdom?\"), including what Card Kingdom would pay you. Your price setting stays as it is.",
    ],
  },
  {
    version: '2.61.0',
    date: '2026-12-17',
    lines: [
      "Chat rules for a deck: basic lands don't count unless you say they should (a new tick box in the deck's chat window).",
      "You can ask the chat assistant to change a deck's rules, and each rule change now shows in the deck's chat window with an Undo.",
      "When a new rule doesn't fit cards already in the deck, they stay, and the chat assistant lists them and asks what to do.",
    ],
  },
  {
    version: '2.60.0',
    date: '2026-12-17',
    lines: [
      "Chat Assistants: Claude can now change your decks, but only if you switch it on. Settings has a new Deck editing switch (off until you turn it on), and each deck has its own switch behind a new chat button. It can change a deck's cards, commander and bracket, and make new decks; it can't delete or rename one, and a card it takes out moves to the maybe board.",
      "Each deck can have rules for chat (any card, only cards you own, or only the binders you tick, plus a budget), and the deck's chat window lists what was changed with an Undo for each.",
      "You can ask Claude \"What cards do I not own in this deck?\" and get the list with prices and a total. Decks it may change say \"Chat can edit\" on the Decks page.",
    ],
  },
  {
    version: '2.59.0',
    date: '2026-12-16',
    lines: [
      "Chat Assistants: a new group in Settings lets Claude look things up in your collection (read only, only after you press Allow), with Disconnect and four new Help pages. It can search your cards, tell you what they're worth and check a deck's bracket and combos.",
    ],
  },
  {
    version: '2.58.2',
    date: '2026-12-16',
    lines: [
      "Admin: the Health page's Services box now shows the daily combo list: how many combos it has and the day it was made.",
    ],
  },
  {
    version: '2.58.1',
    date: '2026-12-16',
    lines: [
      "Automatic sync now rests while the app is hidden, and on the website also after 5 minutes without a tap, click or key press. It catches up as soon as you come back.",
    ],
  },
  {
    version: '2.58.0',
    date: '2026-12-16',
    lines: [
      "Groundwork for letting a chat assistant, like Claude, look at your collection (read only, and only after you say yes). There is nothing to see in the app yet.",
    ],
  },
  {
    version: '2.57.0',
    date: '2026-12-16',
    lines: [
      "A set's page in the Card Finder now has the Then by part in its Sort menu, like binders, lists and decks (for example Type then Price). It is remembered on this device.",
    ],
  },
  {
    version: '2.56.1',
    date: '2026-12-16',
    lines: [
      "In the Sort menu, the Then by choice that switches it off now just says Nothing extra.",
    ],
  },
  {
    version: '2.56.0',
    date: '2026-12-16',
    lines: [
      "Sorting by color gives hybrid-mana cards a bar of their own for each pair (like R/W), after the other multicolor bars. A hybrid card that only counts as one color, or as all five, stays with those colors.",
    ],
  },
  {
    version: '2.55.1',
    date: '2026-12-16',
    lines: [
      "Sorting by color now treats the same colors as one group however they were saved (white-blue and blue-white are one bar), and always draws them in W U B R G order.",
    ],
  },
  {
    version: '2.55.0',
    date: '2026-12-16',
    lines: [
      "The Card Finder's search results now have the same List and Grid buttons as a set's page, and the zoom buttons for the grid on the website.",
    ],
  },
  {
    version: '2.54.0',
    date: '2026-12-16',
    lines: [
      "Binders, card lists and decks have a new Then by part in the Sort menu: it puts cards in order when the main sort can't tell them apart (Type then Mana value, Name then Price...). It is saved with your account.",
    ],
  },
  {
    version: '2.53.1',
    date: '2026-12-16',
    lines: [
      "Prices always show two digits after the point ($5.50, not $5.5), including the price tag under the Card Finder's filters.",
    ],
  },
  {
    version: '2.53.0',
    date: '2026-12-16',
    lines: [
      "Sorted decks, lists and binders now show how many cards are in each group, right after its name (like Creature 24), counting every copy.",
    ],
  },
  {
    version: '2.52.3',
    date: '2026-12-14',
    lines: [
      "Behind the scenes: the old MongoDB code and its one-time copy tools were removed from the server. Nothing you can see changes.",
    ],
  },
  {
    version: '2.52.2',
    date: '2026-12-14',
    lines: [
      "The deck's 'not in your binders' count now follows what is showing (the tab, a search, Game Changers only), like the other numbers on the line",
    ],
  },
  {
    version: '2.52.1',
    date: '2026-12-14',
    lines: [
      "Help corrected after checking every screen against it: Decks, Shelf, Settings, Card Finder and scanner topics (tab counts, Select all, Game Changers button, Settings groups and switches, Cards across, Filters Reset and more)",
    ],
  },
  {
    version: '2.52.0',
    date: '2026-12-14',
    lines: [
      "Ask the Help now also finds exact words (like Battlecruiser), refreshes itself when a deploy brings new Help text, and the brackets Help lists the old names and what each bracket means",
    ],
  },
  {
    version: '2.51.2',
    date: '2026-12-14',
    lines: [
      "The Ask the Help search now knows about the combo check, the bracket update and the Health page changes",
    ],
  },
  {
    version: '2.51.1',
    date: '2026-12-14',
    lines: [
      "With Game Changers only on, the card count line above a Commander deck's cards no longer counts the commander.",
    ],
  },
  {
    version: '2.51.0',
    date: '2026-12-14',
    lines: [
      "The admin Health page's Services box now shows Commander Spellbook (the combo check), with a Busy state when it is refusing requests.",
    ],
  },
  {
    version: '2.50.0',
    date: '2026-12-14',
    lines: [
      "A Commander deck's Stats screen now has a Combos box listing its two-card combos (after What stands out on a phone, at the top of the right column on a wide window), and What stands out counts them.",
    ],
  },
  {
    version: '2.49.2',
    date: '2026-12-14',
    lines: [
      "Small behind-the-scenes fix.",
    ],
  },
  {
    version: '2.49.1',
    date: '2026-12-14',
    lines: [
      "Small behind-the-scenes fix.",
    ],
  },
  {
    version: '2.49.0',
    date: '2026-12-14',
    lines: [
      "Commander decks can now be checked for two-card combos: open a deck's Power bracket window and a line says whether it has any (they need Bracket 4 or higher), with a list of them. The check can be turned off in Settings (Check decks for combos), which needs an account.",
    ],
  },
  {
    version: '2.48.2',
    date: '2026-12-14',
    lines: [
      "Help: the Health page's Recent errors now explained.",
    ],
  },
  {
    version: '2.48.1',
    date: '2026-12-14',
    lines: [
      "Small behind-the-scenes fix.",
    ],
  },
  {
    version: '2.48.0',
    date: '2026-12-14',
    lines: [
      "Commander Brackets follow Wizards' 14 December update: the brackets are now Exhibition, Battlecruiser, Clash, High-Power and Unlimited. A deck with 7 or more Game Changers, or 4 or more fast mana cards, can only be Bracket 5, and fast mana cards make a deck at least Bracket 4.",
    ],
  },
  {
    version: '2.47.0',
    date: '2026-12-14',
    lines: [
      "The Card Finder's View on Scryfall link is now a round Scryfall button beside Flip card and Foil, the same size as the + button.",
    ],
  },
  {
    version: '2.46.3',
    date: '2026-12-14',
    lines: [
      "On a phone the Card Finder's rules text box now sits just above the prices (on a wide window it stays under the card's name).",
    ],
  },
  {
    version: '2.46.2',
    date: '2026-12-14',
    lines: [
      "On the Card Finder the card's rules text is now a small box under its name (above the prices on a phone, under View on Scryfall on a wide window), and Prices are back above Notes and Rules.",
    ],
  },
  {
    version: '2.46.1',
    date: '2026-12-14',
    lines: [
      "TCGplayer's High price is no longer shown on the Card Finder or offered under Price to show under cards (its numbers were often wrong). Anyone who had picked it now sees Market.",
    ],
  },
  {
    version: '2.46.0',
    date: '2026-12-14',
    lines: [
      "The Card Finder's Notes and Rules box now starts with what the card does (its rules text, each side of a two-sided card under its name), and the box sits above the prices.",
    ],
  },
  {
    version: '2.45.1',
    date: '2026-12-14',
    lines: [
      "The side menu now lights up Settings while you are on the Admin Health page, as it already did for People.",
    ],
  },
  {
    version: '2.45.0',
    date: '2026-12-14',
    lines: [
      "Page widths: on a wide screen every page now uses one of four named widths (narrow, reading, standard, wide), so pages of the same kind line up. Sign in, Settings, Admin, Health and Deck stats are a little wider; phones are unchanged.",
    ],
  },
  {
    version: '2.44.0',
    date: '2026-12-14',
    lines: [
      "Buttons, step 4: the X that closes a notice or a scanner sheet is now the same shared X used by pop-up windows.",
    ],
  },
  {
    version: '2.43.0',
    date: '2026-12-14',
    lines: [
      "Buttons, step 3: one shared segmented bar (the rounded bar of side-by-side choices) now serves the theme choice, the price store, the scanner's settings and the Admin People | Health switch.",
    ],
  },
  {
    version: '2.42.0',
    date: '2026-12-14',
    lines: [
      "Buttons, step 2: one shared − / + stepper now sits behind the copies number on the card screen, the Move and Add to list windows, the scanner's confirm sheet and the binder's zoom buttons. (The small bar over a card in a binder keeps its own dark look.)",
    ],
  },
  {
    version: '2.41.0',
    date: '2026-12-14',
    lines: [
      "Buttons, step 1: the shared Button now has compact and tall sizes, and the Filters sheet, the About crash buttons and the scanner's notices use it instead of their own copies.",
    ],
  },
  {
    version: '2.40.0',
    date: '2026-12-14',
    lines: [
      "The two Admin pages (People and Health) now share one layout: a People | Health switch at the top of each, matching box titles and spacing, and the database size is now a bar on the Health page. Their text sizes and corners use the app's named sizes too.",
    ],
  },
  {
    version: '2.39.0',
    date: '2026-12-14',
    lines: [
      "Pop-ups now share one close button (the X) in the windows, the picker sheets and the Card Finder's Filters, and one shared dimming behind them.",
    ],
  },
  {
    version: '2.38.0',
    date: '2026-12-14',
    lines: [
      "Corner roundness, step 3: the Card Finder, shelf, list and deck screens now use the five named roundnesses, finishing the set. (The Admin and Health pages are not changed yet.)",
    ],
  },
  {
    version: '2.37.0',
    date: '2026-12-14',
    lines: [
      "Corner roundness, step 2: binders, the card screen, the Card Finder, decks, lists, Settings, Help, the scanner and shared links now use the five named roundnesses.",
    ],
  },
  {
    version: '2.36.0',
    date: '2026-12-14',
    lines: [
      "Corner roundness: the app now has five named roundnesses (tiny, small, medium, large, pill) instead of about twenty hand-typed ones. This first step covers the pop-up windows, the side menu, progress bars and the shelf sort button.",
    ],
  },
  {
    version: '2.35.0',
    date: '2026-12-14',
    lines: [
      "Text sizes, step 5: the Home, Settings, Help, Card Finder, shelf, list, deck and sign-in screens now use the five named sizes, finishing the scale. (The Admin and Health pages are not changed yet.)",
    ],
  },
  {
    version: '2.34.0',
    date: '2026-12-14',
    lines: [
      "Text sizes, step 4: the scanner's windows and lists now use the five named sizes.",
    ],
  },
  {
    version: '2.33.0',
    date: '2026-12-14',
    lines: [
      "Text sizes, step 3: the Card Finder (search, filters, set lists, prices, version pictures) and everything inside a deck (stats, tokens, command zone, search) now use the five named sizes.",
    ],
  },
  {
    version: '2.32.0',
    date: '2026-12-14',
    lines: [
      "Text sizes, step 2: binders, the card screen, pop-up dialogs, Settings, Help search, the Home panels and shared links now use the five named sizes.",
    ],
  },
  {
    version: '2.31.0',
    date: '2026-12-14',
    lines: [
      "Text sizes: the app now uses five named sizes (title, heading, body, small, caption) instead of eighteen. This first step covers the shared pieces: buttons, pop-up windows, the side menu, text boxes and the header. Most text is about one pixel bigger.",
    ],
  },
  {
    version: '2.30.0',
    date: '2026-12-14',
    lines: [
      "A shared link now shows the same friendly panel as the rest of the app while it loads, when it is no longer shared, when it can't be loaded (with Try again), and when a search finds nothing (with Clear search).",
    ],
  },
  {
    version: '2.29.0',
    date: '2026-12-14',
    lines: [
      "The Binders, Lists and Decks pages now show the same friendly panel as the Card Finder when you have none yet, and while your account is loading or can't be reached (with a Try again button).",
    ],
  },
  {
    version: '2.28.0',
    date: '2026-12-14',
    lines: [
      "A deck with nothing to show (no cards yet, an empty sideboard or maybe board, no Game Changers, or a search with no match) now shows the same friendly panel as the Card Finder, with a \"Clear search\" button when a search finds nothing.",
    ],
  },
  {
    version: '2.27.0',
    date: '2026-12-14',
    lines: [
      "A list with no cards, or no card matching your search, now shows the same friendly panel as the Card Finder, with a \"Clear search\" button when a search finds nothing.",
    ],
  },
  {
    version: '2.26.0',
    date: '2026-12-14',
    lines: [
      "A binder with no cards, or no card matching your search, now shows the same friendly panel as the Card Finder: a picture, a title and what to do next. When a search finds nothing there is a \"Clear search\" button.",
    ],
  },
  {
    version: '2.25.0',
    date: '2026-12-14',
    lines: [
      "Card Finder: the picture results now look and behave like a binder's grid, with the set symbol, set code and number under each card, the same spacing, and pinch-to-zoom on a touch screen.",
      "A card whose picture can't be downloaded now shows its name on its tile in binders, lists and decks too, not only in the Card Finder.",
    ],
  },
  {
    version: '2.24.0',
    date: '2026-12-14',
    lines: [
      "Card Finder: the picture results now fill the screen from side to side, like a binder's grid, with the same number of cards across (the one you set in Settings or by zooming a binder).",
    ],
  },
  {
    version: '2.23.0',
    date: '2026-12-13',
    lines: [
      "Admin: the Health page now has a Services box that says whether the database, Scryfall's search and card pictures, and file storage are answering.",
    ],
  },
  {
    version: '2.22.2',
    date: '2026-12-12',
    lines: [
      "A safety check for syncing: if a binder goes missing from the list on a device but its cards are still stored there, the sync no longer deletes the copy in your account. (Fixes a case seen in testing where a binder and its cards could be lost from the account.)",
    ],
  },
  {
    version: '2.22.1',
    date: '2026-12-12',
    lines: [
      "In the Card Finder, a card whose picture can't be downloaded now shows its name on the tile instead of a blank grey box, so you can still tell which card it is and tap it.",
    ],
  },
  {
    version: '2.22.0',
    date: '2026-12-12',
    lines: [
      "The share window now has Save as picture. It saves the QR code as a .png picture (the website), or opens the Share menu so you can save it or send it (the phone app, which gets it with the next Android build). Print it or show it on a screen so anyone can scan it.",
    ],
  },
  {
    version: '2.21.1',
    date: '2026-12-12',
    lines: [
      "The Help search box now says how many written answers you have left today, for whichever search is switched on, and says so plainly when none are left or when everyone's shared limit has run out. You can now ask 15 Magic rules questions a day with a written answer (up from 10); after that you still get the matching rules.",
    ],
  },
  {
    version: '2.21.0',
    date: '2026-12-12',
    lines: [
      "The Help screen has a new switch under its search box, Search the Magic rules. Turn it on and you can ask a Magic: The Gathering rules question, like \"What does trample do?\", and get a short answer that names the rule it came from, with the rule text under it. It says so when the rules don't cover the question. Turn it off to search the app's own Help as before. The rules come from an outside source, so they are unofficial, and rules answers have their own daily limit.",
    ],
  },
  {
    version: '2.20.2',
    date: '2026-12-11',
    lines: [
      "The phone's scanner Track card now redraws its outline only when the card really moves, which should make the screen smoother and less likely to freeze. With the scan timings switched on, the line after each tracked scan also says how many looks a second Track was making. (Phone app only: it arrives with the next Android build.)",
    ],
  },
  {
    version: '2.20.1',
    date: '2026-12-11',
    lines: [
      "The phone's scanner takes its quicker, smaller photos again, so each scan should come back sooner. If the camera ever has trouble with them, it switches itself back to the plain settings. (Phone app only: it arrives with the next Android build.)",
    ],
  },
  {
    version: '2.20.0',
    date: '2026-12-10',
    lines: [
      "Binders, Lists and Decks now pick things the same way: tap the new Select button beside Sort (or hold one, or Ctrl+click) and tap what you want. Everything gets a circle, and one bar at the top has Edit, Copy, Share, Reset, Delete and Done, always in the same places.",
      "Lists and Decks can now be copied, like binders. Holding a deck now picks it, instead of opening a pop-up. The red + hides while you are picking.",
    ],
  },
  {
    version: '2.19.5',
    date: '2026-12-10',
    lines: [
      "The Check button at the top of a deck is now just a mark: a green check when the deck is fine, a red X when something needs a look. Tap it for the list.",
    ],
  },
  {
    version: '2.19.4',
    date: '2026-12-10',
    lines: [
      "The two buttons at the top of a deck are now just called Check and Stats.",
    ],
  },
  {
    version: '2.19.3',
    date: '2026-12-09',
    lines: [
      "Fixed: Deck check missed cards outside your commander's colors, because many cards were saved as colorless. Cards are now saved with their real colors, and the cards already in your decks are corrected the next time you open each deck.",
    ],
  },
  {
    version: '2.19.2',
    date: '2026-12-09',
    lines: [
      "Fixed: on the Decks page, sorted by format, the bracket groups under Commander could swap places when you renamed a deck. They now always go Bracket 5 down to Bracket 1, then Not rated.",
    ],
  },
  {
    version: '2.19.1',
    date: '2026-12-09',
    lines: [
      "Deck stats is now a button right beside Deck check at the top of a deck, where it is easier to find.",
      "On the Deck stats screen the Decks button is lit up, and tapping it takes you back to the deck you were in.",
    ],
  },
  {
    version: '2.19.0',
    date: '2026-12-09',
    lines: [
      "Deck stats: every deck now has a Stats button. It shows how many cards cost each amount, the card types, the colors, the rarities, and what the whole deck costs.",
      "Deck stats also lists the tokens your deck will need, each one from the same set as the card that makes it. Cards that make a copy of something are listed under Copy, and tokens that have no card made for them are called out.",
    ],
  },
  {
    version: '2.18.0',
    date: '2026-12-09',
    lines: [
      "Ask the Help: every answer now names the exact part of the Help it came from. Tap it to go there.",
      "Security fixes.",
    ],
  },
  {
    version: '2.17.0',
    date: '2026-12-08',
    lines: [
      "On a wide screen, Help splits in two: Ask the Help, example questions and the list of sections on the left, the instructions on the right.",
    ],
  },
  {
    version: '2.16.2',
    date: '2026-12-08',
    lines: [
      "Fixed: some cards, mostly from The List, showed no price and were left out of totals.",
    ],
  },
  {
    version: '2.16.1',
    date: '2026-12-08',
    lines: [
      "Shared decks: cards are now grouped by the way you sort them, the command zone stays on top, and the sideboard has its own tab.",
    ],
  },
  {
    version: '2.16.0',
    date: '2026-12-08',
    lines: [
      "Binders have no pages or size limit of their own any more: only your account's storage limit applies. Your cards stay in the same order.",
      "Fixed: pressing + in the Card Finder after opening a card from a binder no longer replaces that card. It adds one more copy, or adds the new printing beside it.",
      "The + in the Card Finder now adds one more copy when the binder already has that printing, instead of a second entry.",
      "Help is easier to search: shorter sections with clearer headings, and new ones on using the app offline, getting it on your phone and what to try when the scanner will not read a card.",
      "Ask the Help now gives a short written answer, with the matching sections under it. It says so when the Help does not cover your question.",
      "Help and Ask the Help explain sharing much better: what friends see, whether they can change anything, updates, stopping, and fixing problems.",
      "Security fixes.",
      "Inside a deck, Main deck, Sideboard and Maybe are now tabs, and drop-down lists open over them.",
      "Fixed: pressing Use on this device only could stop the app with an error.",
      "Shared pages have a store box beside Sort, so visitors can choose whose prices they see.",
      "Shared pages have a Headers switch, to show or hide the bars between groups of cards.",
      "Every on/off switch now looks the same: a teal knob when it is on.",
      "Pop-ups with no Close button, including the card screen, now have an X in the upper right corner.",
      "The Android app download now says which version you are getting.",
      "In a deck, the commander's card is bigger, with Change and Move to deck beside it.",
    ],
  },
  {
    version: '2.15.0',
    date: '2026-12-07',
    lines: [
      "Home: a link to download the Android app, and the app now tells you when a newer one is ready.",
      "Binders, Lists and Decks have a new Sort choice, Shared: the ones you are sharing come first, in the order you shared them.",
      "Share a binder, list or deck with a QR code: others can look, with no app or account needed.",
      "Fixed: a list with its own color or symbol no longer shows as waiting to be saved.",
      "Grid view on a phone: you can now zoom out to 6 cards across (it was 4).",
      "Binders, Lists and Decks are now added with the red + in the bottom corner, like cards inside a binder.",
      "Lists: one New list window with an optional import, and Cancel now really cancels.",
      "Card Finder: the search box is now at the top, above the Cards and Sets tabs, and looks the same on both.",
      "Lists are now shown as spiral notebooks, laid out like your binders.",
      "Hold a finger or the mouse button on a binder or notebook to pick it.",
      "Every search bar at the top of a screen now looks the same and sits in the same place.",
      "Sorting: removed \"My own order\" and the binders' cover colour sort.",
      "Lists can have a cover color, a symbol and the name up the left side, like binders.",
      "Binders and Lists have the same sorts, including Recently opened.",
    ],
  },
  {
    version: '2.14.1',
    date: '2026-12-07',
    lines: [
      "Settings, About: added a copyright line for the app.",
    ],
  },
  {
    version: '2.14.0',
    date: '2026-12-07',
    lines: [
      "Prices are now remembered on your device, so binders open already priced and in your chosen order.",
      "New prices are saved quietly and show the next time you open a screen, so nothing moves while you look.",
    ],
  },
  {
    version: '2.13.0',
    date: '2026-12-06',
    lines: [
      "Help: signed in, you can now ask a question in your own words in the Ask the Help box, and it finds the closest sections.",
      "Help: the card scanner has its own section, and some words that had run together are fixed.",
    ],
  },
  {
    version: '2.12.0',
    date: '2026-12-06',
    lines: [
      "Admin: tapping a person now shows how much storage their cards take, in the same bar as the top of Settings.",
    ],
  },
  {
    version: '2.11.2',
    date: '2026-12-06',
    lines: [
      "Binders: holding one now only picks it. The second hold that opened a separate Edit, Copy and Delete pop-up (and the mouse right-click menu) is gone; the bar at the top does all of that.",
    ],
  },
  {
    version: '2.11.1',
    date: '2026-12-06',
    lines: [
      "Fixed: holding a binder with a finger to pick it, then letting go, no longer un-picks it. The Edit, Copy and Delete bar now stays up.",
    ],
  },
  {
    version: '2.11.0',
    date: '2026-12-06',
    lines: [
      "Behind-the-scenes improvements: the server now keeps a careful record of its own health, so problems can be found and fixed faster.",
    ],
  },
  {
    version: '2.10.0',
    date: '2026-12-05',
    lines: [
      "On a phone, Help is now the last icon along the bottom, and it opens the instructions for the screen you are on. Settings moves to a gear at the top of the Home screen.",
      "Screens no longer have a Help button in their top bar, which leaves more room there for their own buttons. (On a wide window, the side menu is unchanged.)",
    ],
  },
  {
    version: '2.9.0',
    date: '2026-12-05',
    lines: [
      "New: Filters in the Card Finder. Narrow the cards by color or color identity, card type, mana value, rarity, rules text, power and toughness, set, format, finish and look, price and artist, and see how many cards match.",
      "In the Card Finder's search box you can now also type Scryfall's search words, like t:elf or mv<=3.",
    ],
  },
  {
    version: '2.8.1',
    date: '2026-12-04',
    lines: [
      "Fixed: adding a card from the Card Finder no longer shows binders as full. A binder with no room left now gets another page.",
    ],
  },
  {
    version: '2.8.0',
    date: '2026-12-04',
    lines: [
      "New: a Send feedback button in Settings (About) and at the bottom of Help. Type what you think (a username and an email are optional) and it is sent straight to the developer, whether or not you are logged in.",
      "Binder properties no longer asks for a number of pages. A binder simply grows as you add cards.",
    ],
  },
  {
    version: '2.7.6',
    date: '2026-12-04',
    lines: [
      "Updated the parts the app is built from (Expo, the language it is written in, and smaller pieces) to their newest tested versions. Nothing you can see changes.",
    ],
  },
  {
    version: '2.7.5',
    date: '2026-12-04',
    lines: [
      'Security fixes.',
      "The server now keeps everyone's data in a PostgreSQL database instead of MongoDB. Nothing you can see changes.",
    ],
  },
  {
    version: '2.7.4',
    date: '2026-12-03',
    lines: [
      "Behind the scenes: the old pages-of-pockets code (page turning, dragging cards between pockets, Clean-up, Go to page) was removed from the binder screen. Nothing you can see changes.",
      "Lists can now be sorted by Value (Most valuable first), with each list's worth shown under its name.",
      "If syncing doesn't finish right after you log in, a banner at the top of The Shelf says so (with Try again) instead of a pop-up.",
      "Binder names can now be up to 40 characters across the front of the cover (wrapping onto a few lines) or up to 60 along the spine, as you choose for each binder. The cover symbol moved to the lower right corner.",
      "The Shelf's binders now sort by Name, Newest, Value, Cards, Cover colour or Cover symbol. Binders can't be dragged to a new spot any more: holding one picks it, and the bar at the top has Edit (greyed when several are picked), Copy, Reset value and Delete.",
      "A storage bar at the top of Settings (when logged in) shows how much of your account's room your cards use.",
      "On Android, the Back button in the Card Finder now does exactly what the header arrow does (it went to a different page before).",
      "Copies of one printing in different conditions (or etched against plain foil) now stay as separate entries in a binder or list, with a small NM / LP / ... badge when they sit side by side. Adding a card always adds a Near Mint copy.",
      "The phone scanner's Auto scan button is gone; Track card does the same job and matches the website.",
      "Decks: cards that break a rule of the format (banned, too many copies, outside the commander's colors) now have a teal border and a \"!\". A new Deck check button lists them, and shows the commander's color identity.",
      "The Grid now shows a number of cards across that you choose (pinch, the − and + buttons, or Settings → Cards across: 1 to 4 on a phone, 2 to 12 on a wide screen). It replaces the binder slot layout settings.",
      "The Binder view (pages of pockets) is gone: binders now open as a Grid, with List and Grid buttons. Every card keeps its saved place underneath, so nothing is lost.",
      "When an account is deleted, your other devices now say \"This account was deleted\" and clear what they held of it.",
      "You can now own up to 999 copies of a card in one binder, list or deck entry (it was 99).",
      "Moving only some copies of a card from a list to a binder now leaves the other copies on the list (before, the whole card left the list).",
      "List and deck files now keep a card's etched finish and its condition, and importing a file brings them back.",
      "Importing a deck now keeps its Maybe board (from this app's .CSV or .TXT files, Moxfield and Archidekt).",
      "Importing a sideboard into a format with no sideboard, like Commander, now puts those cards on the Maybe board and says so.",
      "Changing a card's printing or finish now restarts its \"price when added\" from today's price, since it is a different card.",
      "A deck's card count on the Decks screen no longer counts Maybe-board cards.",
      "Reset device memory now stops, and removes nothing, when your latest changes can't be sent to your account (for example with no internet).",
    ],
  },
  {
    version: '2.7.3',
    date: '2026-12-03',
    lines: [
      "Binder search results now show the casting cost, set symbol, set code and card number instead of the page number.",
      "On a computer, pressing any key now stops the found card's glow, as Help says.",
      "Help now matches the app in many places (Settings, decks, keys, downloads, passwords and more).",
      "Decks now show a check mark beside their name, like binders and lists do.",
      "In the Card Finder, adding a card to a list that already has it now adds one more copy.",
      "Reset device memory now empties the scanner's waiting list too.",
      "The Esc key now drops your picks on lists, decks and cards too (it already did for binders).",
      "Adding a card to a deck from the Card Finder now asks which part it goes on (main deck, sideboard or maybe board), and warns about banned cards and full decks like the other ways of adding do.",
      "Searching \"All sets\" on a set page now lists every printing of a card, not just the first 50.",
      "In a deck, the Add box closes and empties after you add a card.",
      "A big first upload of many binders now slows down by itself so the server doesn't refuse it, and one binder the server refuses no longer stops your lists and decks from saving.",
      "The \"Sync\" line in the side menu now updates by itself.",
      "If your account refuses a save, a pop-up now says so (once each time you open the app). If something saved on the device can't be read, a pop-up says that too. Changes are sent to your account every 30 seconds, which uses less data.",
    ],
  },
  {
    version: '2.7.2',
    date: '2026-12-01',
    lines: ["Removed the messages that talked about Google Drive. Deleting a binder or list now says plainly that it can't be undone."],
  },
  {
    version: '2.7.1',
    date: '2026-11-30',
    lines: ['If your account can\'t be loaded, the app now says "Couldn\'t reach your account" with Try again, instead of showing an empty shelf as synced.'],
  },
  {
    version: '2.7.0',
    date: '2026-11-30',
    lines: ['Small improvements.'],
  },
  {
    version: '2.6.0',
    date: '2026-11-29',
    lines: [
      'Searching a binder, list or deck in List or Grid view: press Return to scroll to the card, which pulses so you can spot it.',
    ],
  },
  {
    version: '2.5.1',
    date: '2026-11-29',
    lines: [
      'Help now keeps the bottom tabs or side menu on screen, so you can go anywhere from it.',
    ],
  },
  {
    version: '2.5.0',
    date: '2026-11-29',
    lines: [
      'The Google Drive backup is hidden for now. Your binders stay on this device, and in your account when you are logged in. Nothing in your Google Drive is touched.',
      'Reset device memory now says everything it removes, and warns when it cannot be undone.',
    ],
  },
  {
    version: '2.4.4',
    date: '2026-11-29',
    lines: [
      'Settings → About and Help now mark version numbers "dev" too.',
    ],
  },
  {
    version: '2.4.3',
    date: '2026-11-29',
    lines: [
      'Version numbers here are now marked "dev", as the app is still being developed.',
    ],
  },
  {
    version: '2.4.2',
    date: '2026-11-29',
    lines: [
      "The scanner now warns you that it can't work without the card catalogue if you choose not to download it.",
      'Fixed: a card catalogue downloaded from Settings is picked up by the scanner right away.',
    ],
  },
  {
    version: '2.4.1',
    date: '2026-11-29',
    lines: [
      'Fixed: in the app installed from the browser, swiping back a few times could leave the app. Each swipe now goes back one page, until you reach the first one.',
    ],
  },
  {
    version: '2.4.0',
    date: '2026-11-29',
    lines: [
      'Back now returns to the page exactly as you left it: scrolled to the same spot, with your search, view and binder page as they were.',
    ],
  },
  {
    version: '2.3.0',
    date: '2026-11-27',
    lines: [
      'Cards are added to a deck, not moved: with cards selected in a binder or a list, the button is now "Move / Add", and "Add to a deck" puts one copy of each card in the deck while the cards stay where they are.',
      'Adding several cards to a deck lets you pick the board (Main deck, Sideboard or Maybe) and asks one question about any that are banned, already in the deck as often as allowed, or would make the deck too big: Cancel, Skip those or Add all.',
      'Adding one card to a deck can now go to the Maybe board too, and asks first if the main deck would get too big.',
      'In a binder, a card\'s list button now moves it to a list (it leaves the binder; with several copies it asks how many).',
      'On the website, the browser\'s Back button does the same as the back arrow.',
    ],
  },
  {
    version: '2.2.1',
    date: '2026-11-27',
    lines: [
      'Moving cards now tells you if the place they came from could not be saved (the cards are then in both places), instead of saying it worked.',
      'About and Help show the server\'s own address, api.navypirate83.com.',
      'The scanner\'s background helper file is rebuilt every time the website is published, so it can no longer fall behind.',
    ],
  },
  {
    version: '2.2.0',
    date: '2026-11-27',
    lines: [
      'The card scanner shows prices: beside the set and number on each card in the scanned list, and under the rarity in a scanned card\'s window, with the price store\'s icon.',
      'On a computer, Ctrl+click (Cmd+click on a Mac) picks several cards inside a binder, list or deck, and several lists or decks on their shelves. With a mouse, holding a card no longer selects it.',
    ],
  },
  {
    version: '2.1.1',
    date: '2026-11-27',
    lines: [
      'Every search box now has an X at its right end to empty it with one tap.',
      'In the Card Finder, the rows in the list of sets are slimmer, so more sets fit on the screen.',
    ],
  },
  {
    version: '2.1.0',
    date: '2026-11-27',
    lines: [
      'In the Card Finder, tapping a card on a set\'s page now opens the same card pop-up as in a binder, with buttons to add it to a binder, a list or a deck. Tap the picture to open it in the Card Finder.',
      'A set\'s page has a card search, for that set or for all sets.',
    ],
  },
  {
    version: '2.0.3',
    date: '2026-11-27',
    lines: [
      'When you are logged in, the price you pick under Price to show under cards now follows your account to your other devices.',
      'Binder files downloaded from your account include the Added prices column.',
    ],
  },
  {
    version: '2.0.2',
    date: '2026-11-27',
    lines: [
      'In a wide window, the Card Finder keeps the card in place and scrolls only the details beside it.',
      "TCGplayer's High price is now listed above Mid.",
    ],
  },
  {
    version: '2.0.1',
    date: '2026-11-26',
    lines: ['TCGplayer now has a High price too, on the Card Finder and as a choice under Price to show under cards.'],
  },
  {
    version: '2.0.0',
    date: '2026-11-26',
    lines: [
      "Pick which price you see: under Settings, Price store, there's now Price to show under cards. TCGplayer has Market, Mid and Low; Card Kingdom has Retail and Buy; Cardmarket has Trend, Low and 30-day average.",
      'The price you pick is shown under your cards and used for totals, price sorting and how much a card has changed.',
      "Every card you add now saves all of those prices from that day. Cards you already had keep their price, and the others start from today, marked with the date.",
      "The Card Finder's prices are above Notes and Rules, with a tab for each store. In a wide window the card is on the left and everything about it on the right.",
      'Prices are refreshed once a day, and Card Kingdom prices load much faster.',
    ],
  },
  {
    version: '1.9.1',
    date: '2026-11-25',
    lines: [
      "A set's cards in the Card Finder can now be sorted \"Owned first\" (the cards in your binders first, then the ones you don't have; flip it for the missing ones first), with Owned and Not owned header bars.",
      "A third view on a set's page, the checklist grid (the tick-box button): a grid that grays out the cards you don't own and puts a small \"×2\" tag on the ones you have. Foils count as owned; cards on lists and in decks don't.",
      "A set's grid views now stretch with the browser window, like a binder's grid.",
    ],
  },
  {
    version: '1.9.0',
    date: '2026-11-25',
    lines: [
      "New \"Trainer\" right (given on the Admin page; Admins have it). On the website, a trainer's scanner sends the photos it wasn't sure about, the ones where you changed the printing or language, and the ones it couldn't read to the server automatically, to train the scanner with later. Marking a card foil doesn't count.",
      "In a trainer's scanned list every card has a small \"Wrong\" box: tap it on a card the scanner got wrong, and its photo is sent as well and the card comes off the list, like the cross does.",
    ],
  },
  {
    version: '1.8.6',
    date: '2026-11-25',
    lines: ["The scanner now opens in Stack mode (one card after another onto the list) instead of One card. Tap One card to scan a single card at a time."],
  },
  {
    version: '1.8.5',
    date: '2026-11-24',
    lines: ["The sort on a set's cards in the Card Finder now has \"Card number\" (the order of the set, lowest first, or highest first when flipped) in place of \"Price change\"."],
  },
  {
    version: '1.8.4',
    date: '2026-11-24',
    lines: ["The sort on a set's cards in the Card Finder no longer offers \"Price change\" (Gainers/Losers), because price changes aren't tracked for every card in every set. A saved choice of it goes back to A to Z."],
  },
  {
    version: '1.8.3',
    date: '2026-11-24',
    lines: ["The magnifying glass (Card Finder) now takes you back to the last place you were in it, like the Shelf button does: the Cards tab, the list of sets, or the set you were looking in."],
  },
  {
    version: '1.8.2',
    date: '2026-11-24',
    lines: ["In the Card Finder's Sets tab, the List or Grid view and the sort you pick on a set's cards are now remembered on this device, so every set opens the way you left the last one, even after closing the app."],
  },
  {
    version: '1.8.1',
    date: '2026-11-24',
    lines: [
      "In the Card Finder, the back arrow at the top now steps back through the Sets tab like any other page: from a card to its set's cards, and from a set's cards to the list of sets. The \"Back to (the set)\" and \"Sets\" links are gone. Tapping the Sets tab while looking inside a set goes to the list of sets.",
      "Tapping the + in a binder, list or deck always opens the Card Finder on the Cards tab.",
    ],
  },
  {
    version: '1.8.0',
    date: '2026-11-24',
    lines: [
      "The Card Finder now has two tabs at the top: Cards (the search, just as it was) and Sets.",
      "Sets lists every set, newest release first, with its symbol, name, code, how many cards it has and its release date. Type in the search box above the list to find a set: it forgives typos and part-words (\"bloomburo\", \"trek cmdr\").",
      "Tap a set to see all its cards as a list or a grid, with the same Sort button as a binder (without Newest added). Tap a card to open it; Back to (the set) brings you back to the set's cards.",
      "A set that came with extras (tokens, Commander decks, Timeshifts, promos, art cards) has a small arrow at the end of its row. Tap it to show them right under the set, and tap it again to hide them. A Commander set's own tokens sit under it. Searching for \"tokens\" opens the sets that have them.",
    ],
  },
  {
    version: '1.7.7',
    date: '2026-11-24',
    lines: ["The thin line under each card in the Grid view is one point bigger, so it is easier to read."],
  },
  {
    version: '1.7.6',
    date: '2026-11-24',
    lines: ["In the Grid view, each card now has a thin line under its picture: the set symbol in its rarity colour, the set code and number, then the price store's symbol and the price of one copy. On small pictures the set code and store symbol drop away first, then the number, so the price always stays."],
  },
  {
    version: '1.7.5',
    date: '2026-11-24',
    lines: ["The icons in a card's window (in a binder, a list or a deck) now have a small word under each one: Edit, Move, Add, Delete, and in a deck Main deck, Sideboard, Maybe and Commander (or Oathbreaker, Signature or Background)."],
  },
  {
    version: '1.7.4',
    date: '2026-11-24',
    lines: ["On the Shelf, Lists and Decks pages, the floating bar for picked binders, lists or decks now sits over the search box and the Add buttons instead of floating above them, so nothing is left peeking out beside it."],
  },
  {
    version: '1.7.3',
    date: '2026-11-24',
    lines: [
      "On the Shelf, a held binder now has five small boxes along the top: Edit, Copy, Reset value, Delete and Select multiple. Dropping a binder on Select multiple starts picking several binders (tap more to pick them), with a floating bar at the top for Edit, Copy, Reset value and Delete. The Lists and Decks pages have Select multiple too, in a held list's or deck's options.",
      "Reset value makes the price every card in a binder or list was added at become today's price, so the % change starts again from 0. It asks first and can't be undone.",
      "Holding a binder near the top or bottom edge of the Shelf now scrolls the shelf by itself.",
    ],
  },
  {
    version: '1.7.2',
    date: '2026-11-24',
    lines: ["With cards selected in a binder or a list, Move to now offers Binder, List and Deck, each opening its own list to choose from. Cards moved to a deck go on its Maybe board."],
  },
  {
    version: '1.7.1',
    date: '2026-11-24',
    lines: ["The bar with Move to and Delete that shows while cards are selected now floats over the search box and the buttons under it, so the list of cards no longer jumps down when you select a card."],
  },
  {
    version: '1.7.0',
    date: '2026-11-24',
    lines: ["Press and hold a card to select it, then tap other cards to select more: in a deck's Main deck, Sideboard and Maybe lists, a binder's List and Grid views, and lists. Picked cards are highlighted with an orange check, and a bar at the top has Move to and a red Delete (which asks once), so it also works for deleting many cards at once. This replaces the Maybe board's Pick cards to move button."],
  },
  {
    version: '1.6.0',
    date: '2026-11-24',
    lines: [
      "Decks have a new Maybe board, a third button beside Main deck and Sideboard, for cards you are only thinking about. Cards on it do not count towards the deck's size, legality, power bracket or price. A card's screen can move it between the main deck, the sideboard and the maybe board, a move into a full main deck asks first, and Pick cards to move lets you move several at once.",
      "In the scanner, Add to collection now has pictures of a binder, a list and a deck at the top, and each list starts with + Binder, + List or + Deck to make a new one. Scanned cards go to a binder or list as before, or onto a deck's Maybe board.",
    ],
  },
  {
    version: '1.5.3',
    date: '2026-11-23',
    lines: ["In the scanner's Stack list, tapping a card now opens its window in front of the list instead of behind it, so a card can be changed without leaving the list. Tapping outside the window closes just the window."],
  },
  {
    version: '1.5.2',
    date: '2026-11-23',
    lines: ["On a phone, a binder on the Shelf now shows its card count on one line and the price store icon with its worth on the next, and in the List view the copies bar moves under the card's name so the name and the three price lines have room."],
  },
  {
    version: '1.5.1',
    date: '2026-11-23',
    lines: ['In the scanner, the "Which printing?" screen now has a finish button (not foil, foil or etched) beside the Use button, so a card can be set as foil while its printing is chosen.'],
  },
  {
    version: '1.5.0',
    date: '2026-11-23',
    lines: [
      "In the List view of a binder, list or deck, each card's price is now three lines: today's price, then how many percent it has changed since the card was added (green with a + when it went up, red with a - when it went down), then the price it had when it was added. The − 3 + bar stays in the middle of the row.",
      "On the Shelf, each binder now shows a dot, your price store's icon and what its cards are worth, after its card count.",
      'New sort: Price change. In a binder, list or deck, the sort button has Gainers (the card whose price has gone up the most, in percent, since you added it comes first) and, tapped again, Losers. On the Shelf, binders can be sorted the same way by how much all their cards have moved.',
      "The binder's Clean-up button now opens a menu: Just close the gaps (as before), or close the gaps and arrange the cards by name, price, price change, color, set, type, rarity, mana value or newest added. An Undo bar appears afterwards and puts every card back.",
    ],
  },
  {
    version: '1.4.1',
    date: '2026-11-22',
    lines: ['The search boxes on the Decks page and inside a deck now show a little X at the far right once you type something; tap it to empty the box.'],
  },
  {
    version: '1.4.0',
    date: '2026-11-22',
    lines: ["The scanner's Stack list now stays on your device when the page is refreshed or the app is reopened, and a new Clear all button empties it in one go."],
  },
  {
    version: '1.3.4',
    date: '2026-11-22',
    lines: ['Security fixes. Wrong passwords now only ever pause logging in for 30 minutes; you are never forced to change your password.'],
  },
  {
    version: '1.3.3',
    date: '2026-11-22',
    lines: ['Security fixes.'],
  },
  {
    version: '1.3.2',
    date: '2026-11-22',
    lines: ['Security fixes.'],
  },
  {
    version: '1.3.1',
    date: '2026-11-22',
    lines: ["Cards you already had get today's price saved the next time you open their binder or list, so price tracking starts now for them too."],
  },
  {
    version: '1.3.0',
    date: '2026-11-22',
    lines: ["Each card now remembers its price on the day you add it to a binder or a list. It is saved in the .csv file's Purchase price column, ready for comparing prices later."],
  },
  {
    version: '1.2.3',
    date: '2026-11-22',
    lines: ['A small note under the Sign in with Google button says Google sign-in is still in development and only authorized users can use it for now.'],
  },
  {
    version: '1.2.2',
    date: '2026-11-22',
    lines: ['Security fixes. An account can hold up to 200 binders, 200 lists, 500 decks and 100,000 cards.'],
  },
  {
    version: '1.2.1',
    date: '2026-11-22',
    lines: ['Security fixes.'],
  },
  {
    version: '1.2.0',
    date: '2026-11-22',
    lines: ['The website has moved to its own address: wubrgr.navypirate83.com. The old address forwards to it. Log in again at the new address.'],
  },
  {
    version: '1.1.3',
    date: '2026-11-22',
    lines: ['Security fixes.'],
  },
  {
    version: '1.1.2',
    date: '2026-11-21',
    lines: ['Security fixes.'],
  },
  {
    version: '1.1.1',
    date: '2026-11-21',
    lines: [
      'Reskinned cards can now be found by the name printed on them: typing "Ronin\'s Arsenal" in the Card Finder finds Conqueror\'s Flail.',
      'A card printed under another name now shows that name on its card screen and in the Card Finder, with its real name just under it.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-11-21',
    lines: [
      'Decks now tell foil from non-foil: owning the non-foil of a card no longer counts as owning the foil you picked for a deck.',
      'A deck card you only own a different version of can now be added to a binder or list from its card screen.',
    ],
  },
  {
    version: '1.0.15',
    date: '2026-11-21',
    lines: ['Security fixes. Password reset codes are now 10 letters and digits, and work for 90 minutes.'],
  },
  {
    version: '1.0.14',
    date: '2026-11-21',
    lines: ['Security fixes.'],
  },
  {
    version: '1.0.13',
    date: '2026-11-21',
    lines: ['Security fixes.'],
  },
  {
    version: '1.0.12',
    date: '2026-11-21',
    lines: ['Security fixes.'],
  },
  {
    version: '1.0.11',
    date: '2026-11-21',
    lines: ['Security fixes.'],
  },
  {
    version: '1.0.10',
    date: '2026-11-21',
    lines: ['Security fixes.'],
  },
  {
    version: '1.0.9',
    date: '2026-11-21',
    lines: ['Scanner fixes.'],
  },
  {
    version: '1.0.8',
    date: '2026-11-21',
    lines: ['Security fixes.'],
  },
  {
    version: '1.0.7',
    date: '2026-11-21',
    lines: ['Security fixes.'],
  },
  {
    version: '1.0.6',
    date: '2026-11-21',
    lines: ['Security fixes.'],
  },
  {
    version: '1.0.5',
    date: '2026-11-21',
    lines: ['Security fixes.'],
  },
  {
    version: '1.0.4',
    date: '2026-11-21',
    lines: ['Security fixes.'],
  },
  {
    version: '1.0.3',
    date: '2026-11-21',
    lines: ['Security fixes.'],
  },
  {
    version: '1.0.2',
    date: '2026-11-21',
    lines: ['Security fixes.'],
  },
  {
    version: '1.0.1',
    date: '2026-11-21',
    lines: ['Security fixes.'],
  },
  {
    version: '1.0.0',
    date: '2026-11-21',
    lines: [
      'The app now has version numbers, and this list of changes on the Home screen.',
      'Scanner: a card is no longer matched to a printing from a different set than the one printed on it.',
    ],
  },
  {
    version: '0.9.3',
    date: '2026-11-20',
    lines: ['Security fixes.'],
  },
  {
    version: '0.9.2',
    date: '2026-11-19',
    lines: [
      'Scanner on Android: fixes for the app closing by itself while scanning.',
      'Decks page: the groups of decks can be folded away.',
    ],
  },
  {
    version: '0.9.1',
    date: '2026-11-18',
    lines: [
      'Card screen redesigned: add a card to a list or a deck from it, and edit its finish, language and condition.',
      'Smaller sort buttons, with a picture for each sort.',
    ],
  },
  {
    version: '0.9.0',
    date: '2026-11-17',
    lines: ['New: the card scanner. Point the camera at a card and it finds the card and its printing.'],
  },
  {
    version: '0.8.1',
    date: '2026-11-16',
    lines: [
      'Commander decks can be given a power bracket (1 to 5).',
      'Archidekt and Moxfield deck links can be imported into a binder or a list.',
    ],
  },
  {
    version: '0.8.0',
    date: '2026-11-13',
    lines: ['New: Decks. Build decks by format, with warnings for banned cards, saved to your account and synced across devices.'],
  },
];

// The version the app is at now (the newest entry's)
export const APP_VERSION = CHANGES[0].version;

// A change's day in words, like "November 21, 2026" (in the reader's own language and date style).
// The date is built from its three numbers so the reader's time zone can't shift it to the day before.
export function changeDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}
