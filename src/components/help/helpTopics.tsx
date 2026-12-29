/* =====================================================================
   THE HELP TEXT
   All the instructions on the Help screen, as a list: one "topic" for
   each part of the app (The Shelf, Inside a binder, MTG Card Finder and
   Settings), each with its sections. The Help screen draws the topic
   buttons, the list of sections and the instructions from this one
   list, so a section added here shows up everywhere it should.
   Each id (like "binder-moving") is how other screens open Help at that
   spot (/help?topic=binder-moving), and how a HelpLink jumps to it, so
   keep the ids the same when changing the words.
   The text is written with the small pieces in HelpText.tsx (P for a
   paragraph, Bullet and Step for lists, Strong for bold words, and so on).
   Words about keyboard keys are wrapped in OnComputer, so the phone app
   leaves them out.
   A WORD ABOUT SPACES: in this kind of file, a line break next to a
   <Strong> or other piece swallows the space there. So the lines below
   only ever break between two plain words.
   ===================================================================== */

import type { ReactNode } from 'react';
import { Bullet, Em, HelpLink, Key, OnComputer, P, Step, Strong } from './HelpText';

import { SITE_NAME } from '@/lib/site';
// One section of instructions: its id, its heading, and its text.
// "computerOnly" sections (the keyboard ones) are left out of Help in
// the phone app, where there are no shortcut keys.
export type HelpSection = {
  id: string;
  title: string;
  body: ReactNode;
  computerOnly?: boolean;
};

// One part of the app: its id, its name, a short summary, and its sections
export type HelpTopic = {
  id: string;
  title: string;
  lead: ReactNode;
  sections: HelpSection[];
};

// The website's address (the app also runs in any web browser)
const WEBSITE = SITE_NAME;

export const helpTopics: HelpTopic[] = [
  /* ===================== THE SHELF ===================== */
  {
    id: 'my-binders',
    title: 'The Shelf',
    lead: (
      <>
        The Shelf holds every binder you own, side by side: a closed binder for each (its
        name, cover symbol and color), with how many cards it has under it, then a dot, the icon of your <Strong>Price store</Strong> (Settings) and what its cards are worth (left off for an empty binder, and until this device has had the prices once). On a phone the count and the worth go on two lines. As many fit
        across as the screen has room for, and more rows appear as you make more. Tap <Strong>The
        Shelf</Strong> (the row of books) at the bottom of the screen to get to it.
        The three small picture buttons in the header, beside the page's name, switch between your <Strong>Binders</Strong> (the open
        binder), your <Strong>Lists</Strong> (the spiral notebook) and your <Strong>Decks</Strong> (the
        Commander deck box); the one with the orange outline is the page you're on. (On a wide screen the side menu has these
        choices instead, so the buttons aren't shown.)
        (See <HelpLink to="my-binders-lists">Lists</HelpLink>.)
      </>
    ),
    sections: [
      // The very first thing a new person sees: five short steps to get one card in,
      // in plain words (the longer sections further down hold all the detail)
      {
        id: 'help-quick-start',
        title: 'Quick start: your first five minutes',
        body: (
          <>
            <P>
              New here? These five steps put your first card into the app. Everything else in the Help can wait.
              No account yet? On the first screen tap <Strong>Skip login, local use only</Strong> to start right away. Your
              cards stay on this device, and you can log in later.
            </P>
            <Step n={1}>
              Tap <Strong>The Shelf</Strong> (the row of books at the bottom of the screen), then the red <Strong>+</Strong> in the
              bottom corner. A name is filled in for you, so just tap <Strong>Create binder</Strong>. A binder is where the cards you own live.
            </Step>
            <Step n={2}>Tap your new binder to open it, then tap the red <Strong>+</Strong> in the corner. This opens the <Strong>MTG Card Finder</Strong>.</Step>
            <Step n={3}>
              Type the card's name. Most cards were printed many times, so pick the <Strong>Set</Strong> and <Strong>Version</Strong> that
              match the picture on your card. The big picture changes as you pick, so you can hold your card next to it.
            </Step>
            <Step n={4}>Tap the round <Strong>+</Strong> button beside the card. It goes into the binder, and you're taken back to it.</Step>
            <Step n={5}>
              Go back to The Shelf. Under your binder you see how many cards it has and what they're worth. Which store's prices it
              uses is your <Strong>Price store</Strong> choice in Settings.
            </Step>
            <P>
              Picked the wrong version? Tap the card, then the <Strong>pencil</Strong> (Edit), then <Strong>Version</Strong>.{' '}
              What next? <HelpLink to="my-binders-lists">Lists</HelpLink> are for cards you may not own yet, like a want list, and{' '}
              <HelpLink to="my-binders-decks">Decks</HelpLink> are for building something to play. You can also{' '}
              <HelpLink to="my-binders-scan">add cards with your phone's camera</HelpLink> or{' '}
              <HelpLink to="my-binders-share">let a friend see a deck</HelpLink>.
            </P>
          </>
        ),
      },
      {
        id: 'my-binders-start',
        title: 'Getting started',
        body: (
          <>
            <P>
              When you first open the app, you see the <Strong>Home</Strong> screen: a picture
              of an open binder full of cards, with these choices under it:
            </P>
            <Bullet>
              <Strong>Login</Strong> to your WUBRG'r account with your username (or email) and
              password. Your binders and lists are saved in your account and on this device, so you
              can open them on any phone or computer, and the app still works with no internet.
              On the login screen, <Strong>Forgot username/password?</Strong> emails you your
              username and a code to set a new password (10 letters and digits, good for 90 minutes).
            </Bullet>
            <Bullet>
              <Strong>Create account</Strong> (the link under Login): type your name, email, a
              password, and optionally a username (left empty, your email is your username). A new
              password needs 12 or more characters (and no more than 72 bytes: for ordinary letters and numbers that is 72 characters, but accented letters and emoji take more than one byte each), with at least one letter and at least one number
              or symbol, and at least 5 different characters (so not the same few repeated over and over); it can't contain an easy guess like "password" or "123456", or your own
              username or email name. Passwords made before this rule keep working as they are. The binders and lists already on this device are
              saved to your new account.
            </Bullet>
            <Bullet>
              <Strong>Skip login, local use only</Strong> to start right away without an
              account. Your binders are saved on this device only. You can log in later
              (see <HelpLink to="settings-account">Your account</HelpLink>). If you open The Shelf first, before signing in, it says
              "Your shelf of binders" with two buttons that do the same two things: <Strong>Use on this device only</Strong> and <Strong>Log in on Home</Strong>.
            </Bullet>
            <P>
              Either way, you then see your shelf of binders. The app remembers your choice:
              after that, <Strong>Home</Strong> shows a <Strong>Go to your binders</Strong> button
              (and, if you chose <Strong>Skip login, local use only</Strong>, still the <Strong>Login</Strong> and <Strong>Create account</Strong> buttons,
              so you can sign in later), and <Strong>The Shelf</Strong> (the row of books
              at the bottom of the screen) goes straight to your shelf.
            </P>
            <P>
              Every search box in the app shows a round <Strong>X</Strong> at its right end once you
              type something. Tap it to empty the box.
            </P>
          </>
        ),
      },
      {
        id: 'my-binders-new',
        title: 'Making a binder',
        body: (
          <>
            <Step n={1}>Tap the red <Strong>+</Strong> in the bottom corner of The Shelf. The <Strong>New binder</Strong> window opens.</Step>
            <Step n={2}>
              Type a <Strong>name</Strong>: up to 40 characters, or up to 60 if you choose <Strong>Along the spine</Strong> under
              <Strong> Name on the cover</Strong> (the choices are <Strong>Across the front</Strong>, where a long name wraps onto a few lines in
              the label, and <Strong>Along the spine</Strong>, where the name runs up the spine on two lines). A name like "Binder 3" is filled in for you. You can put Magic symbols in
              any name (a binder, a list, a deck or a Prism) by typing Scryfall's code in curly brackets:
              {'{R}'} shows the red mana symbol, {'{2}{U}'} a cost, {'{W/U}'} a hybrid symbol. The name is
              drawn with the symbols wherever it shows (lists, search results, pop-up titles, the Prism tabs), on every
              device (the brackets only count toward the length). The same codes in a card's rulings, like {'{T}'}, are drawn as
              symbols too.
            </Step>
            <Step n={3}>
              Pick a <Strong>cover symbol</Strong> from one of two lists. Tap <Strong>Mana Symbols</Strong> for
              none, one of the five colors, colorless, planeswalker, or one of the two-color
              symbols. Tap <Strong>Set Symbols</Strong> for the symbol of any Magic set: type in the
              search box to find one by set name or code. Sets that share the same symbol (Secret
              Lair and the Pro Tour promos, say) are listed once, with how many sets use it. Picking
              from one list replaces what was picked from the other. Alchemy and Arena sets aren't
              in the list.
            </Step>
            <Step n={4}>
              Pick a <Strong>cover color</Strong>. Choose <Strong>Custom</Strong> for more colors,
              or type any color code (like #3a7bd5).
            </Step>
            <Step n={5}>Tap <Strong>Create binder</Strong>.</Step>
            <P>
              A binder grows as you add cards and has no size limit of its own; its cards only count towards your account's room (see below).
              You can make plenty: an account can hold up to 200 binders, 200 lists and 500 decks, and 100,000 cards across all of them together, as long as those cards take no more than 25 MB of room (about 50,000 ordinary cards). (The database is shared by everybody, so there has to be a ceiling; if you ever reach one, the app says so and nothing you saved is touched.)
            </P>
            <P>
              To bring back a binder you saved as a file, or make one from a ManaBox card list,
              use <Strong>Upload .CSV</Strong> in the same window (see <HelpLink to="my-binders-backup">Binder files</HelpLink>).
              The same window also has <Strong>+ Import cards (optional)</Strong>: paste a list of cards (like
              <Strong> 2 Sol Ring</Strong> or <Strong>1x Arcane Signet (CMM) 400</Strong>), paste a link to a deck on Archidekt or
              Moxfield (you need to be signed in), or choose a .csv, .json or .txt
              file (from this app, ManaBox, Archidekt, Moxfield or Deckbox) and the new binder is made with those cards. To add cards to a binder you already have, open it and tap the <Strong>up arrow</Strong> button
              beside its download button: a card already in the binder gets more copies (in the same condition and finish), the rest are added. On the Lists page, the <Strong>New list</Strong> window (the red <Strong>+</Strong>) can
              fill a new list the same way, and a list has the same <Strong>up arrow</Strong> button. A card that can't be found is
              skipped, and listed afterwards just so you know. A link to a deck works in every one of these import windows, not just for decks: the deck's cards (sideboard and commander too, but not its Maybe board, which are only ideas) are added to the binder or list. The <Strong>down arrow</Strong> button on a binder or list
              now offers a <Strong>.CSV</Strong> file, a <Strong>.TXT</Strong> file (a plain list) or <Strong>Copy the list</Strong>.
            </P>
          </>
        ),
      },
      {
        id: 'my-binders-open',
        title: 'Opening and arranging',
        body: (
          <>
            <Bullet><Strong>Open a binder</Strong>: tap (or click) it. The back arrow at the top left
              brings you back to the shelf (or a swipe in from the left edge on an iPhone).</Bullet>
            <Bullet>
              <Strong>Pick binders and use the bar</Strong>: tap the <Strong>Select</Strong> button beside the Sort button (every binder gets a circle; tap the ones you want),
              or on a phone or tablet rest your finger on a binder until it is picked (a frame and a tick, with a small buzz). On a computer, hold the mouse button down on it the same way, or hold <Strong>Ctrl</Strong> or <Strong>Cmd</Strong> and
              click it. A bar floats over the search box with, always in this order, <Strong>Edit</Strong> and <Strong>Share</Strong> (both greyed out unless exactly one is picked),{' '}
              <Strong>Copy</Strong> (a duplicate with the same cards, named like "Black (1)", at the end
              of the shelf), <Strong>Reset</Strong> (every card's added price becomes today's price, so the
              % change starts again from 0; it asks first and can't be undone), a red <Strong>Delete</Strong> and <Strong>Done</Strong>, which drops
              the picks (so does <Strong>Esc</Strong>). (<Strong>Reset</Strong> asks "Reset the value of N cards" and afterwards says "Value reset"; a card with no price today keeps its old added price, and the message counts those.) A small <Strong>Select all</Strong> link under the count picks every binder. The red <Strong>+</Strong> hides while you are picking.
              Copy, Reset and Delete work on every picked binder. While some are picked, a plain tap
              picks or un-picks other binders instead of opening them. With only the keyboard: the <Key>arrow keys</Key> move an outline
              from binder to binder and <Key>Space</Key> picks or un-picks the one it is on. Lists and Decks have exactly the same bar (Reset is greyed out for decks, which have no value to reset).
            </Bullet>
            <Bullet>
              <Strong>Order</Strong>: binders can't be dragged to a new spot any more. The <Strong>Sort</Strong> button puts them in order (see below).
            </Bullet>
            <Bullet>
              <Strong>Load again</Strong>: pull the shelf down and let go. Logged in to your account, changes
              from your other devices arrive by themselves every couple of minutes while you're using the app.
            </Bullet>
          </>
        ),
      },
      {
        id: 'my-binders-lists',
        title: 'Lists',
        body: (
          <>
            <P>
              Lists keep cards you may not own: a want list, cards to trade, upgrades for
              a deck. Tap the <Strong>notebook</Strong> button in the header of The Shelf to see them. The <Strong>Search your lists…</Strong> box on that page finds a list by name (small typing mistakes are forgiven) and opens it.
              Each list is a closed spiral notebook with its name on the front, laid out like your binders, with how
              many cards it has and what they're worth under it.
            </P>
            <Bullet><Strong>Make a list</Strong>: tap the red <Strong>+</Strong> in the bottom corner. In the <Strong>New list</Strong> window, type a name ("List 1", or the next free number, is filled in), choose where it is written (across the front, or up the left side), a cover symbol and a cover color, as for a binder, and tap <Strong>Create list</Strong>. To start it with cards, tap <Strong>Import cards (optional)</Strong> first and paste a list, a link or choose a file.</Bullet>
            <Bullet><Strong>Open it</Strong>: tap it.</Bullet>
            <Bullet>
              <Strong>Change, copy or delete it</Strong>: tap the <Strong>Select</Strong> button beside Sort and tap the list (or hold a finger or the mouse button on it for a moment, or <Strong>Ctrl</Strong>{' '}
              or <Strong>Cmd</Strong> click it) to pick it. It is the same bar as for binders: <Strong>Edit</Strong> (name, where it is written, symbol and color), <Strong>Copy</Strong> (a duplicate with the same cards, named like "Wishlist (1)"),{' '}
              <Strong>Share</Strong>, <Strong>Reset</Strong> (value), a red <Strong>Delete</Strong> (it asks first) and <Strong>Done</Strong>. Pick several to copy, reset or delete them together.
            </Bullet>
            <Bullet><Strong>Load again</Strong>: pull the lists down and let go.</Bullet>
            <P>
              Inside a list, the cards are shown the way a binder shows its cards, as a <Strong>List</Strong> (a
              small picture, the name, the set and number, a <Strong>− 3 +</Strong> bar for how many copies you
              want, and the price: today's, how many percent it has changed since the card was added, and the price when it was added) or a <Strong>Grid</Strong> of card pictures. The small list and grid icon buttons under the search
              box switch between them, and the app remembers your choice (one for a phone-sized window, one for a
              wide screen, saved with your account). The sort button
              at the right works like a binder's (tap the sort in use again to reverse it), foil cards have the rainbow
              border, a line above the cards shows how many cards and what they're worth at the store chosen
              under <Strong>Price store</Strong> in Settings, and the grid's <HelpLink to="settings-layout">cards across</HelpLink> can be changed (the − and + buttons on the website, or pinching with two fingers on a touch screen).
              Press <Strong>Return</Strong> in the search box to see the whole list again, scrolled to the best match,
              which pulses until you touch it (the same in a deck, while the box is on Search).
              The search box narrows the list as you type to the cards whose name matches (small typos are
              fine) or whose type contains what you typed, and a line says how many match.
            </P>
            <P>
              Tap the red <Strong>+</Strong> to find a card in the Card Finder, then tap its <Strong>+</Strong> to put it
              in the list. Tap a card to open its card screen (a sheet on a phone, a pop-up in the middle on a wide window; tap
              outside it to close it). Tap the card's picture to open the card in the Card Finder. Under it come the card's name (with a
              <Strong> Foil</Strong> or <Strong>Etched</Strong> tag beside it), its set's symbol in the color of its rarity (red mythic, gold
              rare, silver uncommon, black common, purple special) with the set code and number, then the icon of your <Strong>Price store</Strong> (Settings) and the price of one copy, and a bar: language, condition, the
              list's name with a small list drawing, and how many copies you own in your binders. The icons along the bottom are the <Strong>pencil</Strong> (Edit: copies
              with <Strong>−</Strong> and <Strong>+</Strong>, finish, language and condition; <Strong>−</Strong> on the last copy asks
              whether to delete it), the <Strong>binder with a +</Strong> (Move to a binder: pick a binder, and the card goes into it
              and leaves the list) and the red <Strong>trash can</Strong> (Delete from list, it asks first).
              What the card does (its rules text, without the flavor text) is on a sheet that slides up over the card screen:
              slide up from the <Strong>Slide up for rules</Strong> strip (or tap it), and slide the sheet down, or tap outside it, to put it away.
              To move to another card in the list, <Strong>swipe left</Strong> on the card screen for the next card or <Strong>swipe right</Strong> for the one before (on the website, press the right and left arrow keys; a mouse drag does not switch cards). It follows the order the cards are showing in.
            </P>
            <P>
              Lists are saved like binders: on this device, and in your WUBRG'r account when you're logged in.
              The check mark beside the list's name is green when it's saved and red while
              it isn't (tap it to see why). The <Strong>down arrow</Strong> button, beside the List and
              Grid buttons under the search box, offers a <Strong>.CSV</Strong> file, a <Strong>.TXT</Strong> file (a plain list)
              or <Strong>Copy the list</Strong>.
            </P>
          </>
        ),
      },
      {
        id: 'my-binders-decks',
        title: 'Decks',
        body: (
          <>
            <P>
              Decks are where you build decks to play. Tap the <Strong>deck box</Strong> button in the header of
              The Shelf to see them. Each deck shows its name, its format, how many cards it has, its power bracket (Commander decks, like "Bracket 3 · Clash"), a red "Not legal" if it breaks its format's rules, and a small QR icon if you share it.
              Inside a deck you can add and find cards, fill the command zone, keep a sideboard and a maybe board, and see
              whether the deck is legal for its format (all explained below).
            </P>
            <Bullet>
              <Strong>Make a deck</Strong>: tap the red <Strong>+</Strong> in the bottom corner, type its name, pick its format
              (Commander, Oathbreaker, Modern and more; only paper formats are offered, and any format you turned off
              under <Strong>Format legality display</Strong> in Settings is left out), then tap <Strong>Create</Strong>.
            </Bullet>
            <Bullet><Strong>Open it</Strong>: tap it.</Bullet>
            <Bullet>
              <Strong>Fold a group of decks away</Strong>: when the Sort button is on <Strong>By format</Strong> or <Strong>Highest bracket first</Strong>, your decks are grouped by format (Commander, Standard, Pioneer...) and the Commander decks are grouped again by power bracket under the Commander bar. Tap a bar to hide its decks (the bar says how many decks are in it); tap it again to show them. Folding Commander hides all of its brackets too.
            </Bullet>
          </>
        ),
      },
      // Its own heading, so "how do I rename a deck" finds it
      {
        id: 'decks-rename',
        title: 'Renaming or deleting a deck',
        body: (
          <>
            <Bullet>
              <Strong>Edit, copy or delete it</Strong>: tap the <Strong>Select</Strong> button beside Sort and tap the deck (or hold it for a moment, or <Strong>Ctrl</Strong> or <Strong>Cmd</Strong> click it) to pick it; a small <Strong>Select all</Strong> link under the "picked" count picks every deck. It is the same bar as for binders and lists: <Strong>Edit</Strong> (the name: type it and tap <Strong>Save</Strong>), <Strong>Copy</Strong> (a duplicate with the same cards, named like "Xan (1)"), <Strong>Share</Strong>, <Strong>Reset</Strong> (greyed out: a deck has no value to reset), a red <Strong>Delete</Strong> (it asks first) and <Strong>Done</Strong>.
            </Bullet>
          </>
        ),
      },
      // Commander power brackets
      {
        id: 'decks-brackets',
        title: 'Power brackets and Game Changers',
        body: (
          <>
            <Bullet>
              <Strong>Power bracket</Strong> (Commander decks only): open the deck and tap the button under the command zone
              ("Set power bracket"). Choose one of the five Commander Brackets: <Strong>1 Exhibition</Strong>, <Strong>2 Battlecruiser</Strong>,
              <Strong> 3 Clash</Strong>, <Strong>4 High-Power</Strong> or <Strong>5 Unlimited</Strong> (on 14 December 2026 Wizards renamed the brackets and merged the old 4 and 5 into the new 4 and 5, decks keep their number), or <Strong>Not rated</Strong>.
              <Strong> The bracket names changed:</Strong> the old Bracket 1 "Exhibition" is still 1 Exhibition, the old 2 "Core" is now <Strong>2 Battlecruiser</Strong>,
              the old 3 "Upgraded" is now <Strong>3 Clash</Strong>, the old 4 "Optimized" is now <Strong>4 High-Power</Strong> and the old 5 "cEDH" is now <Strong>5 Unlimited</Strong>.
              A deck you rated before keeps its number, so it just shows the new name. What each one means: <Strong>1 Exhibition</Strong> is theme over power
              (no Game Changers, no two-card combos, no extra-turn plans); <Strong>2 Battlecruiser</Strong> is slower, bigger plays (same limits as 1);
              <Strong> 3 Clash</Strong> allows up to 3 Game Changers and no fast mana, still no two-card combos; <Strong>4 High-Power</Strong> allows up to 6 Game Changers,
              some fast mana, and combos and extra turns; <Strong>5 Unlimited</Strong> has no limits (competitive Commander, cEDH, belongs here).
              You choose it yourself (the app doesn't pick it for you, but it greys out any bracket your cards rule out). It then shows on the deck's row on the Decks page
              ("Bracket 3 · Clash"), is saved with the deck in your account, and the Decks page's Sort button can put the highest bracket first.
            </Bullet>
            <Bullet>
              <Strong>Game Changers</Strong>: the cards on Wizards of the Coast's Game Changers list (asked from Scryfall, and kept
              on your device for a week at a time) get a <Strong>yellow border</Strong> and a small <Strong>yellow star on an orange dot</Strong> in the lower left corner of their picture in Commander decks (a card you
              don't own has its red border just inside the yellow one), and a gold <Strong>GC</Strong> tag after the name in the list view. The
              <Strong> Game Changers only</Strong> button next to the bracket button (it only appears while the deck has at least one Game Changer) shows just those cards; if none are left it says "No Game Changers here". While it is on, the line of totals above the cards counts just the cards shown (the commander is left out, and so is the "in command zone, included" note). A deck with <Strong>1 to 3</Strong> Game Changers is at least Bracket 3, so only 3, 4 or 5 can
              be chosen; with <Strong>4 to 6</Strong> it is at least Bracket 4; with <Strong>7 or more</Strong> only Bracket 5. Cards on the
              12-card <Strong>Permanent Fast Mana</Strong> list (Mox Opal, Mana Vault, Gaea's Cradle and the rest) count too: any one makes the deck at least
              Bracket 4, and four or more make it Bracket 5. The brackets that aren't allowed are
              greyed out (and so is <Strong>Not rated</Strong> while the deck has any Game Changers, fast mana or a combo; <Strong>Close</Strong> shuts the window), and a deck with none chosen (or a lower one) shows at the lowest allowed bracket by itself. A deck with no
              Game Changers can be any bracket.
            </Bullet>
            <Bullet>
              <Strong>Combos</Strong> (the website; the phone app gets it with its next build): when you open the Power bracket window, a line at the top says
              whether the deck has any <Strong>two-card combos</Strong>, which Brackets 1 to 3 don't allow. The server looks them up on Commander Spellbook
              (commanderspellbook.com) and remembers the answer for a few hours. One or more found makes the deck at least Bracket 4, and the line opens a list of them
              (the two cards, what the combo does, and a link to it on Commander Spellbook). Only combos of exactly two cards count, and Commander Spellbook's combos are written by its
              community, so they can be wrong or out of date. Only the deck's card names are sent, nothing about you. If the lookup can't be reached, the window says so and
              blocks nothing. It needs a WUBRG'r account, and you can turn it off with <Strong>Settings → Collection → Check decks for combos</Strong>, which is saved
              with your account like the other settings.
            </Bullet>
            <Bullet>
              <Strong>Search</Strong>: the search bar on the Decks page looks through your decks' names <Strong>and</Strong> the
              cards inside them (small typos are fine). Tap a match to open that deck.
            </Bullet>
          </>
        ),
      },
      // Putting cards into a deck
      {
        id: 'decks-adding',
        title: 'Adding and finding cards in a deck',
        body: (
          <>
            <P>
              Inside a deck, the search bar has a <Strong>switch</Strong> to its right, with a label above it that says what the
              bar is doing. On <Strong>Search</Strong> (the start), the bar narrows the deck's own cards as you type (by name or
              type, small typos are fine). Flip the switch to <Strong>Add</Strong>, and typing a card's name drops down a list of
              matching cards over the page (it closes when you tap anywhere else). Tap
              the <Strong>+</Strong> on the one you want and it's added to the deck (the list closes and the box empties, ready for
              the next card), using the first printing that
              comes up (to use a different printing, tap the card in the deck, then tap its picture: in the Card Finder the <Strong>+</Strong> changes the
              card to the one you pick). The second switch, beside the first, says <Strong>All</Strong> (every card) or, when you flip it on,
              <Strong> Binders</Strong>: then the search covers just the cards you own in your
              binders (cards on a list don't count), and the printing you own is the one added. The All / Binders switch is greyed out while the bar is on Search and only works in Add mode. The drop-down shows up to 12 matches, and its first line says which card you added last ("Added Sol Ring."). The deck's cards are shown
              the way a list's are: as a <Strong>List</Strong> or a <Strong>Grid</Strong> of card pictures (the buttons under
              the search bar; the grid zooms like a list's), with the same <Strong>sort</Strong> menu, header bars between
              groups, foil borders, and a line above the cards with how many cards, how many different, what they're worth and
              the format. Each card has a <Strong>− 3 +</Strong> bar for how many copies (<Strong>−</Strong> on the last copy
              asks whether to delete it). On a computer, you can also <Strong>drag a card picture</Strong> from Scryfall or
              EDHREC and drop it anywhere over the cards to add it (the same warning about too many copies applies).
            </P>
          </>
        ),
      },
      // What the red borders mean
      {
        id: 'decks-owned',
        title: 'Deck cards you don\'t own (red borders)',
        body: (
          <>
            <P>
              A card in a deck that <Strong>isn't in any of your binders</Strong> has a bold <Strong>solid red border</Strong> around its
              picture (a card on a list doesn't count). If you own the card, but not <Strong>that printing</Strong> of it
              (a different set or number, or the <Strong>foil</Strong> when you only own the non-foil, or the other way round), the border is <Strong>dashed</Strong> instead: tap the card and its window shows
              <Strong> pictures of the printings you own</Strong>. Tap one and it takes as many of the deck's copies as you own of
              that printing (all of them if you own enough); if copies are left over, the window stays open so you can pick
              a printing for them too, and <Strong>Done</Strong> stops whenever you like. A card with a dashed or solid border also has <Strong>Add to a binder/list</Strong>, for adding that exact version to your collection. Different printings are separate
              entries in the deck. If the deck has more copies of a printing than you own, the extra copies split off as
              their own entry (the deck still counts them all). If you own only one printing of a card, adding it with the
              deck's own search uses that printing. These borders are only a hint from the binders you have so far; they
              aren't saved in the .CSV. The line above the cards says how many copies aren't in your binders at all. Like the other numbers on that line, it counts only the cards showing: the tab you are on (Main deck, Sideboard or Maybe), a search you typed, Game Changers only, or the Show box below (the commander is counted too, except while searching or on Game Changers only or a Show choice). The red <Strong>count at the end of that line is a link</Strong>: tap it and the Show box switches to Cards I don't own.
            </P>
            <P>
              The <Strong>Show</Strong> box, beside the bracket button (or on its own for a format without brackets), hides the cards you already own, so only what you still need is left. It is a drop-down with four choices, each with the number of copies it would show:
              <Strong> All cards</Strong>, <Strong>Cards I don't own</Strong> (the solid red borders), <Strong>Versions I don't own</Strong> (the dashed red borders: you own the card, but not that printing, foil counting as a different printing) and <Strong>Both</Strong>. The box turns orange while a choice other than All cards is on, and the line of totals then reads, for example, "7 of 98 cards match".
              It only hides cards: nothing in the deck changes, and the deck's real size, price and bracket stay the same. It works together with the search box, each tab (Main deck, Sideboard, Maybe) is filtered on its own, and the commander's spot at the top is not hidden. When nothing is left to show, a panel says you own every card and has a <Strong>Show all cards</Strong> button. The choice isn't saved: opening the deck again starts at All cards. (The phone app gets the Show box with its next build.)
            </P>
            <P>
              The <Strong>cart button</Strong> in the deck's toolbar (with import, share, chat and download) opens <Strong>Cards to get</Strong>, the deck's shopping list: the cards in the deck that aren't in any of your binders, with how many copies, the printing the deck holds, what each costs at the store and price you picked in Settings, and an "about" total at the top. The cards come first, dearest first. Two switches change what is counted:
              <Strong> Also count versions I don't own</Strong> (off at first) adds the cards where you own the card but not that printing, after the others, each with the printing you do own; and <Strong>Leave out basic lands</Strong> (on at first) skips basic lands and says how many it left out. The main deck, the commander and the sideboard count; the maybe board doesn't, because it isn't part of the deck. A card with no price shows a dash and isn't added into the total.
              <Strong> Copy list</Strong> puts the list on the clipboard as plain text, one card a line: <Strong>With versions</Strong> gives <Strong>1 Sol Ring (CMM) 400</Strong>, <Strong>Names only</Strong> gives <Strong>1 Sol Ring</Strong>. It only reads: nothing in the deck or your binders changes. (The phone app gets Cards to get with its next build.)
            </P>
          </>
        ),
      },
      // Format rules
      {
        id: 'decks-rules',
        title: 'Is my deck legal? Banned cards and the Check button',
        body: (
          <>
            <P>
              A card that is <Strong>banned in the deck's format</Strong> gets a thick black slash across its picture
              (top left to bottom right) with <Strong>BANNED</Strong> written on it, and adding one (with the + in the
              deck, a dropped picture, or the Card Finder) first asks whether you're sure.
              A deck is marked <Strong>Not legal</Strong> (in red, on the Decks page and at the end of the line above its cards,
              with the reason) when it has a banned card in it, or more cards than its format allows: more than 100 in Commander,
              Duel Commander, PreDH and Pauper Commander (command zone included), 60 in Oathbreaker, 50 in Tiny Leaders, or a
              sideboard over 15 (10 in Tiny Leaders). A deck with too few cards isn't marked; it's just unfinished.
              <Strong> Rule breaks and the Check button.</Strong> Any card that breaks a rule of the format gets a <Strong>teal border and a
              "!"</Strong> in its corner: it is banned, there are more copies than the format allows (the sideboard counts with the main deck;
              basic lands never break this, but a few real cards are allowed any number, so check those yourself), it is outside the
              commander's colors (its color identity has a color the commander doesn't), or, in Tiny Leaders, its mana value is over 3.
              The <Strong>Check</Strong> button under the command zone is a <Strong>green check mark</Strong> when no rule is broken and a
              <Strong> red X</Strong> when something needs a look; tap it for the list, rule by rule, with the cards. Cards on the Maybe board are never marked. Beside the button, a Commander-style deck with a commander
              shows its <Strong>color identity</Strong> in mana symbols. (A card's color identity is filled in a moment after you add it, and for older
              cards the first time you open the deck. Until it is known the card is not checked.)
            </P>
          </>
        ),
      },
      // Export and import
      {
        id: 'decks-export',
        title: 'Downloading or importing a decklist',
        body: (
          <>
            <P>
              The <Strong>down arrow</Strong> button offers three ways to take the deck with you: a <Strong>.CSV</Strong> file
              (it has the deck's name, format and where each card is kept: main, sideboard, maybe or command), a
              <Strong> .TXT</Strong> file (a plain list like <Strong>1 Sol Ring (CMM) 400</Strong>, with Commander,
              Deck, Sideboard and Maybeboard headings, which Archidekt, Moxfield and other sites can read), or
              <Strong> Copy the list</Strong>, which puts that same list on your clipboard to paste anywhere.
              The <Strong>up arrow</Strong> button next to it <Strong>imports a decklist into the deck</Strong>: paste a list,
              paste a link to a deck on Archidekt or Moxfield (you need to be signed in; Moxfield sometimes blocks the
              link, and then the app says so: on Moxfield choose Export, copy the text and paste that instead), or choose a
              file (a .csv or .json from this app, Archidekt or Moxfield, or a .txt list). Cards go where the list puts them
              (main deck, sideboard, maybe board, or the command zone if it's empty), so a deck you downloaded comes back the same, Maybe board and all. A sideboard card going into a format with no sideboard (like Commander) goes to the Maybe board, and a message says how many. A card that's already there gets more copies; a card
              that can't be found is skipped and listed afterwards. The same import is in the <Strong>New deck</Strong> window
              (<Strong>Import a decklist</Strong>): the deck takes the list's name (if you kept the suggested one) and
              format.
            </P>
          </>
        ),
      },
      // Commanders
      {
        id: 'decks-commander',
        title: 'Command zone: choosing a commander',
        body: (
          <>
            <P>
              <Strong>Command zone.</Strong> A deck in a Commander-style format has a <Strong>Command zone</Strong> at the top of its
              list of cards (it scrolls up out of the way as you scroll the cards; the commanders count in the card total and the price), with the spots its rules ask for: <Strong>Commander</Strong> (Commander, Duel Commander, PreDH, Pauper
              Commander and Tiny Leaders), or <Strong>Oathbreaker</Strong> and <Strong>Signature spell</Strong>. Fill a spot
              two ways: tap it to search the cards allowed there (only those are listed), or open a card in the deck and
              tap <Strong>Make commander</Strong> (<Strong>Make Oathbreaker</Strong> or <Strong>Make signature spell</Strong>) in its
              window (the button only shows on a card that's allowed in that spot). A <Strong>second spot</Strong> appears only if the commander's abilities call for one:
              <Strong> Partner</Strong>, <Strong>Partner with</Strong> a named card, <Strong>Friends forever</Strong>,
              <Strong> Doctor's companion</Strong> (with a Time Lord Doctor), or <Strong>Choose a Background</Strong> (an
              Enchantment — Background goes there). A commander with none of those gets no second spot (and Tiny Leaders and
              Oathbreaker never have one). The signature spell must fit inside the Oathbreaker's colors. A commander can be a legendary
              creature or any card that says it can be your commander (some planeswalkers do); Pauper Commander takes an uncommon
              creature; Tiny Leaders takes cards with a mana value of 3 or less. <Strong>Change</Strong> picks another card for a spot,
              and <Strong>Move to deck</Strong> sends it back to the main deck. If changing your commander means the second card can't
              stay, the app asks before moving it back.
            </P>
            <P>
              Each filled spot shows the card's <Strong>rules text</Strong> beside its picture (never the flavor text). The picture is large, with its set symbol and price under it. The text sits beside it, a long text scrolls, and <Strong>Change</Strong> and <Strong>Move to deck</Strong> are at the bottom.
            </P>
          </>
        ),
      },
      // The two extra boards
      {
        id: 'decks-boards',
        title: 'Sideboard and Maybe board',
        body: (
          <>
            <P>
              <Strong>Sideboard.</Strong> Formats with a sideboard (the 60-card formats hold up to 15, Tiny Leaders up to 10) show
              <Strong> Main deck</Strong>, <Strong>Sideboard</Strong> and <Strong>Maybe</Strong> tabs under the search bar, each with its card count (the sideboard shows "3 of 15"). The + and a dragged picture add to
              the one showing, and a card's screen has <Strong>Move to sideboard</Strong> and <Strong>Move to main deck</Strong>.
            </P>
            <P>
              <Strong>Maybe board.</Strong> Every deck has a <Strong>Maybe</Strong> tab (the last one: the third tab in formats with a sideboard, the second in Commander and the other formats without one), for cards you are only thinking about. Cards
              there do not count towards the deck's size, legality, power bracket or price, and a card scanned into a deck lands here. A card's
              screen has a <Strong>Move to</Strong> button for each place the card is not in (main deck, sideboard, maybe board). Moving a card
              into the main deck can take it over the format's limit: a window says so, and <Strong>Add anyway</Strong> goes ahead or <Strong>Cancel</Strong> stops.
              To work on several cards at once, see <HelpLink to="my-binders-select">Selecting several cards</HelpLink>.
              Tap a card to open its card screen, the same as in a binder or list: a big picture (tap it to open the card in
              the Card Finder), the card's name and set, a bar with its language, condition, the deck's name and how many copies you own in your binders, the <Strong>pencil</Strong> (Edit: version, copies, finish, language, condition),
              the rules (slide up from the strip at the bottom), and the red <Strong>trash can</Strong> (Delete from deck, it asks first). <Strong>Swipe left or right</Strong> on the card screen to move to the next or previous card in the deck's order (on the website, use the right and left arrow keys). A deck is not part of your
              collection, so there is no Move to a binder. On a card with a <Strong>solid red border</Strong> (one you don't own) there's
              <Strong> Add to a binder/list</Strong> instead: <Strong>Add to a binder</Strong> if you own it and it's just not in your collection yet
              (say you bought a deck and uploaded its list first), or <Strong>Add to a list</Strong> to keep it on a wishlist. The card stays in
              the deck either way; once it's in a binder its red border goes away.
            </P>
            <P>
              If the deck already has as many copies of a card as its format allows (one in Commander-style
              formats, four in the others), a window says so and lets you <Strong>Add anyway</Strong>, since a few
              cards break the limit. Basic lands, snow-covered basic lands and Wastes never ask.
              Decks are saved like binders and lists: on this device first, and in your WUBRG'r account when you're
              logged in, so they follow you to your other phones and computers (each person only ever sees their own).
              Beside the deck's name in the header is a check mark: green when the deck is saved (and in your account, when
              you're logged in), red while a change has only reached this device. Tap it to see which.
            </P>
          </>
        ),
      },
      // A deck's numbers and the tokens it needs
      {
        id: 'decks-stats',
        title: 'Deck stats and tokens',
        body: (
          <>
            <P>
              Tap the <Strong>Stats</Strong> chip (right beside Check, near the top of an open deck) to see the numbers for that deck. Back brings you to the
              deck just as you left it, and so does the Decks button, which is lit up while you are here. Only the main deck and the command zone are counted: the sideboard and the Maybe board are left out.
            </P>
            <P>
              At the top are the <Strong>average mana value</Strong> (lands not counted), how many <Strong>lands</Strong> the deck has, its <Strong>price</Strong> at
              your price store (Settings), and its <Strong>most expensive card</Strong>. Under them is <Strong>What stands out</Strong>: a few plain sentences, each just a
              sum of your deck and never advice. They say how many of your spells cost 3 or less, how many colored mana symbols the costs ask for in each color, and
              how many of your cards are lands.
            </P>
            <P>
              Then come the <Strong>mana curve</Strong> (a column for each cost from 0 to 7 or more, counting spells only), the <Strong>card types</Strong> (a card counts
              once, under its main type, the same as the Type sort), the <Strong>colors</Strong> (a two-color card counts in both, and the colored mana symbols the costs ask for are
              added up, which is handy for choosing how many lands of each color) and the <Strong>rarities</Strong>.
            </P>
            <P>
              In a <Strong>Commander</Strong> deck there is also a <Strong>Combos</Strong> box: right after What stands out on a phone, and at the top of the right
              column on a wide window. It says whether the deck has any <Strong>two-card combos</Strong> from Commander Spellbook (commanderspellbook.com), which
              Brackets 1 to 3 don't allow, so any found make the deck at least Bracket 4. Each combo shows its two cards, what it does and a link to it. It is the same check
              as the Power bracket window (see Power brackets and Game Changers), so the two always agree, and What stands out adds a sentence counting them. It needs a WUBRG'r
              account; if the switch <Strong>Check decks for combos</Strong> in Settings is off the box says so, and if the lookup can't be reached it says so with a
              <Strong> Try again</Strong> link. (The website first; the phone app gets it with its next build.)
            </P>
            <P>
              The last box, <Strong>Tokens you'll need</Strong>, lists every token the deck's cards make, with its picture and the cards that make it. Each picture is the
              token from the same set as the card that makes it. If a card's own set has no token for it, the most recent printing of that token is shown. Tap a token to
              see it full size. The switch <Strong>Show the same token only once</Strong> starts on, so a token that several cards make has one row; switch it off to see a
              token once for each set it comes from.
            </P>
            <P>
              <Strong>Copy.</Strong> A card that makes a copy of a permanent (Scute Swarm copies itself, Garth One-Eye copies Shivan Dragon or Black Lotus) is listed on a
              Copy token, with what each card copies. Cards that only copy spells are not listed. <Strong>No token card exists for these</Strong> lists a token that a
              card makes but that was never printed, so you know to bring something to stand in for it.
            </P>
            <P>
              The tokens are looked up on Scryfall, so that box needs an internet connection. On a wide window the numbers are on the left and the tokens on the right.
            </P>
          </>
        ),
      },
      {
        id: 'my-binders-sort',
        title: 'Putting the shelf in order',
        body: (
          <>
            <P>
              The Binders, Lists, Decks and PRISM pages each have a small <Strong>Sort</Strong> button at the right, near
              the top. It puts your binders, lists, decks or PRISM sets in order, and each page remembers its own
              choice (saved with your account). This is different from the sort inside a binder, which orders the cards.
              Tap the sort already in use to flip it the other way round, and the header bars between groups follow the
              same switch in Settings as the card sorts.
            </P>
            <Bullet><Strong>Binders</Strong> and <Strong>Lists</Strong> have the same sorts: <Strong>Name A to Z</Strong> (where both pages start), <Strong>Recently opened</Strong> (noted on each device separately), <Strong>Newest first</Strong>, <Strong>Most valuable first</Strong> (what each binder's cards are worth at your price store; a binder whose prices haven't arrived yet goes last), <Strong>Most cards</Strong>, <Strong>Cover symbol</Strong> and <Strong>Shared</Strong> (see below). Cover symbol puts the mana symbols first (White, Blue, Black, Red, Green), then set symbols by set code, then binders with no symbol. "Newest first" is noted on each device separately: it starts counting from when a device first sees the binder. </Bullet>
            <Bullet><Strong>Decks</Strong> and <Strong>PRISM sets</Strong> start on <Strong>Name A to Z</Strong>, and also have <Strong>Recently opened</Strong>. Decks have <Strong>Newest first</Strong> and <Strong>Most cards</Strong>.</Bullet>
            <Bullet><Strong>Decks</Strong> also have <Strong>By format</Strong>, <Strong>Highest bracket first</Strong> (decks with no bracket always last), <Strong>Not legal first</Strong> (decks over the card limit or holding banned cards) and <Strong>Most cards missing</Strong> (cards you don't own in any binder).</Bullet>
            <Bullet><Strong>Shared</Strong> (on Binders, Lists and Decks) puts the ones you are <HelpLink to="my-binders-share">sharing</HelpLink> on top, in the order you first shared them (tap it again for the latest one on top). The rest follow by name. If you stop sharing something and share it again, it counts from the new time.</Bullet>
            <Bullet><Strong>PRISM sets</Strong> also have <Strong>Most work waiting</Strong> (marks still to paint or scrape off) and <Strong>Most decks</Strong>.</Bullet>
          </>
        ),
      },
      {
        id: 'my-binders-edit',
        title: 'Changing a binder',
        body: (
          <>
            <P>
              Tap the <Strong>Select</Strong> button beside Sort and tap the binder (or rest your finger on it until it is picked, with a small buzz), then tap <Strong>Edit</Strong> in
              the bar at the top of the screen (with a mouse: Ctrl+click the binder, then click{' '}
              <Strong>Edit</Strong>). <Strong>Binder properties</Strong> opens, where you can change:
            </P>
            <Bullet>its <Strong>name</Strong>, and <Strong>where the name is written</Strong> on the cover (across the front, up to 40 characters, or along the spine, up to 60; the symbol sits in the lower right corner either way),</Bullet>
            <Bullet>its <Strong>cover symbol</Strong> (a mana symbol or a set symbol) and <Strong>cover color</Strong>.</Bullet>
            <P>Tap <Strong>Save</Strong> to keep the changes, or <Strong>Cancel</Strong> to leave it as it was.</P>
          </>
        ),
      },
      // Sharing: how to do it
      {
        id: 'my-binders-share',
        title: 'Sharing a binder, list or deck with a friend (QR code or link)',
        body: (
          <>
            <P><Strong>Yes, you can show your cards and collection to a friend:</Strong> share a <Strong>binder</Strong>, a <Strong>list</Strong> or a <Strong>deck</Strong>. You need to be signed in to a WUBRG'r account and online.</P>
            <Step n={1}>Either open the binder, list or deck and tap the <Strong>QR code</Strong> button beside download, or, on its main page, tap <Strong>Select</Strong>, tap it and tap <Strong>Share</Strong> in the bar (or hold it and tap <Strong>Share</Strong>; with a mouse: Ctrl+click it, then <Strong>Share</Strong>).</Step>
            <Step n={2}>Tap <Strong>Create QR code</Strong>. Nothing is shared until you do.</Step>
            <Step n={3}>Your friend points their phone's camera at the code. Or tap <Strong>Copy link</Strong> and send the link in a message.</Step>
            <P>To keep the code itself, tap <Strong>Save as picture</Strong>. On the website it saves a .png picture; on the phone the Share menu opens, where you can save it to Photos or Files or send it in a message. Print it or put it on a screen, and anyone can scan it.</P>
            <P>Your friend needs no app and no account. Each code is for one binder, list or deck: there is no single code for your whole collection, so share each one you want them to see.</P>
            <P>If your username is still your email address, you are asked to pick a username first (3 to 30 letters, numbers, dots, dashes or underscores), because visitors see it.</P>
          </>
        ),
      },
      // Sharing: privacy
      {
        id: 'share-privacy',
        title: 'What can people see when I share? Can they change my cards?',
        body: (
          <>
            <P><Strong>They can only look. They cannot change, add, move or delete anything.</Strong></P>
            <Bullet>They <Strong>see</Strong>: the name of what you shared, your username, and its cards with their pictures, set and number, how many copies, condition, foil, language and today's prices.</Bullet>
            <Bullet>They <Strong>never see</Strong>: your real name, your email, what you paid, or when you added a card.</Bullet>
            <Bullet>They see only the thing you shared, not your other binders, lists or decks. A shared deck's page does not show its Maybe board.</Bullet>
            <Bullet>Anyone who has the code or link can look, including people your friend passes it on to, until you stop sharing.</Bullet>
          </>
        ),
      },
      // Sharing: the visitor side
      {
        id: 'share-visit',
        title: 'Opening a QR code or link someone sent you',
        body: (
          <>
            <P>Point your phone's camera at the QR code, or open the link. It opens a web page, with no app or account needed. The first visit can take up to a minute to load.</P>
            <P>You can search the cards, sort them, switch between <Strong>List</Strong> and <Strong>Grid</Strong>, and tap a card to see its condition and price. The box with a store logo, left of Sort, picks which store's prices you see (TCGplayer, Card Kingdom or Cardmarket), and the <Strong>Headers</Strong> switch shows or hides the bars between groups. On a deck, the command zone stays on top and the other cards are grouped by the sort (by type: creatures, artifacts, lands and so on); a sideboard has its own tab.</P>
            <P>The page shows the cards as the owner's account has them when you open it. If it says <Strong>This link isn't shared any more</Strong>, ask the owner for a new QR code.</P>
          </>
        ),
      },
      // Sharing: managing and ending it
      {
        id: 'share-stop',
        title: 'Stop sharing, and seeing what you are sharing',
        body: (
          <>
            <Step n={1}>Tap <Strong>Share</Strong> (or the QR code button) on the thing you shared.</Step>
            <Step n={2}>Tap <Strong>Stop sharing</Strong>, then <Strong>Stop sharing</Strong> again to confirm.</Step>
            <P>The old code and link stop working. Sharing it again makes a new code. Deleting a shared binder, list or deck also stops sharing it.</P>
            <P>Shared things have a small <Strong>QR mark</Strong> on them. To put them first, choose the <Strong>Shared</Strong> sort on Binders, Lists or Decks. While something stays shared, tapping <Strong>Share</Strong> shows the same code again.</P>
            <P>Changes you make show on the shared page once they have been saved to your account; the visitor opens the page again to see them.</P>
          </>
        ),
      },
      // Sharing: when it goes wrong
      {
        id: 'share-trouble',
        title: 'When sharing does not work',
        body: (
          <>
            <Bullet><Strong>It asks you to log in</Strong>: sharing needs a WUBRG'r account, because visitors look at the copy kept there.</Bullet>
            <Bullet><Strong>It says it could not be saved to your account</Strong>: check your internet and try again.</Bullet>
            <Bullet><Strong>Your friend sees old cards</Strong>: make sure your changes have been saved to your account (you need to be online), then have them open the page again.</Bullet>
            <Bullet><Strong>Your friend sees that the link is not shared any more</Strong>: sharing was stopped, or the thing was deleted. Share it again and send the new code.</Bullet>
            <Bullet>To send one single card instead, use the share button in the Card Finder (see <HelpLink to="finder-share">Sharing one card</HelpLink>).</Bullet>
          </>
        ),
      },
      // Sharing question: do changes reach the friend?
      {
        id: 'share-updates',
        title: 'Will my friend see cards I add later? (shared links update by themselves)',
        body: (
          <>
            <P><Strong>Yes.</Strong> A shared code or link is live: you do <Strong>not</Strong> need to share again or make a new code. Cards you add, remove or change show up once they have been saved to your account (you need to be online). Your friend just opens or reloads the same page.</P>
          </>
        ),
      },
      // Sharing question: editing
      {
        id: 'share-edit',
        title: 'Can my friend edit my deck, binder or list? Can we work on it together?',
        body: (
          <>
            <P><Strong>No.</Strong> Sharing only lets people look. There is no way to let a friend edit, add, move or delete your cards.</P>
          </>
        ),
      },
      // Sharing question: everything at once
      {
        id: 'share-all',
        title: 'Can I share my whole collection or all my binders at once?',
        body: (
          <>
            <P><Strong>No.</Strong> There is no single code for everything. Each QR code is for one binder, one list or one deck, so share each one you want your friend to see.</P>
          </>
        ),
      },
      // Sharing question: what is shared now
      {
        id: 'share-which',
        title: 'Which of my binders, lists and decks am I sharing?',
        body: (
          <>
            <P>Look for the small <Strong>QR mark</Strong>: everything you are sharing has one. To bring them to the top, tap the Sort button on Binders, Lists or Decks and choose <Strong>Shared</Strong>.</P>
          </>
        ),
      },
      // Sharing question: the username
      {
        id: 'share-username',
        title: 'Why does sharing ask me to pick a username?',
        body: (
          <>
            <P>People you share with see your username. If yours is still your email address, sharing asks you to pick a username first, so your email stays private. Type 3 to 30 letters, numbers, dots, dashes or underscores, then tap <Strong>Save and continue</Strong>.</P>
          </>
        ),
      },
      {
        id: 'my-binders-select',
        title: 'Selecting several cards',
        body: (
          <>
            <P>
              In a deck's Main deck, Sideboard or Maybe list, a binder's List or Grid view, or a list, you can select cards. With a finger, press and hold a card. With a mouse, hold <Strong>Ctrl</Strong> (<Strong>Cmd</Strong> on a Mac) and click it; Ctrl+click it again to un-pick it.
              While a selection is going, a plain tap picks or un-picks another card (it doesn't open the card). A picked card is
              highlighted and has an orange check on its picture (the check is there for people who can't tell the highlight). A bar
              floats over the search box and the buttons under it (so nothing moves), says how many are picked and has <Strong>Move / Add</Strong> (<Strong>Move to</Strong> in a deck), a red <Strong>Delete</Strong> and a cross to cancel.
              Un-picking the last card also ends the selection.
            </P>
            <P>
              In a deck, <Strong>Move to</Strong> offers the other places (main deck, sideboard, maybe board); moving into a full main deck
              asks first. In a binder or a list, <Strong>Move / Add</Strong> offers <Strong>Move to a binder</Strong> and <Strong>Move to a list</Strong> (pick which one, and the cards leave where they were) and <Strong>Add to a deck</Strong>: pick the board (<Strong>Main deck</Strong>, <Strong>Sideboard</Strong> or <Strong>Maybe</Strong>) and the deck, and one copy of each card is added while the cards stay where they are. If some of them are banned in that deck's format, are already in the deck as often as the format allows, or would make the main deck too big, one window lists them with <Strong>Cancel</Strong>, <Strong>Skip those</Strong> and <Strong>Add all</Strong> (the Maybe board never asks). <Strong>Delete</Strong> asks once ("Delete 3 cards?") and
              then takes them all out, so it is also a quick way to clear many cards. A card with several copies counts as one picked
              card, and all its copies move or go together (a deck still gets just one copy of it).
            </P>
          </>
        ),
      },
      {
        id: 'my-binders-delete',
        title: 'Deleting a binder',
        body: (
          <>
            <P>
              Tap the <Strong>Select</Strong> button beside Sort and tap the binder on The Shelf (or rest your finger on it until it is picked, with a small buzz), then tap the red{' '}
              <Strong>Delete</Strong> in the bar at the top of the screen (with a mouse: Ctrl+click the binder,
              then click <Strong>Delete</Strong>).
              You'll be asked if you're sure (it says the binder's cards will be deleted and that this can't be undone).
              Tap <Strong>Yes, delete</Strong> to delete it, or <Strong>No</Strong> to keep it.
              With no binders left, The Shelf says it's empty and offers to make one.
            </P>
            <P>
              A deleted binder is also deleted from your account, and from your other devices the next
              time they sync. It's gone for good, so download
              a .CSV first if you might want it back.
            </P>
          </>
        ),
      },
      {
        id: 'my-binders-backup',
        title: 'Binder files: spreadsheets (.CSV), saving and uploading',
        body: (
          <>
            <P>
              Each binder is saved as a <Strong>.CSV file</Strong>: a simple table of its cards
              that spreadsheet programs (like Excel or Google Sheets) can open. It uses the same
              columns as a <Strong>ManaBox</Strong> collection export (except ManaBox ID,
              Misprint, Altered and Signed), so ManaBox can import it. Each line is one card,
              with its name, set, collector number, foil, how many copies, language and the date
              it was added. After those come:
            </P>
            <Bullet><Strong>Page</Strong> and <Strong>Pocket</Strong>: two numbers that keep the binder's cards in order.</Bullet>
            <Bullet><Strong>Side</Strong>: which side of a two-sided card faces out.</Bullet>
            <Bullet>
              <Strong>Foil</Strong> says <Strong>normal</Strong>, <Strong>foil</Strong> or <Strong>etched</Strong>, and
              <Strong> Condition</Strong> says <Strong>near_mint</Strong>, <Strong>lightly_played</Strong> and so on. List and deck
              files keep both too (they have a Condition column on the end), so an etched card or a played card comes
              back the same when you import the file again.
            </Bullet>
            <Bullet>
              <Strong>Binder</Strong>, <Strong>Cover symbol</Strong>, <Strong>Cover color</Strong>:
              the binder's own name and cover (the same on every line).
            </Bullet>
            <Bullet>
              <Strong>Pages</Strong> and <Strong>Page layout</Strong>: used when a file is read back, so the cards
              come back in the same order (also in older copies of the app). You never need to change them.
            </Bullet>
            <P>You can also save a binder to your phone or computer, to keep as a backup or share with a friend:</P>
            <Bullet>
              <Strong>Download</Strong>: open the binder, then tap the
              small <Strong>down arrow</Strong> button beside the List and Grid buttons (under the search bar). It
              offers a <Strong>.CSV</Strong> file (the one this app can read back in), a <Strong>.TXT</Strong> file (a plain list) or
              <Strong> Copy the list</Strong><OnComputer>; pressing <Key>D</Key> on a computer saves the .CSV straight away</OnComputer>. On a phone, your share menu opens, so you can
              save the file to Files, email it, or send it to another app. On a computer, it's
              downloaded like any other file.
            </Bullet>
            <Bullet>
              <Strong>Upload</Strong>: tap the red <Strong>+</Strong> on The Shelf, then <Strong>Upload .CSV</Strong> in
              the New binder window, and pick a file. It's added to the end of your shelf as a
              new binder, with its cards in the same order. (Files with Page and Pocket columns, from
              any version of the app, still work.) If you
              already have a binder with that name, the new one is called "Name (1)", then
              "Name (2)", and so on. (Names can be up to 40 characters, so a long name is
              shortened to make room for the number. You can rename it in
              Binder properties.)
            </Bullet>
            <P>
              <Strong>From ManaBox</Strong>: export a collection or binder as a .CSV in ManaBox,
              then upload it here. Its cards are added in the order they're listed, and the binder is named after
              the file. Details WUBRG'r doesn't show (like its proxy mark) are
              kept, so they're still there when you download it again. Older
              WUBRG'r <Strong>.JSON</Strong> binder files can be uploaded too.
            </P>
            <P>
              <Strong>The price when a card was added</Strong>: each time you add a card to a binder or a list,
              all the prices of that day are saved with it (TCGplayer Market, Mid and Low; Card Kingdom Retail
              and Buy; Cardmarket Trend, Low and 30-day average). In the file, <Strong>Purchase price</Strong>{' '}
              (with <Strong>Purchase price currency</Strong> beside it) holds the main one, TCGplayer's Market
              price in dollars, or Cardmarket's Trend in euros when Cardmarket is your price store, and{' '}
              <Strong>Added prices</Strong> holds them all. The List view shows three lines at the right of each
              card: today's price, the percent it has changed (green with a + if it went up, red with a - if it
              went down, to two digits after the point), and what that same price was when the card was added.
              So switching your price in Settings compares like with like. A price that is already there is never
              changed: a card from an uploaded file keeps the file's price, a moved card keeps its own, and more
              copies of a printing you already have keep the first copy's. The one exception: when you change a
              card's <Strong>printing or finish</Strong> (foil, etched) in Edit, it is a different card with a
              different price, so the added price starts over from today's price. Changing only the language or condition keeps it. A card you owned before all the prices
              were saved keeps the one it had; the others start from the day its binder or list is next opened,
              and are marked <Strong>since</Strong> that day. A card with no price for the one you picked shows
              only today's.
            </P>
          </>
        ),
      },
      {
        id: 'my-binders-search',
        title: 'Searching your binders',
        body: (
          <>
            <P>
              The <Strong>Search your binders</Strong> bar sits at the top of The Shelf and
              above the cards in every binder. It only looks at the cards in your binders. Start
              typing a card's name: part of it is enough, and small typos are fine ("demnic"
              still finds Demonic Tutor).
            </P>
            <Bullet>
              <Strong>Inside a binder</Strong>, the binder narrows to the matching cards as you type
              (small typos are fine). In the <Strong>List</Strong> and <Strong>Grid</Strong> views the cards that
              don't match disappear, and a line says how many match ("2 of 15 cards match"). Press <Strong>Return</Strong>{' '}
              (the keyboard's Search key, or <Key>Enter</Key> on a computer) and every card comes back, scrolled to the
              best match, which <Strong>pulses</Strong> until you touch the cards. Clear the box to bring everything back.
            </Bullet>
            <Bullet>
              A list drops down under the bar only when what you typed isn't an exact card name, with the
              closest names, each with what the List view shows under a card's name: its casting cost, set symbol,
              set code and card number (and "×3" if you have several copies). Searching the whole Shelf
              also shows the binder's name. Searching the whole <Strong>Shelf</Strong> always shows the list, since the cards
              are in other binders. On The Shelf's own search bar, the list always shows.
            </Bullet>
            <Bullet>
              Tap (or click) one.<OnComputer> On a computer you can also use the <Strong>up and down arrow
              keys</Strong> and press <Key>Enter</Key>.</OnComputer> <Key>Enter</Key> on its own goes to the top match.
            </Bullet>
            <Bullet>
              The binder opens with the card <Strong>glowing</Strong>. The glow goes when you tap the binder or press a key.
            </Bullet>
            <Bullet>
              Inside a binder, the switch beside the search bar says what's searched: <Strong>Current</Strong> (just
              that binder, to start) or, switched off, <Strong>Shelf</Strong> (every binder).
            </Bullet>
            <OnComputer><Bullet>On a computer, <Key>Escape</Key> closes the list (press it again to empty the box).</Bullet></OnComputer>
          </>
        ),
      },
      {
        id: 'my-binders-scan',
        title: 'Scanning cards with the camera',
        body: (
          <>
            <P>
              The <Strong>Scan</Strong> button (the camera) opens the card scanner: point your camera at a card and add it to a binder.
            </P>
            <P>
              In the phone app (no internet needed): line a card up in the corners and tap the round button, pinch to zoom, tap the picture to focus, and use the torch button in dim light (the picture button next to it chooses a photo of a card). Small buttons on the picture (like 0.6x, 1x and 2x) set the zoom level while you watch, and on a phone with more than one lens on the back the phone swaps to its ultra-wide or zoom lens by itself as the level changes. The first time, it asks to use your camera. The rest of this works the same on both.
            </P>
            <P>
              On the website it shows the
              camera with a card-shaped guide: line a card up in the corners and tap the round button (or tap the picture button
              to choose a photo of a card). The <Strong>Track card</Strong> button at the top is on to begin with (it stays off if you switch it off), and means no lining up:
              hold the card at any angle on a plain surface (it finds the card by its edges, so its colour doesn't matter much), an outline appears around it,
              and when it holds still for a moment it is straightened and scanned by itself (the round button scans it at once). The scanner follows the card from picture to picture, so one bad moment doesn't make the outline blink away, and it snaps the corners onto the card's real edges before straightening it. It also checks its own cut-out: if the card's border was missed (a dark sleeve or a dark mat can hide it) or the text doesn't make sense, it reads a wider cut-out too, and for a chosen photo it also tries the card upside down and other places in the picture, and keeps the read that makes the most sense. The Android app does the same from build 4f16172c on (and the AI art matching runs on the phone too from build eb3ad19e on): if the read from the guide box makes little sense, it looks for the card in the whole photo, cuts it out flat and reads that (a chosen photo is always checked this way).
              Move the card away, or to a new spot, or put a different card down in its place, to scan another. Tap Track card to switch it off and line the card up in a guide instead. The phone app has Track card too: it follows the card in the live picture, and when the card has held still it takes a photo and cuts the card out of it. With Track card off, a card that is not lined up in the corners when you tap the round button is still looked for in the whole photo.
            </P>
            <P>
              It reads the card's name and the small print at the bottom left, finds the exact
              printing in the <Strong>Card catalogue</Strong> you download in <HelpLink to="settings-catalogue">Settings</HelpLink> (the scanner offers it the first time; without it the scanner doesn't work, and choosing <Strong>Not now</Strong> brings up a warning saying so), and
              slides up a sheet with the card's picture, set and number, how many (− 1 +), the finish button (foil, like in the Card
              Finder), the language (just its letters; the list has the full names) and <Strong>Add to collection</Strong>, which asks
              where it should go: pictures of a binder, a list and a deck sit at the top (tap one to choose which), and each list starts with <Strong>+ Binder</Strong> (or + List, + Deck) to make a new one. A binder or a list adds a copy; a deck puts it on its Maybe board.
            </P>
            <P>
              <Strong>Wrong printing?</Strong> lets you pick another printing. A card with no readable small print (older cards)
              is found from its name, and every printing is scored on how well its artwork (the strongest clue), border, copyright year
              and set symbol fit your photo. The best one is offered as a likely answer only when it is clearly ahead; otherwise you pick
              from the list (it's never added by itself), with the printings that fit best first, then an <Strong>Other printings</Strong> divider and the card's remaining printings, in case a clue was misread. Beside the <Strong>Use</Strong> button on that screen is the finish button (not foil, foil or etched), because a photo can rarely show whether a card is foil: pick the printing, set the finish, then tap Use, and the card goes on the list with both. A printing that comes in only one finish can't be changed.
            </P>
            <P>
              <Strong>Stack</Strong> mode (the one the scanner starts in; tap <Strong>One card</Strong> for a single card at a time) scans one card after another into a list
              (a card scanned again adds a copy); ones it wasn't sure of are marked PICK or FIX to sort out at the end, and the
              list's <Strong>Add N to collection</Strong> adds them all. The list is kept on this device, so it is still there after the page is refreshed or the app is closed and opened again (the scanner then opens in Stack mode); it is not sent to your account, so it doesn't show on your other devices. Each row shows the price store's icon and the price of one copy beside the set and number, and a card's window shows it under the rarity (the store and price are the ones picked in Settings, for the finish chosen; a card with no price, or one still waiting for a printing to be picked, shows none in the list). Tap a row to change that card: its window opens in front of the list (tap outside it to close just the window). The title says "Scanned · N", the arrow "Back to the camera" and the <Strong>Keep scanning</Strong> button return to the camera, and a note says how many cards "need a look" (tap them, or add the list as it is). Each row can show FOIL, ETCHED, language and ×N tags, and a card opened from the list has a <Strong>Done</Strong> button instead of Add to collection. The cross on a row takes that card off, and <Strong>Clear all</Strong> at the top right empties the whole list after asking once.
            </P>
            <P>
              <Strong>Trainer accounts only</Strong> (the Trainer right, given on the Admin page; Admins have it): on the website, the photos of scans the scanner wasn't sure about, ones where you changed the printing or the language, and ones nothing could be read from are sent to the server automatically to train the scanner with (marking a card foil doesn't count, since a photo can't show it). A card's row also has a small <Strong>Wrong</Strong> box: if the scanner got a card wrong, tap it, and the card's photo is sent too and the card comes off the list, the same as the cross does. Only photos taken since the page was opened can be sent, and it all happens quietly in the background. The scanner options (the gear) have a <Strong>Send photos for training</Strong> switch, on by default and only shown to trainers: switch it off and no photo is made or sent. The photos are collected into a folder on the computer with the server's download script, to be used later.
            </P>
            <P>
              In Stack mode the phone doesn't wait for one card to be worked out before
              it takes the next photo (a few can be waiting at once, shown beside the count as, say, <Strong>12+2</Strong>), so a pile goes
              faster.
            </P>
            <P>
              The small <Strong>gear</Strong> button beside the scan button opens the <Strong>scanner options</Strong>, all optional and kept on
              this device: <Strong>Lock to a set</Strong> (pick the set you're sorting through, like Dominaria, and the scanner only looks for
              printings from it, which is quicker and surer; the gear turns orange and shows the set's code, and a card that has no printing in that set is
              still found but is never added without you checking it), <Strong>When it isn't sure</Strong> (<Strong>Ask me</Strong> shows the printing
              choices, <Strong>Best guess</Strong> takes the most likely printing and carries on, and you can still change a card in the list; a card whose own set code names a set the catalogue has no printing of that card in, usually a card newer than the catalogue, is never guessed: the scanner says so and shows the closest printings for you to choose from),{' '}
              <Strong>Start cards as</Strong> (non-foil or foil), <Strong>Show how long each scan took</Strong> and, on the website and (in builds that have the AI model runner) in the Android app,{' '}
              <Strong>AI art matching (experimental)</Strong>: an extra way of telling printings of the same card apart by comparing their artwork
              with an AI model.
            </P>
            <P>
              It only shows for accounts with the <Strong>AIScan</Strong> right (and Admins), given on the Admin page; everyone
              else doesn't see it, and the scanner never uses the AI for them. It starts switched on (you can switch it off), and needs a one-time download of about 42 MB (on Android it is kept as files in the app, and the same AI model runs on the phone itself)
              from the WUBRG'r server (the line under the switch says{' '}
              <Strong>AI files not downloaded</Strong> and has a <Strong>Download AI files</Strong> button with a progress bar while it downloads, then <Strong>AI files: ready</Strong> and a <Strong>Delete AI files</Strong> button, which asks first and frees the space; you can download them again at any time). The first time such an account opens the Scanner on a device that has the card catalogue, a pop-up offers the download (once only on each device; on a new device the catalogue is offered first, and this one follows when the catalogue has finished downloading); tapping <Strong>Download</Strong> opens a window with a progress bar and a percentage that stays up until the download is done (keep the app open), and says so if it fails, with a <Strong>Try again</Strong> button;
              without the files it does nothing and the scanner works as usual. Once the catalogue is on the device, and you've opened the
              scanner once with a connection, it works with no internet. On the website's Track card mode, while a card holds still the scanner keeps up to
              three small pictures of it, and when the AI isn't sure it blends them (sharper, surer pictures count more) so one blurry moment can't mislead it.
            </P>
            <P>
              When a card's name can't be read at all (a stylised title, an old faded frame, a full-art land), the AI looks for the card by its artwork
              across every card in the catalogue and offers a short list to pick from, with the most likely printing first; it only picks one for you
              when it is clearly sure and no other printing wears the same picture.
            </P>
            <P>
              If the app closed by itself while the camera was starting, the Scan screen opens next time with the camera switched off and a <Strong>Start camera</Strong> button (the picture button still works, so you can scan from a photo). When the phone app starts after a crash like that (or any other time it closed unexpectedly), a pop-up says <Strong>The app closed unexpectedly last time</Strong> and asks <Strong>Copy the details to send to the developer?</Strong>: tap <Strong>Copy details</Strong> to put the last steps on your clipboard, or <Strong>Dismiss</Strong>. Each crash is only asked about once. On the Scan screen itself a notice, <Strong>The app did not close properly last time</Strong>, has <Strong>Copy details</Strong>, <Strong>Dismiss</Strong> and <Strong>Show details</Strong> (or <Strong>Hide details</Strong>) buttons. In the phone app, Settings, About also shows a <Strong>Last crash report</Strong> row with the same details when the phone recorded one.
            </P>
          </>
        ),
      },
      // Quick fixes when a scan fails
      {
        id: 'scan-trouble',
        title: 'When the scanner won\'t read my card',
        body: (
          <>
            <Bullet>Make sure the <Strong>Card catalogue</Strong> is downloaded (see <HelpLink to="settings-catalogue">Settings</HelpLink>): without it the scanner doesn't work.</Bullet>
            <Bullet>Put the card on a plain surface. A dark sleeve or a dark mat can hide the card's border.</Bullet>
            <Bullet>Hold it still, or switch <Strong>Track card</Strong> off and line it up in the corners.</Bullet>
            <Bullet>In the phone app, tap the picture to focus, and use the torch button in dim light.</Bullet>
            <Bullet>Or take a photo and choose it with the picture button.</Bullet>
            <Bullet>Right card but wrong printing? Tap <Strong>Wrong printing?</Strong> and pick another.</Bullet>
          </>
        ),
      },
      {
        id: 'my-binders-ask',
        title: 'Asking the Help a question',
        body: (
          <>
            <P>
              When you're signed in, there is an <Strong>Ask the Help</Strong> box at the top of this Help screen, above the topic buttons. Type a
              question in your own words and press <Strong>Enter</Strong>. It gives a short answer written by an AI from these
              instructions, with a <Strong>Source</Strong> line naming the exact part of the Help it came from (tap it to go there), and under it the three sections closest in meaning, even when they use different words from
              yours; tap one to jump to it. Empty the box to put the results away. In a wide window the Help splits in two: the box, some example questions to tap, the list of sections and the feedback button are in a column on the left, and the instructions are on the right. The AI can get things wrong, so check the
              source. If the Help doesn't answer your question, it says so.
            </P>
            <P>
              Your question is sent to Cloudflare's AI to find the matches and write the answer. It isn't saved by WUBRG'r. You
              can search 10 times a minute; after that a warning counts down how long to wait. Written answers are limited
              each day (20 for each person); after that you still get the sections. A line under the box says how many written answers
              you have left today.
            </P>
          </>
        ),
      },
      {
        id: 'my-binders-ask-rules',
        title: 'Searching the Magic rules',
        body: (
          <>
            <P>
              Under the <Strong>Ask the Help</Strong> box there is a switch, <Strong>Search the Magic rules</Strong>. Off (the usual), the box searches
              these instructions for how to use the app. On, the same box searches the official Magic: The Gathering <Strong>Comprehensive
              Rules</Strong> instead, so you can ask a game question such as "What does trample do?" or "What is priority?". The box tells you which one
              it is searching, and the switch stays where you left it.
            </P>
            <P>
              The rules answer is a few sentences written by an AI from the rules it found, with a <Strong>Source</Strong> line naming the rule or
              keyword it came from. Under it are the matching rules, each with its whole text. Nothing there is a link, because a rule has no Help page.
              The AI can get things wrong and it is not a judge, so read the rule text under the answer. If the rules don't answer the question, it
              says so, and it never makes a rule up.
            </P>
            <P>
              The rules come from an outside source: the Magic rules are looked up by a separate program called an MCP server (mtg-oracle), which is
              unofficial and not made by Wizards of the Coast. Your question is sent to Cloudflare's AI and isn't saved by WUBRG'r. You can search 10
              times a minute. Rules answers have their own daily limit (15 for each person); after that you still get the matching rules, just no written
              answer. A line under the box always says how many written answers you have left today for the search that is switched on; if everyone's shared
              limit has run out, it says so. This works the same on the website and in the phone app.
            </P>
          </>
        ),
      },
      {
        id: 'my-binders-links',
        title: 'Getting around',
        body: (
          <>
            <P>The five <Strong>icons</Strong> along the bottom of the screen take you to the main parts of the app, from left to right:</P>
            <Bullet>
              <Strong>Home</Strong> (the house): the welcome screen. When you're signed in, it has just a <Strong>Go to your binders</Strong> button. When you're using
              the app locally, it has that button and also <Strong>Login</Strong> and <Strong>Create account</Strong>, so you can sign in whenever you like.
              To get the app itself, see <HelpLink to="help-phone">Putting WUBRG'r on your phone</HelpLink>.
              Under that is <Strong>Latest changes</Strong>: what's new in each version of the app (marked <Strong>dev</Strong> while it is still being developed), newest first
              (tap <Strong>Show older changes</Strong> for the rest). The version you have is the one at the top; it is
              also in <Strong>Settings → About</Strong>. On the phone app the list goes up to the version that is installed.
            </Bullet>
            <Bullet>
              <Strong>The Shelf</Strong> (the row of books): your binders, lists and decks. It takes you back to
              wherever you were in the shelf, like the binder you had open, even after a trip
              to Settings or the Card Finder. (On a phone, if you're already inside a binder or list, tapping it takes you
              up to the main page instead: the shelf of binders, or the lists page.) The <Strong>Binders</Strong>, <Strong>Lists</Strong> and <Strong>Decks</Strong> buttons
              in the header do the same for their own part: after visiting Lists, the Binders button opens
              the binder you were in, not the shelf.
            </Bullet>
            <Bullet><Strong>Card Finder</Strong> (the magnifying glass): the MTG Card Finder, to look up any card.</Bullet>
            <Bullet>
              <Strong>Scan</Strong> (the camera): the card scanner, to point your camera at a card and add it to a binder
              (see <HelpLink to="my-binders-scan">Scanning cards</HelpLink>).
            </Bullet>
            <Bullet>
              <Strong>Help</Strong> (the round <Strong>?</Strong>): these instructions, opened at the part for the screen you were on.
            </Bullet>
            <P>
              <Strong>Settings</Strong> (the gear) is not along the bottom on a phone. Its button is at the top right of the
              <Strong> Home</Strong> screen: the theme (light or dark) and more (see <HelpLink to="settings">Settings</HelpLink>).
              For an admin, the Admin page is reached from Settings.
            </P>
            <P>
              Each tab remembers where you were, so switching back finds it just as you left it.
            </P>
            <P>
              <Strong>On a tablet, an opened foldable phone, or the website in a wide window</Strong>, the
              tabs move from the bottom to a <Strong>menu down the left side</Strong>. It has Home, a{' '}
              <Strong>The Shelf</Strong> heading (tap it to go back to where you were in the shelf, or, if you're inside a binder or list, up to its main page) with <Strong>Binders</Strong>, <Strong>Lists</Strong> and <Strong>Decks</Strong> under
              it (each opens the last place you were in that part; the one for the part you're inside goes up to its main page), Card Finder, Scan, Settings and Help. At the bottom is your account: tap it for Account
              settings, Sync now and <Strong>Log out</Strong> (which asks "Are you sure?" first); click or tap anywhere outside that small menu (or press Esc) to close it. Logged
              out, it has Log in and Create account buttons. On a narrower window, or a phone held
              sideways, the menu is just the icons on its own; if they don't all fit on the screen (a phone held sideways), swipe the menu up and down to reach the rest, down to your account at the end. On a wide window, the small round arrow button at the top of the menu collapses
              the menu to just the icons (and expands it again); the app remembers your choice. With the menu
              showing, the header leaves out its own small Binders, Lists and Decks buttons, since the menu has them (and the Home screen leaves out its Settings button). A normal
              phone keeps the tabs along the bottom.
            </P>
          </>
        ),
      },
      // Sync trouble
      {
        id: 'help-sync',
        title: 'If syncing doesn\'t finish',
        body: (
          <>
            <P>
              If logging in works but the first sync doesn&apos;t finish, a red-edged banner at the top of The Shelf says <Strong>Signed in, but syncing didn&apos;t finish</Strong>, with the reason, a <Strong>Try again</Strong> button and a cross to dismiss it. It stays until you do one or the other.
            </P>
            <P>
              If your account can&apos;t be loaded on a device after you log in, Binders, Lists and
              Decks say <Strong>Couldn&apos;t reach your account</Strong> with a <Strong>Try again</Strong>{' '}
              button (and <Strong>Loading your account…</Strong> while it is on its way). Nothing is lost:
              they are still in your account. The line under your name in the side menu says{' '}
              <Strong>Synced</Strong> only when the last sync worked, and <Strong>Couldn&apos;t sync</Strong>{' '}
              when it didn&apos;t.
            </P>
            <P>
              The round <Strong>?</Strong> (the last icon along the bottom on a phone, or <Strong>Help</Strong> in the side menu) opens these instructions,
              at the part for the screen you were on. The tabs along the bottom (or the menu down the side) stay
              there while you read, so you can leave Help for any part of the app.
            </P>
          </>
        ),
      },
      // Going back
      {
        id: 'help-back',
        title: 'The back arrow',
        body: (
          <>
            <P>
              Every screen has a <Strong>back arrow</Strong> at the top left. It works like a
              browser's Back button: it takes you to the page you were just on, and tap it again to
              go back further, one page at a time, all the way to the page you first opened the app
              on. It goes back through every kind of move: the tabs, the side menu, the Binders,
              Lists and Decks buttons, an open binder, Help and signing in. On that first page there
              is nowhere to go back to, so the arrow is grayed out and does nothing. On the website, and in the app installed from your browser, the browser's Back button (and a phone's back swipe) does the same as the arrow; once you are back at the first page, swiping again leaves. On Android, the
              phone's own Back button or gesture also goes back; on an iPhone, you can also swipe
              in from the left edge of the screen.
            </P>
            <P>
              <Strong>Back puts the page back the way you left it</Strong>: scrolled to the same spot,
              on the same tab, with your search, filters and view as they were. So if
              you were halfway down your collection, that is where you land. A card you had open
              isn't reopened: you come back to the list behind it. (Opening a page from the menu or
              the tabs works as usual, and reloading or closing the app starts fresh.)
            </P>
            <OnComputer>
              <P>
                Using a keyboard on a computer? Press <Key>?</Key> on a screen to see a list of its
                keyboard shortcuts. On this Help screen, <Key>Tab</Key> moves through the topics and
                links, and <Key>Enter</Key> opens one.
              </P>
            </OnComputer>
          </>
        ),
      },
      {
        id: 'my-binders-install',
        title: 'The app and the website',
        body: (
          <>
            <P>
              WUBRG'r is an app for iPhone and Android phones and tablets, with the open-binder
              icon on your home screen. It's also a website, for any computer or tablet with a
              web browser: <Strong>{WEBSITE}</Strong>. Both work the same way.
            </P>
          </>
        ),
      },
      // How to get the app onto a phone
      {
        id: 'help-phone',
        title: 'Putting WUBRG\'r on your phone (installing the app)',
        body: (
          <>
            <P>
              <Strong>Android:</Strong> open the website on your phone, go to <Strong>Home</Strong> and tap{' '}
              <Strong>Download the Android app</Strong>. Your phone will ask you to allow the install, because it
              doesn't come from the Play Store. Later, when a newer build exists, the app's Home screen says{' '}
              <Strong>A newer version is ready</Strong>: tap it, then open the downloaded file. It installs over the
              old one and keeps your things. iPhones and iPads can't install that file.
            </P>
            <P>
              To keep the website handy, bookmark it. On a phone or tablet's browser, you can
              also add it to your home screen: in Safari, tap the <Strong>Share</Strong> button
              (a square with an arrow), then <Strong>Add to Home Screen</Strong>; in Chrome,
              open the menu (the three dots) and choose <Strong>Add to Home screen</Strong>.
            </P>
          </>
        ),
      },
      // What still works offline
      {
        id: 'help-offline',
        title: 'Using it without internet (offline)',
        body: (
          <>
            <P>
              With no internet, your binders on this device still open and work as usual
              (changes are sent to your account when you're
              back online). Searching for cards
              needs the internet, except that when you're logged in, the card names and any card
              you've looked at before are saved on this device and still work without it. On the
              phone app, card pictures are saved too once you've seen them (Settings →
              Card pictures can save them all ahead of time); pictures not saved yet show the back
              of a Magic card.
            </P>
            <P>
              The card scanner also works offline once the <Strong>Card catalogue</Strong> is on the device and you
              have opened the scanner once with a connection.
            </P>
          </>
        ),
      },
      {
        id: 'my-binders-keyboard',
        title: 'Using the keyboard (computers)',
        computerOnly: true,
        body: (
          <>
            <P>On a computer, these keys work on the Binders page of The Shelf (not on Lists, and not while typing in a box):</P>
            <Bullet><Key>Arrow keys</Key>: move an outline from binder to binder.</Bullet>
            <Bullet><Key>Space</Key>: pick or un-pick the binder the outline is on. Picked binders get a frame and a tick.</Bullet>
            <Bullet><Key>Shift</Key> + <Key>Arrow keys</Key>: pick the binders you move over.</Bullet>
            <Bullet><Key>Ctrl</Key> + <Key>A</Key> (<Key>Cmd</Key> + <Key>A</Key> on a Mac): pick every binder.</Bullet>
            <Bullet><Key>Enter</Key>: open the binder the outline is on (it does nothing while some binders are picked).</Bullet>
            <Bullet><Key>C</Key>: copy the picked binders (or the one the outline is on).</Bullet>
            <Bullet><Key>Delete</Key> (or <Key>Backspace</Key>): delete the picked binders (or the one the outline is on), after asking "Are you sure?".</Bullet>
            <Bullet><Key>Esc</Key>: drop the picks.</Bullet>
            <Bullet><Key>N</Key>: make a new binder (the window with the cover choices).</Bullet>
            <Bullet><Key>?</Key>: show these keys (or click <Strong>Keyboard shortcuts</Strong> under the Sort button).</Bullet>
            <P>
              Every binder and button can also be reached with <Key>Tab</Key> and opened
              with <Key>Enter</Key>. A screen reader also offers each binder's <Strong>Edit</Strong>, <Strong>Copy</Strong>, <Strong>Delete</Strong>,
              <Strong> Move earlier</Strong> and <Strong>Move later</Strong> as actions, and says where it is on the shelf (like "Binder 2 of 5").
            </P>
          </>
        ),
      },
      {
        id: 'my-binders-account',
        title: 'Signing in and out',
        body: (
          <>
            <P>
              Your WUBRG'r account is your main login. You log in from the <Strong>Home</Strong> screen
              (<Strong>Login</Strong>, or <Strong>Create account</Strong> under it), or from the account
              block at the bottom of the side menu. Log out in <Strong>Settings</Strong>, under <Strong>Account</Strong>,
              or from that same block (see <HelpLink to="settings-account">Your account</HelpLink>).
            </P>
            <Bullet>
              <Strong>Logged in</Strong>: Settings → Account shows your name and email, a <Strong>Log out</Strong> button
              and <Strong>Log out everywhere</Strong>. When you log out by hand (from either of those, or the account
              menu), the app asks <Strong>Clear what's saved on this device?</Strong> It says whether your account already
              has everything (if your latest changes haven't been sent, clearing would lose them, and it warns you).
              <Strong> Keep it</Strong> leaves your binders, lists and decks on this device; <Strong>Clear this device</Strong>{' '}
              removes them (your account keeps them, and they come back when you log in; your settings stay).
              <Strong> Reset device memory</Strong> does the same any time.
            </Bullet>
            <Bullet>
              <Strong>Forgot your username or password?</Strong> On the login screen, tap{' '}
              <Strong>Forgot username/password?</Strong>. It emails you your username and a code to set a new password: 10 letters and digits, shown as two halves with a dash. Type or paste it (capitals, the dash and spaces don't matter). It works for 90 minutes, asking again doesn't cancel an earlier code, and at most 5 emails are sent in an hour. A phone app from before version dev 1.0.15 only takes 6 digits in that box: reset the password on the website instead.
              To stop anyone guessing a password, 5 wrong passwords in a row pause logging in to that account for 30 minutes
              (even with the right password). Every 5 more wrong ones start another 30-minute pause. You are never
              forced to change your password; if you don't want to wait, setting a new one
              with <Strong>Forgot username/password?</Strong> lifts the pause at once. Logging in with the right
              password, or setting a new one, starts the count again.
            </Bullet>
          </>
        ),
      },
    ],
  },

  /* ===================== INSIDE A BINDER ===================== */
  {
    id: 'binder',
    title: 'Inside a binder',
    lead: (
      <>
        A binder opens as a <Strong>Grid</Strong> of its cards. The
        two small picture buttons under the search bar switch between <Strong>List</Strong> (the list icon: a
        small picture, the name, the set and number, how many copies you have, and three price lines for one copy: what it is worth today, how
        many percent that has changed since you added the card (green +, red -), and its price when added; on a phone the − 3 + bar moves under the card's name so everything has room) and <Strong>Grid</Strong> (the grid icon: card pictures side by side, each with a thin line under it: the set's symbol in its rarity colour, the set code and number, then the price store's symbol and the price of one copy; on small pictures the set code and store symbol drop away, then the number, so the price is always there). The app remembers your choice
        for the next binder you open, one for a phone-sized window and one for a wide screen, and
        saves it with your account so it follows you to your other devices.
        In the list and grid, the button at the right (it shows the sort in use, like <Strong>A–Z</Strong>) drops
        down a menu: <Strong>Name</Strong> (A to Z), <Strong>Newest added</Strong>, <Strong>Price</Strong> (the
        most valuable first, by the price of one copy, so owning several copies doesn't move a card up), <Strong>Price change</Strong> (the button says <Strong>Gainers</Strong>: the card whose price has gone up the most, in percent, since you added it comes first; tap it again for <Strong>Losers</Strong>, the biggest drop first; cards with no added price, or no price today, always go last), <Strong>Color</Strong> (White, Blue, Black, Red, Green, then each
        two-color pair, then three colors and more, each exact set of colors in its own group, then colorless,
        then Lands in color order: Plains, Islands, Swamps, Mountains, Forests, then other lands), <Strong>Set</Strong> (the oldest set first), <Strong>Type</Strong> (Creatures, Enchantments,
        Artifacts, Sorceries, Instants, Battles, Planeswalkers, Lands, then anything else; anything that is a
        Land counts as a Land, even an Artifact Land), <Strong>Rarity</Strong> (Mythic,
        Rare, Uncommon, Common, Special) and <Strong>Mana value</Strong> (the cheapest first). Tap the sort already
        in use again to <Strong>reverse it</Strong>: Z to A, oldest added first, cheapest first, newest set first, most
        common first, or highest mana value first (<Strong>Color</Strong> and <Strong>Type</Strong> have no reverse). Cards that tie
        are in name order, and a card with nothing to go by (like no price) is always last.
        Binders, card lists, decks and the PRISM Cards tab each remember their own sort (and its direction), so
        choosing one in one place never changes the others; each follows your account to your other devices.
        Binders, card lists and decks also have a <Strong>Then by</Strong> part at the bottom of the Sort menu. It
        decides the order inside each group, for cards the main sort can't tell apart: <Strong>Type</Strong> then{' '}
        <Strong>Mana value</Strong> puts the cheap creatures first, and <Strong>Name</Strong> then{' '}
        <Strong>Price</Strong> lines up every printing of one card from the priciest down. Pick one of Newest added,
        Price, Price change, Color, Set, Type, Rarity or Mana value (the one you picked on top isn't offered), tap it
        again to flip it the other way round, or pick <Strong>Nothing extra</Strong> to switch it off, and cards that
        still tie stay in name order. When one is on, the Sort button shows its little picture after a small arrow and
        its border turns orange. The header bars and their counts still follow the main sort only. Binders, lists and
        decks each remember their own Then by, and it follows your account to your other devices. A deck's cards
        start as <Strong>Type</Strong> then <Strong>Color</Strong> (the creatures together, in white, blue, black, red,
        green order, then the artifacts, and so on) until you pick a different sort or switch Then by to
        Nothing extra; binders and lists still start as Name with nothing extra. (The Sort menu
        scrolls if it is taller than your screen.)
        In the list and grid, a small <Strong>header bar</Strong> goes
        in above each group: the letter (A, B, C...) for Name; the mana symbols for Color (always in the order W U B R G, and the same colors are one group however they were saved (white-blue and blue-white are one bar). Cards with a two-color hybrid symbol (like Boros Reckoner's red-or-white) get a bar of their own for each pair, drawn with the hybrid symbol and placed after all the other multicolor bars; a hybrid card that only counts as one color (like Beseech the Queen) stays in that color's bar, and one that counts as all five stays with the five-color cards. The colorless
        diamond for colorless, a little mountain for Lands); the type's name for Type; the set's symbol,
        code and name for Set; and the number in a mana symbol for Mana value. Each header bar also shows, in quiet
        grey right after its name (like "Creature 24"), how many cards are in that group, counting every copy
        (4 Lightning Bolts add 4). Price, Price change, Newest added and
        Rarity have no header bars. To turn the header bars off, use <Strong>Group headers</Strong> under
        <Strong> Collection</Strong> in Settings (it follows your account to your other devices).
        Every card is saved with the details sorting needs (its colors, type, rarity, mana value and
        set's release date), in the binder's .CSV and .JSON files too, so the sorts don't wait on the
        internet; cards made before that get them filled in the first time you open their binder. Sorting only changes how the list and grid are shown. A foil card has a rainbow border in every view. Tap a card in the list or grid for its card screen: what you own,
        a pencil to edit it (its version, copies, finish, language, condition), icons to move it to another binder or a list, add a copy to a deck, or remove it, tap its picture to open it in the Card Finder, and its rules on a sheet you slide up.
        In the list, each card's row has its name, then its casting cost (in Magic's own mana symbols),
        its set's symbol, its set code and number (with a <Strong>*</Strong> for a foil or <Strong>**</Strong> for
        an etched foil), and its type line. In the list and the grid, each card has a <Strong>− 3 +</Strong> bar (in the grid it's along the card's
        bottom): tap <Strong>+</Strong> or <Strong>−</Strong> to change how many
        copies you own (<Strong>−</Strong> on the last copy asks whether to remove the card). On the website, the <Strong>−</Strong> and <Strong>+</Strong> buttons beside
        Sort change <Strong>how many cards sit across</Strong> the grid (+ for more, smaller cards, − for fewer, bigger ones), and on a phone, tablet or touch screen you can <Strong>pinch</Strong> the grid with two fingers (spread apart for fewer, bigger cards, pinch together for more, smaller ones) to do the same. The grid stretches smoothly under your fingers, with a dashed outline and "n across" showing about how big the cards will be, and the number across in the middle of the screen, and snaps to that many when you let go, keeping the card you were pinching on the screen. A phone-sized window can show 1 to 6 across, a wide one 2 to 12, and each remembers its own number (saved with your account, so it follows you to your other devices). <HelpLink to="settings-layout">Settings</HelpLink> changes the same numbers. The <Strong>Card Finder's</Strong> picture results are drawn by the same grid as a binder's: the same number across, the same spacing, the set symbol, set code and number under each card, and pinching works there too, so changing the number in a binder (or in Settings) changes the Card Finder too. (There is no price under Card Finder pictures, and no − 3 + bar, because the cards aren't yours.)
        <OnComputer>On a computer you can also drag a card's picture (or its link) from Scryfall or EDHREC in another browser
        window and let go anywhere over the cards in the list or grid: the card is added, or as one more copy if you already have that exact printing. It appears wherever the sort in use puts it,
        and the view scrolls to it and highlights it for a moment. In a card list it's added the same way, at the end of the list.</OnComputer>
        To add a card from the list or grid, tap the red <Strong>+</Strong> in the corner: it opens the Card
        Finder, and the card goes into the binder (a printing you already have there gets one more copy).
        In every view, a line under the buttons shows how many cards the binder holds, how many different
        ones, how many different card names there are (<Strong>distinct</Strong>: a card in several
        sets, or as a foil, counts once), and what they're all worth at the store chosen
        under <Strong>Price store</Strong> in Settings. A list shows the same line.
        The binder's name is at the top of the screen, with a check mark beside it: green when everything is
        saved, red when it isn't yet. A binder has no pages and no size limit of its own: only your account's room limits it.
      </>
    ),
    sections: [
      {
        id: 'binder-finding',
        title: 'Finding a card',
        body: (
          <>
            <P>
              The <Strong>Search your binders</Strong> bar above the cards finds any card you
              own. Type part of its name and pick it from the list. The right binder opens with the card <Strong>glowing</Strong>.
            </P>
            <P>
              It searches this binder (<Strong>Current</Strong>, under the switch beside the search
              bar). Tap the switch to search every binder instead (<Strong>Shelf</Strong>). (More in <HelpLink to="my-binders-search">Searching your binders</HelpLink>.)
            </P>
          </>
        ),
      },
      {
        id: 'binder-adding',
        title: 'Adding cards',
        body: (
          <>
            <Step n={1}>Tap the red <Strong>+</Strong> in the corner. This opens the MTG Card Finder.</Step>
            <Step n={2}>
              Search for the card and pick the exact set, version and language you own
              (see <HelpLink to="finder-search">MTG Card Finder</HelpLink>).
            </Step>
            <Step n={3}>
              Tap the round <Strong>+</Strong> button beside the card. It goes into the binder, and you're taken back to it.
            </Step>
            <P>
              <Strong>On a computer, you can also drag one in from Scryfall or EDHREC.</Strong> With
              scryfall.com or edhrec.com open in another browser window beside the binder, drag a
              card's picture (or its link) over the binder's cards and let go: that exact card (printing, language
              and side) is added, and the view scrolls to it.
            </P>
            <P>
              To <Strong>look at a card</Strong> already in the binder, tap it: its menu opens, the same one
              as in the List and Grid views. <Strong>Tap the card's picture</Strong> in that menu to open it in the
              Card Finder.
            </P>
            <P>
              Cards added as a foil (shiny) or an etched foil have a <Strong>rainbow border</Strong>,
              so you can tell them apart at a glance. Tapping the picture in its menu opens it in the Card Finder
              with Foil (or Etched) already chosen.
            </P>
          </>
        ),
      },
      // Changing what kind of copy you own
      {
        id: 'binder-finish',
        title: 'Foil (shiny), language and condition (worn or damaged)',
        body: (
          <>
            <P>
              Tap the card, then the <Strong>pencil</Strong> (Edit). There you can set its <Strong>finish</Strong>{' '}
              (normal, <Strong>foil</Strong>, which is the shiny kind, or etched foil), its <Strong>language</Strong>{' '}
              (for example Japanese) and its <Strong>condition</Strong> (how worn, played or beat up it is, from Near
              Mint downwards). Foil cards get a rainbow border.
            </P>
          </>
        ),
      },
      {
        id: 'binder-copies',
        title: 'How many copies (two, three or more of the same card)',
        body: (
          <>
            <P>
              Along the bottom of each card is a small <Strong>− 1 +</Strong> bar showing how
              many copies of that card you own: if you have two, three or more of the same card in a binder, press <Strong>+</Strong> until the number matches.
            </P>
            <Bullet><Strong>+</Strong> adds a copy (up to 999).</Bullet>
            <Bullet>
              <Strong>−</Strong> takes a copy away. If it's the last copy, you're
              asked <Strong>Remove card?</Strong> first. <Strong>Yes, remove</Strong> takes the card
              out of the binder; <Strong>No</Strong> keeps it.
            </Bullet>
          </>
        ),
      },
      {
        id: 'binder-dragging',
        title: 'Opening a card',
        body: (
          <>
            <P>
              <Strong>Tapping a card</Strong> opens its card screen (a sheet on a phone, a pop-up in the middle on a wide
              window; tap outside it to close it). On a wide window the card's information sits beside the picture, the rules
              text is always showing, and the icons run along the bottom of the pop-up. You see a big picture of the card (tap the picture to
              open the card in the Card Finder). Under it (beside it on a wide window) come the card's name (with a <Strong>Foil</Strong> or <Strong>Etched</Strong> tag beside it; a card printed under another name shows that name, with "Real name" just under it), its set's symbol in
              the color of its rarity (red mythic, gold rare, silver uncommon, black common, purple special) with the set code and number, then the icon of your <Strong>Price store</Strong> (Settings) and the price of one copy, and a
              bar: language, condition, the binder's name with a small binder drawing, and, further along, a binder drawing with how many
              copies of the card you own in all your binders. Each icon along the bottom has a small word under it (Edit, Move, Add, Delete, and in a deck Main deck, Sideboard, Maybe, Commander...). They are the
              <Strong> pencil</Strong> (Edit), the <Strong>binder with a +</Strong> (Move to another binder) and the red
              <Strong> trash can</Strong> (Remove from this binder, it asks first). <Strong>Edit</Strong> changes the <Strong>version</Strong> (the drop box at the top: tap it to see every printing of the card, 3 to 5 across, and type a set name, set code or number to narrow them; the picture, set and number change but your copies and condition stay), the copies
              (<Strong>−</Strong> and <Strong>+</Strong>), the <Strong>finish</Strong> (tap it to step through the finishes that
              printing comes in: normal, foil, etched), the <Strong>language</Strong> (the card's picture changes to that language)
              and the <Strong>condition</Strong>: Mint (M), Near Mint (NM), Lightly Played (LP), Moderately Played (MP), Heavily Played (HP)
              or Damaged (Dmg). The bar under the card shows the short forms, and the language by its letters (EN, FR, JA...). A card with no condition counts as Near Mint, and the
              condition is saved with the card in your account and in downloaded files. <Strong>Conditions are kept apart:</Strong> a Near Mint copy and a Lightly Played copy of the same printing are two
              entries in a binder or list, each with its own count, and when they sit side by side each shows a small badge (NM, LP...) so you can tell them apart (a card that
              differs in language or foil is told apart by its picture, so it gets no badge). The <Strong>+</Strong> in the Card Finder, a dropped picture and the scanner add a Near Mint copy, so they add to the Near Mint entry (or make one). An etched foil is kept apart from a plain foil the same way. A deck doesn't care about condition. What the card does (its rules text, without the flavor text) is on a sheet that slides up over the
              card screen: slide up from the <Strong>Slide up for rules</Strong> strip (or tap it), and slide it down, or tap outside it, to put it away.
              <Strong> Swiping to another card:</Strong> on the card screen, <Strong>swipe left</Strong> to see the next card in the binder or <Strong>swipe right</Strong> for the one before it (on the website, press the right and left arrow keys; a mouse drag does not switch cards). It follows the order the cards are showing in, after your sort and search, and it stops at the first and last card. It is switched off while you are editing the card or while the rules sheet is open.
            </P>
            <P>
              The <Strong>deck with a +</Strong> puts a <Strong>copy</Strong> of the card in a deck, and the card stays where it is: pick
              the board (<Strong>Main deck</Strong>, <Strong>Sideboard</Strong> for a format that has one, or <Strong>Maybe</Strong>), then the deck; each deck shows how many copies it
              already has. If the card is banned in that deck's format, the deck already has as many copies as its format allows, or the main deck would get too big, it asks
              first, and <Strong>Add anyway</Strong> goes ahead. The binder with a + <Strong>moves</Strong> the card to another binder, and the
              <Strong> list with a +</Strong> <Strong>moves</Strong> it to a list (a list is for cards leaving your collection, so the card leaves the binder; with several copies it asks how many to move).
            </P>
          </>
        ),
      },
      {
        id: 'binder-removing',
        title: 'Removing cards',
        body: (
          <>
            <P>There are two ways to take a card out of a binder:</P>
            <Bullet>
              Tap the card to open its menu, then tap <Strong>Remove from
              this binder</Strong> (it asks first).
            </Bullet>
            <Bullet>
              Or press <Strong>−</Strong> on its copies bar until the last copy, then
              answer <Strong>Yes, remove</Strong>.
            </Bullet>
          </>
        ),
      },
      {
        id: 'binder-moving',
        title: 'Moving to another binder',
        body: (
          <>
            <Step n={1}>
              Tap the card to open its menu, then
              tap <Strong>Move to another binder</Strong>.
              A list of your other binders pops up from the bottom of the screen, with each
              one's card count.
            </Step>
            <Step n={2}>
              If you own more than one copy, set <Strong>How many to move</Strong> at the top of the
              list with <Strong>−</Strong> and <Strong>+</Strong>. The rest stay where they are (in a list too: the list keeps the copies you didn't move).
            </Step>
            <Step n={3}>
              Tap one of your other binders. The card is added to it, or, if
              that binder already has the same printing (and both are foil, or both aren't), it's
              added to that card's copies.
            </Step>
            <Step n={4}>
              Or, to start a new binder with the card in it, tap <Strong>New binder</Strong> at the
              end of the list, then pick its name, symbol and cover and tap <Strong>Create binder</Strong>.
            </Step>
            <P>Tap the <Strong>×</Strong> or the dimmed area above the list to leave the card where it is.</P>
          </>
        ),
      },
      {
        id: 'binder-saving',
        title: 'Saving and backups',
        body: (
          <>
            <P>
              Every change saves by itself. The check mark beside the binder's name shows how
              it's going: <Strong>green</Strong> when everything is saved on this device,
              <Strong> red</Strong> while a change
              is still being saved or couldn't be. Tap the check mark to see which.
            </P>
            <P>
              Logged in to your account, changes are also sent to the server in the background every few
              seconds, and changes from your other devices arrive every couple of minutes. This rests while the app
              is hidden or closed, and on the website also after 5 minutes without a tap, click or key press;
              it catches up as soon as you come back.
            </P>
            <P>
              No internet? You can keep working: your changes are kept on this device, and they're
              sent to your account as soon as you're back online. Card
              pictures that can't be downloaded show the back of a Magic card instead.
            </P>
            <P>
              To keep your own copy of a binder, tap the <Strong>down
              arrow</Strong> button under the search bar, beside the List and Grid buttons: it offers a .CSV file, a .TXT file or
              <Strong> Copy the list</Strong><OnComputer> (or press <Key>D</Key> on a computer to save the .CSV at once)</OnComputer> (see <HelpLink to="my-binders-backup">Binder files</HelpLink>).
            </P>
          </>
        ),
      },
      {
        id: 'binder-keyboard',
        title: 'Using the keyboard (computers)',
        computerOnly: true,
        body: (
          <>
            <P>On a computer, these keys work anywhere in a binder (not while typing in the search bar):</P>
            <Bullet><Key>D</Key>: download this binder as a .CSV file.</Bullet>
            <Bullet><Key>?</Key>: show these keys (or click the <Strong>keypad</Strong> button at the top right).</Bullet>
            <P>
              Every button and card can also be reached with <Key>Tab</Key> and pressed
              with <Key>Enter</Key>. If you use a screen reader, changes are read out as you go.
            </P>
          </>
        ),
      },
    ],
  },

  /* ===================== MTG CARD FINDER ===================== */
  {
    id: 'finder',
    title: 'MTG Card Finder',
    lead: (
      <>
        The MTG Card Finder (the <Strong>Card Finder</Strong> tab) looks up any Magic card
        (using Scryfall's card list), shows its picture and details, and adds it to your
        binders, lists or decks. You can use it without signing in; adding to a binder needs you to be signed
        in or using the app locally. When you're logged in, card information comes through the
        WUBRG'r server and is saved on your device, so cards you've already looked at open
        quickly and still work with no internet.
      </>
    ),
    sections: [
      {
        id: 'finder-filters',
        title: 'Filtering the cards',
        body: (
          <>
            <P>
              On the Cards tab, the <Strong>Filters</Strong> button beside the search box narrows the cards by what they are, so you can
              find a card without knowing its name. On a phone or a narrow window it opens a full-screen list of choices; on a wide
              window the same list sits in a column beside the cards. The button shows a number when filters are on, and a small chip for
              each one appears under the search box. Tap a chip's <Strong>×</Strong> to switch that filter off, or <Strong>Clear all</Strong>. In the Filters window, <Strong>Reset</Strong> (beside <Strong>Show N cards</Strong>) clears every filter, and the <Strong>X</Strong> at the top closes it. On a wide window (1000 points or more) there is no Filters button: the filters stay open down the left side.
              The cards update as you pick, and the big button at the bottom of the phone's list says how many cards match
              ("Show 4,848 cards"). You can use filters with or without a name typed in the search box.
            </P>
            <P>
              <Strong>Colors:</Strong> tap the color circles (white, blue, black, red, green, colorless). Choose what they mean:
              <Strong> Color identity</Strong> (the colors in a card's cost and its rules text, which is what a Commander deck allows) or
              <Strong> Card colors</Strong> (only the card's own colors). Then choose how to match: <Strong>Includes</Strong> (has all of
              these, maybe more), <Strong>Exactly</Strong> (just these) or <Strong>Only these</Strong> (these or fewer, colorless
              cards too). Colorless on its own finds cards with no colors.
            </P>
            <P>
              <Strong>Card type</Strong> (a card with any of the ticked types, plus a box for words like Elf or Legendary),{' '}
              <Strong>Mana value</Strong> (the total of the casting cost, from and to), <Strong>Rarity</Strong>, <Strong>Rules text</Strong>{' '}
              (words on the card, as a phrase), <Strong>Power and toughness</Strong> (a number, or something like <Strong>&gt;=4</Strong>),{' '}
              <Strong>Set</Strong>, <Strong>Legal in</Strong> (a format), <Strong>Finish and look</Strong> (foil, full art, borderless,
              showcase, promo, reprint; a card must have all you tick), <Strong>Price</Strong> (US dollars) and <Strong>Artist</Strong>.
            </P>
            <P>
              If you know Scryfall's search words you can type them straight into the search box (for example{' '}
              <Strong>t:elf</Strong>, <Strong>o:flying</Strong> or <Strong>mv&lt;=3</Strong>); they work together with the filters.
            </P>
          </>
        ),
      },
      {
        id: 'finder-sets',
        title: 'Browsing by set (the Sets tab)',
        body: (
          <>
            <P>
              The Card Finder has its search box at the very top (it searches whatever is showing: card names, sets, or the set you're in), with two tabs under it: <Strong>Cards</Strong> (the search described below) and
              <Strong> Sets</Strong>. Sets is a list of every set, newest release first. Each row has the set's symbol on
              the left, then the set's name and short code, and under it how many cards the set has and the day it came out.
              Only the main set's own cards are counted, not its tokens or Commander cards.
            </P>
            <P>
              The search box above the list finds a set while you type, and forgives typos, part of a word, or the letters of
              a word in order ("bloomburo" finds Bloomburrow, "trek cmdr" finds the Star Trek Commander set). It looks inside
              the extras too, so "tokens" finds every set that has tokens.
            </P>
            <P>
              Tap a set to see every card in it, as a <Strong>List</Strong>, a <Strong>Grid</Strong> or a third view, the <Strong>checklist grid</Strong> (the tick-box button), which grays out the cards you don't own and puts a small <Strong>×2</Strong> tag on the ones you do, with how many copies you have. "Own" means the card is in one of your binders (cards on lists and in decks don't count), the very same printing, and a foil copy counts. The grids stretch with the browser window, like a binder's. The sort button is the same as an opened binder's
              <Strong> Sort</Strong> button (without Newest added, without Set, since every card is
              from the same set, and without Price change, since prices aren't tracked for every card in every set; it has <Strong>Card number</Strong> instead, which puts the cards in the order of the set, lowest number first, and highest first when flipped; and <Strong>Owned first</Strong>, which puts the cards you have first, with Owned and Not owned header bars, and the missing ones first when flipped, where the button says <Strong>Missing</Strong>). Tapping the magnifying glass from another screen takes you back to the last place you were in the Card Finder: the Cards tab, the list of sets, or the set you were looking in. The Sort menu also has a <Strong>Then by</Strong> part, like a binder's (without Newest added, Set and Price change), that puts cards the main sort can't tell apart in order, such as Type then Price. The List or Grid choice, the sort and the Then by are remembered on this device, so every set opens the way you left the last one. The <Strong>back arrow</Strong> at the top left works as
              everywhere else: from a card it goes back to the set's cards, and from the set's cards back to the list of sets. Tapping the <Strong>Sets</Strong> tab while you're looking inside a set also goes to the list.
              Opening the Card Finder with the <Strong>+</Strong> in a binder, list or deck always starts on the Cards tab.
            </P>
            <P>
              Tap a card for the same pop-up a binder's cards have: its picture, price and rules. For someone using
              the binders it has icons to add the card to a <Strong>Binder</Strong>, a <Strong>List</Strong> or a{' '}
              <Strong>Deck</Strong>. Adding puts in one copy of that printing, in English and not foil unless it only
              comes in foil; change it afterwards where you put it. Tap the picture to open the card in the Card Finder.
            </P>
            <P>
              The search box above a set's cards works like a binder's. With the switch on <Strong>This set</Strong>,
              the cards narrow as you type and the closest names drop down; tap one to jump to it. Switch to{' '}
              <Strong>All sets</Strong> to list printings from every paper set; tapping one opens its set with the card
              highlighted.
            </P>
            <P>
              A set that came with extras (its tokens, Commander decks, Timeshifts, promos, art cards) has a small arrow at
              the end of its row. Tap the arrow to push the rest of the list down and show them right under that set; a
              Commander set's own tokens sit under it, one step in. Tap the arrow again to close them. Tap one of the extras
              to see its cards. Sets that only exist on a computer screen (Arena and Alchemy) are left out.
            </P>
          </>
        ),
      },
      {
        id: 'finder-search',
        title: 'Searching for a card',
        body: (
          <>
            <Step n={1}>Start typing a card's name in the search box at the top. Even one letter is enough.</Step>
            <Step n={2}>
              Pictures of matching cards fill the area under the box, A to Z, as many across as you set for binders (Settings → Collection → Cards across, or pinch the grid to zoom), each with its set symbol, set code and number.
              Two small buttons above the results, the same as on a set's page, switch between the <Strong>Grid</Strong> and a <Strong>List</Strong> (a small picture, the name, the mana cost, set and number, and the type), and on the website the − and + buttons zoom the grid. There is no Sort button: the results come in the order the search gives. The choice is remembered on this device.
              Any word in the name counts, not just the first, so "bolt" finds Lightning Bolt. Scroll down and more
              load. If nothing matches (a typo, say), the cards for the closest names are shown instead.
              Some cards are printed under a different name than their real one (Conqueror's Flail was printed as
              "Ronin's Arsenal"). Type either name and the card is found; its card shows the printed name with the real name under it.
              (Searching a printed name also matches letters in the middle of its words, so a stray card may sneak in.)
              Tap (or click) the card you want.
            </Step>
            <Step n={3}>The card opens, with its picture, name, set and artist, and all its versions. What you typed stays in the search box.</Step>
            <P>
              To get back to your search, tap <Strong>Back to results</Strong> (above the card), which returns to the pictures right
              where you were. Or carry on in the search box: tapping it just lets you keep typing. Typing anything, even one
              letter, or pressing the keyboard's <Strong>Search</Strong> key (<Key>Enter</Key> on a computer) brings the pictures
              back for what's in the box. Tap anywhere else without typing and nothing changes. To start again, tap
              the <Strong>X</Strong> at the right end of the search box. It empties the box, ready for a new name.
            </P>
            <P>
              Looking for a card you already own? Use <Strong>Search your binders</Strong> on The
              Shelf instead (see <HelpLink to="my-binders-search">Searching your binders</HelpLink>).
            </P>
            <P>
              Cards with two sides have a <Strong>Flip card ↻</Strong> button under the picture to
              see the other side.
            </P>
          </>
        ),
      },
      {
        id: 'finder-printing',
        title: 'Set, version and language',
        body: (
          <>
            <P>
              Most cards were printed many times. Use these to pick the exact one you own. The{' '}
              <Strong>Set</Strong> and <Strong>Language</Strong> boxes each drop a scrolling list down right under
              them (or above, if there's no room below), with a check mark on your current choice. Tap a
              choice to pick it, or tap anywhere else to close the list.
            </P>
            <Bullet>
              <Strong>Set</Strong>: every set the card was printed in, with each set's symbol. A card can be in
              hundreds of sets, so there's a <Strong>Type to filter</Strong> box at the top of the list: type part of
              a set's name or code to narrow it.
            </Bullet>
            <Bullet>
              <Strong>Version</Strong>: every version of the card in that set, as small pictures under the
              Set box, each with its number and what's special about it (like "Borderless, Showcase"). The one
              showing has an orange outline and a check mark; tap another to pick it. A version that isn't made in
              the language you chose under <Strong>Language</Strong> is grayed out, and one made in only one language
              (like a Japanese alternate-art card) has that language in its corner and is only available once you
              choose it. Tapping a grayed one tells you why. Choose another language and the other versions show
              their pictures in that language.
            </Bullet>
            <Bullet><Strong>Language</Strong> (above the card): the languages that printing was made in. A language printed as its own version with its own number is in the list too: picking it switches to that version. <Strong>Phyrexian</Strong> isn't a real language, so it isn't in the list: Phyrexian cards (like Sheoldred, the Apocalypse #369 in Dominaria United) count as every language, and can be picked from the versions whatever language is chosen.</Bullet>
            <P>The picture changes to match what you pick, and that's the printing that gets added to your binder.</P>
            <P>
              Have the <Strong>foil</Strong> version? Tap the <Strong>Foil</Strong> button under the
              card before adding it to a binder or list. Each tap steps to the next finish that printing
              really comes in: <Strong>not foil</Strong> (the button is grayed out), <Strong>Foil</Strong> (the
              button turns rainbow) and <Strong>Etched</Strong> (the button turns silver; etched foil is a special
              silvery foil only some printings have), then back round. The button can't be pressed when
              the printing comes in only one finish. Foil and etched cards get a rainbow border (the Foil pill on the card screen is rainbow, Etched is silver) in your
              binders and lists, and a <Strong>*</Strong> (foil) or <Strong>**</Strong> (etched) after the number in
              the List view.
            </P>
          </>
        ),
      },
      {
        id: 'finder-prices',
        title: 'Prices',
        body: (
          <>
            <P>
              The <Strong>Prices</Strong> box, above <Strong>Notes and Rules</Strong>, has a tab for each of
              three stores: <Strong>TCGplayer</Strong> (Market, Mid and Low), <Strong>Card Kingdom</Strong>{' '}
              (Retail, what they sell it for, and Buy, what they pay you for it) and{' '}
              <Strong>Cardmarket</Strong> (Trend, Low and 30-day average, in euros). The store you chose under{' '}
              <Strong>Price store</Strong> in <HelpLink to="settings-prices">Settings</HelpLink> is the first tab
              and is open to start; tap another tab to see its prices. An orange dot marks the price you picked.
              The column matching the <Strong>Foil</Strong> button is highlighted (with Etched chosen it shows
              the etched prices). <Strong>Not buying</Strong> means Card Kingdom isn't buying that card now.
            </P>
            <P>
              <Strong>See this card on</Strong> under the TCGplayer and Card Kingdom prices opens the card there.
              Cardmarket has no link, because its website blocks many visitors. In a wide window the card is on
              the left and the Set and Version pickers, prices and boxes are on the right; the card stays in
              place while you scroll the right side.
            </P>
            <P>
              The prices are brought up to date once a day, so check the store before buying.
            </P>
          </>
        ),
      },
      {
        id: 'finder-add',
        title: 'Adding to a binder, a list or a deck',
        body: (
          <>
            <P>The round <Strong>+</Strong> button beside the card adds it to a binder, a list or a deck:</P>
            <Bullet>
              <Strong>Came from a binder</Strong> (its red + or one of its cards)? The card goes straight into that binder.
              Nothing is replaced: if the binder has that printing already (same finish, language and condition), it gets one
              more copy, otherwise the card is added. To swap the printing of a card you have, use the pencil on its card
              screen, then <Strong>Version</Strong>.
            </Bullet>
            <Bullet><Strong>Came from a list (its Add card button)?</Strong> The card goes straight to that list: at the end if that printing isn't there yet, or as one more copy if it already is.</Bullet>
            <Bullet>
              <Strong>Came from a card in a deck</Strong> (you tapped the card in the deck, then its picture)? The
              <Strong> +</Strong> <Strong>changes that card</Strong> to the one you're looking at, so you can pick a
              different printing or finish. It keeps its place in the deck and its number of copies, and you're taken back
              to the deck.
            </Bullet>
            <Bullet>
              <Strong>Opened the finder on its own?</Strong> It first asks <Strong>Add to a binder, a list or a
              deck?</Strong> A short list drops down from the <Strong>+</Strong>: tap <Strong>Binder</Strong>, <Strong>List</Strong> or <Strong>Deck</Strong>, then pick which one:
              each shows its card count (a deck also shows its format). A card for a binder or a list is added to it (one that already
              has that printing gets one more copy of it); a deck first asks which part it goes on (the main deck, the sideboard if its format has
              one, or the maybe board), then puts it at the end (and if the card is banned in the format, the deck already has
              as many copies as its format allows, or the main deck would get too big, a window asks first, with <Strong>Add anyway</Strong>; the maybe board never asks).
              <Strong> New binder</Strong>, <Strong>New list</Strong> or <Strong>New deck</Strong> at
              the bottom makes a new one with the card in it (a new deck asks for its name and format).
            </Bullet>
            <P>Afterwards you're taken to the binder, the list or the deck.</P>
            <P>
              The <Strong>+</Strong> button only shows when you're signed in or using the app
              locally. When you came from a binder, a list or a deck, the <Strong>back arrow</Strong> at the top
              left<OnComputer> (or the <Key>B</Key> key on a computer)</OnComputer> takes you back to it. When you're not
              signed in, <Strong>Home</Strong> (the house at the bottom) goes back to the welcome
              screen, where you can sign in.
            </P>
          </>
        ),
      },
      {
        id: 'finder-share',
        title: 'Sharing one card as a link (from the Card Finder)',
        body: (
          <P>
            The <Strong>share button</Strong> (three joined dots) beside the card makes a link to
            this exact printing and language (and foil, if Foil is on). Where the device or browser has a
            share menu (phones, and some computer browsers) it opens that menu; otherwise the link is copied, ready to paste. Opening the link shows
            the same card.
          </P>
        ),
      },
      {
        id: 'finder-rules',
        title: 'Rules and legality',
        body: (
          <>
            <Bullet>
              <Strong>Rules text</Strong> (a small box under the card's name on a wide window, just above the prices on a phone): what the
              card does, in Scryfall's wording (the English rules text, with the mana and tap symbols drawn as pictures
              and no flavor text; a two-sided card shows each side under its name; handy when the printing showing is
              in another language).
            </Bullet>
            <Bullet><Strong>Notes and Rules</Strong> (under the prices): official rulings about how the card works.</Bullet>
            <Bullet>
              The round <Strong>Scryfall</Strong> button, beside <Strong>Flip card</Strong> and <Strong>Foil</Strong> under the card,
              opens this card's page on Scryfall in your browser.
            </Bullet>
            <Bullet>
              <Strong>Format Legality</Strong>: whether the card is allowed in each way of playing
              (Standard, Modern, Commander and more). To show only the formats you play, turn the
              others off in <Strong>Settings → Search → Format legality display</Strong> (the
              gear at the bottom; see <HelpLink to="settings-formats">Format legality display</HelpLink>).
            </Bullet>
          </>
        ),
      },
      {
        id: 'finder-keyboard',
        title: 'Using the keyboard (computers)',
        computerOnly: true,
        body: (
          <>
            <P>
              On a computer, the search box (<Key>Enter</Key> shows the pictures for what you typed), the Set list and the "Add to which
              binder?" menu work with the keyboard, <Key>Enter</Key> and <Key>Escape</Key>.
              There are also shortcut keys that work anywhere on the screen, except while you're
              typing in a box:
            </P>
            <Bullet><Key>/</Key>: jump to the search box, ready to type a new name.</Bullet>
            <Bullet><Key>Escape</Key> (in the search box): leave it, so the shortcut keys work.</Bullet>
            <Bullet><Key>[</Key> / <Key>]</Key>: previous / next version in this set.</Bullet>
            {/* The curly brackets are written as text in quotes, because in
                this kind of file a bare { starts a piece of code */}
            <Bullet><Key>{'{'}</Key> / <Key>{'}'}</Key> (Shift + [ / ]): previous / next set.</Bullet>
            <Bullet><Key>F</Key>: flip a two-sided card.</Bullet>
            <Bullet>
              <Key>A</Key>: the same as the <Strong>+</Strong> button (when signed in or using the app locally). It asks whether to add the card
              to a <Strong>Binder</Strong>, a <Strong>List</Strong> or a <Strong>Deck</Strong>; if you came from a binder, a list or a deck, it
              goes straight to that one (from a list it adds the card, from a deck it changes the deck's card to this one).
            </Bullet>
            <Bullet><Key>S</Key>: share a link to this card.</Bullet>
            <Bullet><Key>B</Key>: back to the binder, list or deck you came from.</Bullet>
            <Bullet><Key>?</Key>: show a list of these keys.</Bullet>
            <P>
              On a computer, the line under the search box reminds you: "<Key>/</Key> search
              · <Key>?</Key> shortcuts". Click it to see the list.
            </P>
          </>
        ),
      },
    ],
  },

  /* ===================== CHAT ASSISTANTS ===================== */
  {
    id: 'chat',
    title: 'Chat Assistants',
    lead: (
      <>
        A chat assistant like Claude can look things up in your collection and answer
        questions about it. It can only read, unless you switch on Deck editing: then it
        can also change the decks you choose.
      </>
    ),
    sections: [
      {
        id: 'chat-connect',
        title: 'Connect Claude',
        body: (
          <>
            <P>
              You need a WUBRG'r account and a Claude account (Free, Pro, Max, Team or
              Enterprise; Free allows one custom connector). Do these steps on a computer.
            </P>
            <Step n={1}>In WUBRG'r open <Strong>Settings</Strong>, find <Strong>Chat Assistants</Strong> and tap <Strong>Copy</Strong>.</Step>
            <Step n={2}>In Claude on the web go to claude.ai/customize/connectors.</Step>
            <Step n={3}>Press <Strong>Add</Strong>, then <Strong>Add custom connector</Strong>.</Step>
            <Step n={4}>Paste the address, name it WUBRG'r, press <Strong>Continue</Strong>, keep the settings marked Detected, then press <Strong>Add</Strong>.</Step>
            <Step n={5}>Press <Strong>Connect</Strong>. WUBRG'r opens: log in if asked, then press <Strong>Allow</Strong>.</Step>
            <Step n={6}>In a chat press the <Strong>+</Strong> button, choose <Strong>Connectors</Strong> and switch WUBRG'r on.</Step>
            <P>
              On a Team or Enterprise plan an owner adds the connector first; you then press Connect.
              These button names are Claude's and may change.
            </P>
          </>
        ),
      },
      {
        id: 'chat-ask',
        title: 'What you can ask',
        body: (
          <>
            <P>Just ask in your own words. Some ideas:</P>
            <Bullet>Your cards: "Do I own any red goblins?" or "Which of my decks run Sol Ring?"</Bullet>
            <Bullet>What it's worth: "What are my binders worth, and what are the 3 priciest cards?"</Bullet>
            <Bullet>Your decks: "List my decks", "Show me Krenko Goblins", "What bracket is it, and why?" or "Does it have any two-card combos?"</Bullet>
            <Bullet>What to buy: "What cards do I not own in this deck?" gives the list with prices and a total, counting your binders (or only the binders you name).</Bullet>
            <Bullet>Changing a deck, once you have switched that on: "Swap Shock for something I own", "Make Muxus the commander" or "Build me a goblin deck under $100".</Bullet>
            <Bullet>Another store: "What would this deck cost at Card Kingdom?", "Compare the missing cards at TCGplayer and Cardmarket" or "What would Card Kingdom pay for my binder?"</Bullet>
            <P>
              Worth counts your binders unless you ask for decks or lists, at the price store you
              chose in Settings unless you name another one (asking doesn't change your setting; Cardmarket prices are in
              euros). Worth gives the total and the priciest cards (up to 10); it can't look up the price of one
              card you name, so a card outside that list isn't priced there. A deck's cards can be shown with their
              prices, though: "Show me Krenko Goblins with prices". Prices are updated once a day. Combos come from Commander Spellbook
              (commanderspellbook.com), also updated once a day. The bracket check doesn't look for
              extra-turn plans. A card search shows at most 50 different cards, so ask a narrower question if you need to see more.
            </P>
          </>
        ),
      },
      {
        id: 'chat-privacy',
        title: "What it can and can't see",
        body: (
          <>
            <P><Strong>It can see</Strong> your binders, lists and decks (card names, sets, counts and foils), prices at your price choice, and your decks' brackets and combos.</P>
            <P><Strong>It can't</Strong> delete anything, change your binders or lists, see what you paid for a card, your notes or your pictures, or see your password or anyone else's cards.</P>
            <P><Strong>Only if you switch it on</Strong> can it change a deck: see <HelpLink to="chat-edit">Let it change a deck</HelpLink>. Until then it can't add or change anything at all.</P>
            <P>
              What the chat asks for is sent to the company that runs the chat (for Claude,
              Anthropic). Nothing is sent until you press Allow.
            </P>
          </>
        ),
      },
      {
        id: 'chat-edit',
        title: 'Let it change a deck',
        body: (
          <>
            <P>
              A chat assistant can only look, until you switch editing on. There are two switches, and
              both must be on:
            </P>
            <Step n={1}>In <Strong>Settings</Strong>, <Strong>Chat Assistants</Strong>, switch on <Strong>Deck editing</Strong>. An app that is already connected doesn't need to connect again.</Step>
            <Step n={2}>Switch on each deck it may change: in the list under that switch, or in the deck itself with the chat button (two speech bubbles), <Strong>Let chat assistants change this deck</Strong>.</Step>
            <P>
              <Strong>It can change</Strong> that deck's cards, commander and bracket. <Strong>It can't</Strong> delete
              or rename the deck, and a card it takes out is not thrown away: it moves to the deck's maybe board.
              On the Decks page, a deck it may change says <Strong>Chat can edit</Strong>. Switch either switch
              off and it stops at once. Only you can flip them, in WUBRG'r: a chat assistant can't.
            </P>
            <P>
              <Strong>New decks.</Strong> With <Strong>Let it make new decks</Strong> on, it can make a deck for you.
              You pick the name in the chat; after that the name can only be changed in WUBRG'r. A deck made in chat
              starts switched on.
            </P>
            <P>
              <Strong>Real, legal cards only.</Strong> It can only add cards that were printed on paper (never ones
              that exist only online) and are legal in the deck's format, so banned cards are refused. It picks a paper
              printing with a price. In Commander-style decks a card must fit your commander's colors and you get one copy of
              each card (four in other formats; basic lands are free of this). It tells you how many cards the deck still
              needs, and points out cards already in it that break a rule. If a card has no price at the one you asked for, TCGplayer's Market, Mid or Low
              price (or another paper printing) stands in, and the answer says so.
            </P>
            <P>
              <Strong>Rules for chat.</Strong> In the deck's chat window you can limit which cards it may add:
              <Strong> Any card</Strong> (the start, so it can suggest cards to buy), <Strong>Cards I own</Strong>, or
              only the <Strong>Binders</Strong> you tick. A card outside the rule is refused. You can also set
              a <Strong>Budget</Strong>: that one is a guide, so it is told when the deck goes over and tells you, but the
              change still goes through. Or just say it in the chat ("only use my Trade binder, and keep it under $100")
              and it saves the rules on the deck.
              Ask it to change them any time ("use my Trade binder too", "make the budget $150"). <Strong>Basic lands don't
              count</Strong> against the card rule unless you untick that box or tell it they should. When a new rule
              doesn't fit cards already in the deck, they stay, and it asks you what to do with them.
            </P>
            <P>
              <Strong>Undo.</Strong> The deck's chat window lists the last 10 changes made from chat, including changes to the
              rules. <Strong>Undo</Strong> puts back what that change touched, and every later change is undone with it. When
              cards are put back, anything you changed in the deck yourself since goes too.
            </P>
            <P>
              Keep the deck synced: a change made in chat arrives the next time the app syncs. If you change the same
              deck on a device before that, the device's copy wins.
            </P>
          </>
        ),
      },
      {
        id: 'chat-problems',
        title: 'Disconnect and fix problems',
        body: (
          <>
            <P>
              <Strong>Disconnect</Strong> in Settings, Chat Assistants: it stops working at once. Or in Claude, open your
              connectors, pick WUBRG'r, press the three dots, then Remove.
            </P>
            <Bullet>"Please connect your account": connect again. A connection not used for 30 days expires.</Bullet>
            <Bullet>"Deck editing is switched off" or "is look only": switch on Deck editing in Settings, Chat Assistants, and then that deck's own switch.</Bullet>
            <Bullet>A card is listed under "Not added": the answer gives the reason. If it says the card is not in your binders, the deck's rules for chat only allow cards you own or certain binders: change the rules in the deck's chat window. Other reasons are a banned or online-only card, a card outside the commander's colors, or too many copies.</Bullet>
            <Bullet>"No deck called...": ask it to list your decks and use the exact name.</Bullet>
            <Bullet>"The combo list hasn't loaded": wait a few minutes and ask again.</Bullet>
            <Bullet>A card has no color or type: open it in WUBRG'r once, which fills that in.</Bullet>
            <Bullet>A total differs a little from the app: cards with no price in today's files are left out, and the answer says how many.</Bullet>
          </>
        ),
      },
    ],
  },

  /* ===================== SETTINGS ===================== */
  {
    id: 'settings',
    title: 'Settings',
    lead: (
      <>
        Settings is where you choose how the app looks and works for you. Your choices are
        saved, so they're the same every time you come back.
      </>
    ),
    sections: [
      {
        id: 'settings-open',
        title: 'Opening Settings',
        body: (
          <>
            <P>
              On a phone, tap the <Strong>Settings</Strong> gear at the top right of the Home screen. When the side menu is
              showing instead (a wide screen), Settings is in that menu.
            </P>
            <P>
              <Strong>Storage bar.</Strong> When you're logged in, the very top of Settings shows how much of your account's room your cards use: a bar with "3.2 MB of 25 MB used" and how many cards you have. It turns red when the account is nearly full (90% or more). The room is 25 MB for all your binders, lists and decks together.
            </P>
            <P>
              Settings are in groups: <Strong>Appearance</Strong>, <Strong>Admin</Strong> (only for Admins), <Strong>Accessibility</Strong> (website only: <Strong>Allow pinch to zoom</Strong>; the website normally doesn't let the browser zoom the page when you pinch, like an app, so turn this on if you need to enlarge it; the Grid view of a binder still zooms its cards when you pinch it), <Strong>Collection</Strong>, <Strong>Search</Strong>, <Strong>Account</Strong>, <HelpLink to="chat">Chat Assistants</HelpLink> (when you're logged in), <Strong>Card pictures</Strong> (phone app only), <Strong>Device memory</Strong>, <Strong>Card catalogue</Strong> and <Strong>About</Strong>, in that order.
              Each change saves as soon as you make it: there's no Save button. The line at the
              top of the screen says where it was saved.
            </P>
            <P>
              Before you sign in or choose <Strong>Skip login, local use only</Strong> on Home,
              Settings only shows <Strong>Appearance</Strong> (the Theme, and on the website Full screen), <Strong>Accessibility</Strong> (website only),
              <Strong> Account</Strong>, <Strong>Card catalogue</Strong> and <Strong>About</Strong>: the other groups (Collection, Search, Card pictures and
              Device memory) need somewhere to keep your binders, so they appear as soon as you do either one.
            </P>
          </>
        ),
      },
      {
        id: 'settings-theme',
        title: 'Theme (light and dark)',
        body: (
          <>
            <P>Under <Strong>Appearance</Strong>, <Strong>Theme</Strong> has three choices:</P>
            <Bullet><Strong>Dark</Strong>: light text on a dark background, easier on the eyes at night.</Bullet>
            <Bullet>
              <Strong>System</Strong>: match your phone's or computer's own light/dark setting. If
              your device switches by itself (some turn dark in the evening), the app switches
              with it.
            </Bullet>
            <Bullet><Strong>Light</Strong>: dark text on a light background.</Bullet>
            <P>
              <Strong>Full screen</Strong> (website only) hides the browser's
              address bar for more room. Press <Key>Esc</Key> or swipe down from the top to leave it. For
              the address bar to stay hidden every time, install the site as an app: in Chrome or Edge
              choose <Strong>Install app</Strong> (or <Strong>Add to Home screen</Strong>) from the browser's menu; on an
              iPhone or iPad, tap <Strong>Share</Strong>, then <Strong>Add to Home Screen</Strong>. It then opens like
              any other app, with no address bar.
            </P>
            <P>
              Tap (or click) a choice.<OnComputer> On a computer, you can also press <Key>Tab</Key> to reach
              them and <Key>Enter</Key> to pick one.</OnComputer>
            </P>
          </>
        ),
      },
      {
        id: 'settings-prices',
        title: 'Price store',
        body: (
          <>
            <P>
              Under <Strong>Collection</Strong>, <Strong>Price store</Strong> picks whose prices the app
              shows for your cards: <Strong>TCGplayer</Strong> or <Strong>Card Kingdom</Strong> (US
              dollars) or <Strong>Cardmarket</Strong> (euros). Under it,{' '}
              <Strong>Price to show under cards</Strong> picks which of that store's prices: Market, Mid or Low
              for TCGplayer; Retail or Buy for Card Kingdom; Trend, Low or 30-day average for Cardmarket. Each
              store remembers its own pick.
            </P>
            <P>
              That price is shown under your cards, added up in totals (the price of one copy times how many
              copies you have), used for sorting by price and for how much a card has changed. A foil copy uses
              the foil price; a dash means there is none. The choice is saved with your other settings. Prices
              are brought up to date once a day, so check the store before buying.
            </P>
            <P>
              The app remembers the prices on your device, so your binders open already priced and in order, even
              with no signal. It still checks for new ones as before: those are saved quietly and show the next time
              you open the screen, so nothing moves while you are looking at it.
            </P>
          </>
        ),
      },
      {
        id: 'settings-layout',
        title: 'Cards across',
        body: (
          <>
            <P>
              Under <Strong>Collection</Strong> there are two settings for the Grid view of your binders,
              lists and decks: <Strong>Cards across on a phone</Strong> and <Strong>Cards across on a wide
              screen</Strong>. Each says how many cards sit side by side: tap <Strong>−</Strong> and <Strong>+</Strong> (1
              to 6 across on a phone, 2 to 12 on a wide screen). They start at 3 and 6. The cards stretch
              or shrink to fit, so more across means smaller cards.
            </P>
            <P>
              Which one shows depends on the window's width, not on the kind of device: a window
              narrower than 600 wide (a phone held upright, or the website in a narrow window)
              uses the phone number; anything wider (a computer, a tablet, a phone held
              sideways) uses the wide-screen number. It switches by itself if you resize the
              window or turn the phone.
            </P>
            <P>
              <Strong>Pinching a grid</Strong> (or the − and + buttons on the website) changes the very same number, so
              Settings is just another place to set it. Both numbers are saved with your account and follow you to your other devices.
            </P>
            <P>
              Also under <Strong>Collection</Strong>: <Strong>Group headers</Strong> turns the header bars between groups (in a sorted binder, list or deck) on or off, and
              <Strong> Check decks for combos</Strong> turns on the two-card combo check for Commander decks. The combo check needs a WUBRG'r account, sends only the card names of the deck to
              Commander Spellbook (through the WUBRG'r server) and, if it finds a combo, makes the deck at least Bracket 4 (see <HelpLink to="decks-brackets">Power brackets</HelpLink>). Like the other Collection settings, both switches are saved with your account.
            </P>
          </>
        ),
      },
      {
        id: 'settings-formats',
        title: 'Format legality display',
        body: (
          <>
            <P>
              Under <Strong>Search</Strong>, <Strong>Format legality display</Strong> has an on/off
              switch for every format (Standard, Modern, Commander and more). Turn off the ones you
              don't play, and they're left out of a card's <Strong>Format Legality</Strong> box in
              the MTG Card Finder (see <HelpLink to="finder-rules">Rules and legality</HelpLink>).
              They're also left out of the list of formats when you make a new deck (decks you
              already have keep their format). If every format is turned off, New deck shows them
              all again so you can still make a deck.
            </P>
            <Bullet><Strong>Show all</Strong> turns every format on again.</Bullet>
            <Bullet>
              <Strong>Hide all</Strong> turns them all off (the Format Legality box then doesn't
              show at all).
            </Bullet>
            <P>
              Only paper formats are listed. Brawl (all kinds), Alchemy, Historic, Timeless and
              Gladiator are Arena-only, so they never show anywhere in the app. A new paper format
              added to Magic later shows up turned on, so you won't miss it.
            </P>
          </>
        ),
      },
      {
        id: 'settings-catalogue',
        title: 'Card catalogue',
        body: (
          <>
            <P>
              The <Strong>Card catalogue</Strong> section is for the card scanner. The scanner works out which card (and which
              printing) you're holding from a catalogue of every printing, taken from Scryfall and kept on this device, so
              scanning works with no internet. The section says what's on the device (how many printings, sets and art
              fingerprints, and when it was built) and has <Strong>Check for a newer one</Strong>, <Strong>Download</Strong> (or{' '}
              <Strong>Update</Strong>, with its progress) and <Strong>Remove</Strong>. On the phone app, downloading asks first, since
              the file is large (Wi-Fi is wise). A catalogue a week or more old is marked as time to refresh.
            </P>
          </>
        ),
      },
      {
        id: 'settings-saving',
        title: 'Where settings are saved',
        body: (
          <>
            <Bullet>
              <Strong>Logged in to your WUBRG'r account</Strong>: with your account on the server. Log
              in on another phone or computer and your theme, price and format choices are
              there too. A change made with no internet is kept on this device and sent the next
              time the app syncs.
            </Bullet>
            <Bullet><Strong>Using the app locally</Strong>: on this device only.</Bullet>
          </>
        ),
      },
      {
        id: 'settings-account',
        title: 'Your account',
        body: (
          <>
            <P><Strong>Account</Strong> shows how you're using the app:</P>
            <Bullet>
              <Strong>Logged in</Strong>: your username, name and email, a <Strong>Log out</Strong> button
              and <Strong>Log out everywhere</Strong> (which also logs out your other phones and
              computers). When you log out you are asked whether to also clear the binders, lists and decks saved on this device; if you keep them, they stay here. Not logged in, there are{' '}
              <Strong>Log in</Strong> and <Strong>Create account</Strong> buttons. While you're logged
              in, changes are sent to your account within about 30 seconds, and changes from your other
              devices arrive every couple of minutes. This rests while the app is hidden, and on the website also
              after 5 minutes without a tap, click or key press; it catches up when you come back. If your account refuses a save (for example
              because it is full), a pop-up says so once each time you open the app, and the app keeps trying. With no internet, they wait and are sent later.
              If the same binder was changed on two devices, the device that syncs last keeps its version.
              If this device and your account each have a binder (or list) with the same name but
              different cards, the app asks which to keep, instead of making a "Name 2" copy:{' '}
              <Strong>Combine</Strong> (the cards from both, a card on both counts once; a card
              you moved to another binder may then be in both places), <Strong>Keep this
              device's</Strong>, <Strong>Keep the account's</Strong>, or <Strong>Decide later</Strong>
              {' '}(nothing changes, and it asks again the next time the app opens). A switch
              applies your answer to the other binders or lists with the same problem.
            </Bullet>
            <Bullet>
              <Strong>Delete account</Strong> (the red button, when logged in) removes your WUBRG'r account for good.
              A warning box asks first; if you continue, you type your password once more
              and tap <Strong>Delete my account forever</Strong>. Your account, with every binder, list and
              setting saved in it, is deleted from the server and can't be brought back. The binders and
              lists already on this device stay here, but they are no longer backed up or synced. Your <Strong>other devices</Strong> find out the next time they ask the account for anything: they show <Strong>This account was deleted</Strong> and clear the binders, lists and decks they hold. It needs an internet connection. Wrong passwords typed here count the same as on the login screen: five in a row start a 30-minute pause.
            </Bullet>
            <P>
              <Strong>Device memory</Strong>, a group of its own under Account, has <Strong>Reset device memory</Strong>:
              the only way to clear your collection from this device. It asks "Are you sure?",
              then removes every binder, list, deck and PRISM set from this device, and empties the scanner's waiting list. Your settings (theme,
              cards across) are kept. If you're logged in to your
              WUBRG'r account, your latest changes are sent to it first, and if they can't be sent
              (no internet) the reset <Strong>stops and removes nothing</Strong>. Its own copy is not touched and your collection comes straight
              back down to this device. <Strong>If you're not logged in, it can't be undone</Strong>, so
              download anything you want to keep first. It also clears the card information saved for
              offline use (it downloads again when needed).
            </P>
            <P>
              <Strong>Card pictures</Strong> (on the phone app only) shows how much space the
              saved card pictures take. Every picture is saved on the phone the first time you see
              it, so it opens instantly, uses no data and works with no internet. The limit is 3 GB;
              when it's full, the pictures you haven't looked at for the longest time are removed
              first. <Strong>Save all my binder pictures</Strong> downloads every picture in your
              binders and lists right now (use Wi-Fi), so everything works offline, and
              {' '}<Strong>Clear saved pictures</Strong> deletes them to free space.
            </P>
            <P>
              <Strong>About</Strong>, under it, shows the app's version and where its card
              information comes from, with links to the website, to Scryfall (the card information and pictures) and to Wizards of the Coast's Fan Content Policy. On the phone app, if the app ever closed unexpectedly, a <Strong>Last crash report</Strong> row shows with <Strong>Copy</Strong> (to send the details to the developer) and <Strong>Clear</Strong> buttons. On the website (not the phone app) it also has a
              {' '}<Strong>Download Android App from Google Drive</Strong> link under the website address, with the date of the latest Android build under it.
            </P>
            <P>
              <Strong>Server status</Strong> says whether the WUBRG'r server (the one that keeps
              your account's binders) is running. On the website a small live badge at the right
              end of the row shows it. In the phone app, tap the row to open the status page in
              your browser. If the badge says the server is down, your binders still work on
              this device and sync when it's back.
            </P>
          </>
        ),
      },
      // Its own heading, so "something is broken" finds it
      {
        id: 'settings-feedback',
        title: 'Sending feedback or reporting a problem',
        body: (
          <>
            <P>
              To report a problem or send an idea, tap <Strong>Send feedback</Strong>. It is in <Strong>Settings → About</Strong>, and at the bottom of every Help topic. It opens a small form with a <Strong>Username</Strong> box (filled in for you when you are logged in), an optional <Strong>Email</Strong> box (only so the developer can reply to you) and a <Strong>Your feedback</Strong> box (up to 2,000 characters). <Strong>Send</Strong> turns on once you have written something. The message goes to the developer by email; you do not need to be logged in, and you can send a few an hour. If it can't be sent, what you wrote stays in the window so you can try again.
            </P>
          </>
        ),
      },
      {
        id: 'settings-server',
        title: 'Server',
        body: (
          <>
            <P>
              Your account lives on the <Strong>WUBRG'r server</Strong>, a small program on the internet that
              keeps every account's binders, lists and settings in a database. The app and
              the website both talk to it, which is how your collection follows you from device to device.
            </P>
            <Bullet><Strong>Website</Strong>: {WEBSITE}</Bullet>
            <Bullet>
              <Strong>Server</Strong>: api.navypirate83.com (hosted on Render). Open{' '}
              <Strong>api.navypirate83.com/api/health</Strong> in a browser: it answers{' '}
              <Strong>{'{"ok":true}'}</Strong> when the server is running. After it has been idle, the first
              request can take a little while to wake it up.
            </Bullet>
            <Bullet>
              <Strong>Status page</Strong>: stats.uptimerobot.com/WQDbcwUml0 (also reached from{' '}
              <Strong>Server status</Strong> in Settings → About). If the server is down, your binders
              still work on this device and sync when it's back.
            </Bullet>
          </>
        ),
      },
    ],
  },

  /* ===================== PRISM (only for accounts with the PRISM right) ===================== */
  {
    id: 'prism',
    title: 'PRISM',
    lead: (
      <>
        PRISM lets <Strong>one physical card</Strong> serve several Commander decks. You paint a small mark on the card's
        inner sleeve for each deck that uses it: a <Strong>color</Strong> (which deck) at a <Strong>slot</Strong> (a place
        along the sleeve's edge, 1 to 48). This section only shows for accounts with the PRISM right.
        PRISM is someone else's idea (prismmtg.com); this section just helps you plan and keep track of it.
      </>
    ),
    sections: [
      {
        id: 'prism-sets',
        title: 'Sets of decks',
        body: (
          <>
            <P>
              A <Strong>PRISM set</Strong> is a group of Commander decks that share cards. On the PRISM page (the prism
              button beside Binders, Lists and Decks), tap the red <Strong>+</Strong>, name it, then open it. Hold a set for{' '}
              <Strong>Rename</Strong> and <Strong>Delete</Strong> (deleting a set never touches your decks). Your sets are
              saved on this device and in your WUBRG'r account (when you're logged in), so they show up on your other phones
              and computers too, with what you've painted and the cards you've pinned. If the same set is changed on two
              devices before they sync, the newer change is kept and the app tells you. Deleting a set deletes it everywhere.
            </P>
            <P>
              On a set's <Strong>Decks</Strong> tab, tick the decks that share cards (only Commander decks can be ticked; up
              to 48). Each gets the lowest free <Strong>slot</Strong> and that slot's color; tap its slot to move it to another. Only
              free slots can be picked (a slot another deck is in is greyed out). Slot 1 is always the top right corner of the
              sleeve, and the slots count from there. If the deck's marks are already painted, paint doesn't move, so every
              card painted for it goes to the <Strong>Changes</Strong> tab: scrape the old mark off, then paint the new one.{' '}
              <Strong>Forget what's painted</Strong> starts the marking over.
              The box above the decks searches <Strong>deck names</Strong> only; press Return to clear it, scroll to the
              best match and make it pulse (it isn't ticked until you tap it). The <Strong>Sort</Strong> button beside it
              orders the decks: <Strong>By slot</Strong> (where it starts), <Strong>Name</Strong>,{' '}
              <Strong>Same as Decks page</Strong> (the order you set there) or <Strong>Most cards in common</Strong> (cards a
              deck shares with the decks already ticked, each name once, not counting basic lands; each deck then shows its
              number). Decks in the set always come first, then your other Commander decks, then the rest. Your choice is
              saved with your account.
              A deck that is already in another Prism shows a pill under its name for each one ("In Prism: Name · side A, slot 3"),
              so you can see at a glance. Ticking it anyway asks first; you can always go ahead, and the window suggests a slot
              on the opposite side of the sleeve from its marks in the other Prism.
            </P>
          </>
        ),
      },
      {
        id: 'prism-cards',
        title: 'The cards',
        body: (
          <>
            <P>
              The <Strong>Cards</Strong> tab lists every card the decks use, once each (the sideboard doesn't count). You need
              as many physical copies as the deck that wants the most: Island ×12 in one deck and ×8 in another is 12
              copies, and 8 of them carry both decks' marks. A card used by two or more decks is <Strong>POOL</Strong>; a
              card used by one is <Strong>CORE</Strong>. Each card shows a colored square (with its slot number) for every
              deck that uses it, how many you own, and a red border when you own too few (solid: none; dashed: some).
              The line above says how many copies are needed, how many carry two or more marks, how many fewer you have to
              buy, and about what that's worth at your price store. The search box and the buttons <Strong>All</Strong>,{' '}
              <Strong>Pool</Strong>, <Strong>Core</Strong> and <Strong>To Buy</Strong> narrow the list (To Buy shows the cards
              you own too few of). The <Strong>Sort</Strong> button beside them orders the list: <Strong>Shared first</Strong> (the
              start: the shared cards, then A to Z), <Strong>Most shared, then by deck</Strong> (cards in the most decks first, counting
              down, then the cards only one deck uses, deck by deck in slot order, with a header bar for each group) or the usual sorts (name, newest added, color, set, type, rarity, mana
              value; there's no price, since a card has several printings). Tap the sort in use to reverse it, where that
              makes sense. The Cards tab remembers its own sort, separate from your binders, lists and decks. Tap a card
              to go and mark it.
            </P>
            <P>
              The <Strong>pin</Strong> button on a card keeps it in one deck only. A window lists the decks that use the card;
              tick a deck and it keeps its own copies, which no other deck shares (a deck's basic lands, say, or a printing you
              only want in that deck). For a ticked deck, choose <Strong>Any</Strong> (every printing of the card in that deck)
              or <Strong>Only the printing I pick</Strong>. A pinned card shows as its own highlighted row, marked CORE, with a
              filled pin and which deck it belongs to. The other decks still share the rest. If the sleeves are already
              painted, the window says how many will need touching, and the Changes tab lists them. Untick the deck to share
              the card again.
            </P>
          </>
        ),
      },
      {
        id: 'prism-mark',
        title: 'Marking the sleeves',
        body: (
          <>
            <P>
              The <Strong>Mark</Strong> tab goes through the copies still to paint, shared cards first. For each: a large picture
              of the card with the marks drawn along its edge, like the paint on the sleeve. Each slot is a thin line, and the
              slots to paint are filled in the deck's color with their number beside them. Side A (slots 1 to 24) is on one
              edge and Side B (25 to 48) on the opposite one, both showing at once. The <Strong>Marked ✓</Strong> button is right under the card. Below it are the list of
              marks and a flat drawing of the sleeve edge. Paint them on the <Strong>inner</Strong> sleeve (never the card), let the paint dry, then
              tap <Strong>Marked ✓</Strong>. <Strong>Skip</Strong> puts it at the back. If you opened the card from the Cards tab, Marked
              moves to that card's next copy that needs marking, and after its last copy it takes you straight back to the Cards tab,
              scrolled to where you were, with your search still there.
              A card with several copies, some marked and some not, says so (like <Strong>2 of 5 marked</Strong>) in the Cards list and on the Mark tab. <Strong>Copy the undone list</Strong> puts
              what's left on your clipboard as text, to take to the table. What you've marked is saved with the set: on this device, and in your account when you're logged in.
            </P>
          </>
        ),
      },
      {
        id: 'prism-changes',
        title: 'Changing a deck later',
        body: (
          <>
            <P>
              The app remembers what is painted on each copy. When you add a card to a deck or take one out, or take a deck
              out of the set, the <Strong>Changes</Strong> tab lists only the sleeves that need touching, one row for each card.
              The row shows a small picture of the card with its marks along the edges: marks that stay are dimmed, a mark to{' '}
              <Strong>scrape off</Strong> is a dashed outline with a − and a mark to <Strong>paint</Strong> is solid with a +.
              Tap a row to see the card larger. The buttons <Strong>All</Strong>, <Strong>Scrape off</Strong> and{' '}
              <Strong>Paint</Strong> narrow the list, and cards with something to scrape off come first. Tap{' '}
              <Strong>Done</Strong> on a row when its sleeve has the right marks. If a card leaving a deck has a sleeve with exactly the marks another card needs, it says so: move the
              card into that sleeve and nothing needs painting. Wet paint wipes off; dry paint means a fresh inner sleeve.
              Cards you've never marked are simply still on the Mark tab.
            </P>
          </>
        ),
      },
    ],
  },

  /* ===================== ADMIN (only for accounts with the Admin right) ===================== */
  {
    id: 'admin',
    title: 'Admin',
    lead: (
      <>
        The <Strong>Admin</Strong> page is where you give people rights and, if you have to, delete an account. It only
        shows for accounts with the Admin right: <Strong>Settings → Admin → Manage people</Strong> (then <Strong>Health</Strong>, for how the server is doing, and <Strong>Chat activity</Strong>, for what chat assistants did on your own decks, and <Strong>Gatekeeper</Strong>, beside Health in the bar at the top, for the photo checker). The tabs along the
        bottom (or the menu down the side on a wide screen) stay up on it, with Settings lit, so you can go anywhere else from it.
      </>
    ),
    sections: [
      {
        id: 'admin-people',
        title: 'People and their rights',
        body: (
          <>
            <P>
              The page lists everyone with an account, with a pill for each right they have. A person can have <Strong>several rights at once</Strong>. <Strong>No extra rights</Strong> is the
              normal app. <Strong>PRISM</Strong> also shows the PRISM section. <Strong>AIScan</Strong> also shows the scanner's
              AI art matching option, which downloads the AI files from the server. <Strong>Trainer</Strong> makes the website scanner send its unsure, corrected and "wrong" photos to the server automatically, to train the scanner with (see the Scanner topic). <Strong>Admin</Strong> is everything, PRISM,
              AIScan and Trainer included, and this page: an Admin has every right. Search by name or email, or use the buttons (All, Admin, PRISM, AIScan, Trainer, No extra rights, each with a
              count) to narrow the list. At the very top, the <Strong>People | Health</Strong> switch moves to the other Admin page (the database's size is shown on the Health page). Under each email, <Strong>Last used</Strong> says when the account was last signed in
              to or renewed its login (it updates about every 15 minutes while the app is open). Accounts that haven't been
              used since that began say "Not since tracking began".
            </P>
            <P>
              Tap a person to open their window. At the top is the same <Strong>Storage</Strong> box as at the top of Settings, for that person: a bar and, for example, <Strong>3.2 MB of 25 MB used · 1,240 cards</Strong>. It turns red from 90%, so you can see who is close to the 25 MB limit. You only see numbers, never their cards. Tick the rights the person should have (PRISM, AIScan, Trainer, Admin) and tap <Strong>Save</Strong>. Ticking Admin shows PRISM, AIScan and Trainer as on and locked, because an Admin has them already, and it shows a warning first,
              because an Admin can change everyone's rights. A right you take away stops working for that person straight away. What their app shows (a new PRISM section, say, or one that should disappear) catches up within about 15 minutes, or when
              they sign in again. <Strong>You can't change your own rights</Strong> (so you can't lock yourself out), and
              <Strong> the last Admin can't be taken down</Strong>.
            </P>
          </>
        ),
      },
      {
        id: 'admin-delete',
        title: 'Deleting a person',
        body: (
          <>
            <P>
              The red <Strong>Delete this person and all their data…</Strong> button at the bottom of a person's window deletes
              their account, every sign-in, all their binders, lists and decks (and the cards in them), their PRISM sets and
              their settings. It can't be undone. It asks twice: a window lists what goes, and the red
              <Strong> Yes, delete everything</Strong> button stays off until you have typed the person's name. You can't delete your own account here, or the last Admin.
            </P>
          </>
        ),
      },
      {
        id: 'admin-health',
        title: 'Health: how the server is doing',
        body: (
          <>
            <P>
              <Strong>Settings → Admin → Health</Strong> shows how the server has been doing. Below Services and Database storage (described further down), the <Strong>Range</Strong> box picks the range:
              <Strong> the last hour, 24 hours, 7 days or 30 days</Strong>. Three tiles show <Strong>requests per minute</Strong> (blue), <Strong>errors</Strong> with their share of all the traffic (coral) and <Strong>speed</Strong> (gold). An error is a request the server
              answered with a failure on its own side. Speed is read as <Strong>"under 200 ms"</Strong>: 95 out of every 100 requests were faster than that. It is an estimate, because the server counts requests in speed
              groups (25, 50, 100, 200, 400, 800 and 1600 milliseconds) and doesn't keep every time. <Strong>Over 1.6 s</Strong> means even the slowest group was beaten.
            </P>
            <P>
              Under the tiles, <Strong>Slowest routes</Strong> lists the routes that took longest (a route is a kind of request, like
              <Strong> POST /binders</Strong>, not one person's address; a route needs at least 3 requests to be listed), and <Strong>Recent errors</Strong> lists the latest failures with their time, route and message. Every counted error gets a line: a crash shows its message, and a failure the server sent on purpose (like "Scryfall could not be reached", a 502 or 503) shows just "Answered with status 502" and the route; the reason for those is on Render's Logs page. Nothing here says who asked for
              anything, and a message never holds an email or a value somebody typed. On a wide window the tiles sit in a row and the two lists sit side by side; on a phone they stack. The numbers are kept for
              30 days. The Back arrow returns you to Settings as you left it, and the range you picked is still picked when you come back to the page.
            </P>
            <P>
              At the very top, the <Strong>People | Health</Strong> switch moves between the two Admin pages (Back still returns you to Settings). Under it, <Strong>Services</Strong> says whether the things the app leans on are answering: <Strong>the database, Scryfall's search, Scryfall's card pictures, file storage, Commander Spellbook (the combo check) and the Daily combo list</Strong>. The <Strong>Daily combo list</Strong> row says how many two-card combos the server has loaded and the day the list was made; it shows Down when there is none or it is more than 3 days old, and never counts in the automatic check.
              Each row has a dot and a word: <Strong>OK</Strong> (green), <Strong>Slow</Strong> (gold: it answered, but slowly), <Strong>Busy</Strong> (gold: it answered but is refusing us for now, a 429 "too many requests"), <Strong>Down</Strong> (red: no answer) or <Strong>Off</Strong> (grey: not switched on on this server).
              The server asks each one a tiny question that only reads and never changes anything, and keeps the answer for a minute, so <Strong>Check again</Strong> won't ask again until that minute has passed.
              A copy of the same check also runs on its own every 6 hours; if something is down, GitHub emails the owner. Commander Spellbook is the one exception: it is shown here but never counted, because it is an outside service that is sometimes unavailable for hours, so it can't turn that automatic check red. It is asked only its front page, never a real combo search, and not at all while the combo check is paused after a 429; its row also says how the last real combo check went. (The phone app gets this box with its next build.)
            </P>
            <P>
              Next comes <Strong>Database storage</Strong>: a bar and a line such as <Strong>12 MB of 512 MB used (2%)</Strong>. Everybody's binders share that room, and the bar turns red at 80%.
            </P>
            <P>
              At the bottom, <Strong>Help search</Strong> (it has the same small-capitals title as the other boxes) shows how many chunks of the Help the search holds and when it was
              last checked. It checks by itself once a day at midnight UTC and updates only what changed;
              <Strong> Update search now</Strong> does the same straight away.
            </P>
          </>
        ),
      },
      {
        id: 'admin-gatekeeper',
        title: 'Gatekeeper: checking the scan photos',
        body: (
          <>
            <P>
              The <Strong>Gatekeeper</Strong> page shows what the photo checker on the owner&apos;s computer found. Open it from the <Strong>People | Health | Gatekeeper</Strong> bar at the top of those pages. The checker looks at each saved scan photo and says whether the card
              on record is <Strong>Right</Strong>, <Strong>Wrong</Strong> or <Strong>Unsure</Strong>, and for the last two tries to work out the real card.
            </P>
            <P>
              The top box shows the last run, when the computer was last heard from, the counts and how many photos wait for approval. If a run failed, a red box says why and the list shows the last good run. The chips (<Strong>To check, Wrong, Unsure, Right</Strong>)
              pick which photos show. The page only shows results: photos are approved on the computer. (The phone app gets this page with its next build.)
            </P>
          </>
        ),
      },
      {
        id: 'admin-activity',
        title: 'Chat activity: what chat assistants did on your decks',
        body: (
          <>
            <P>
              <Strong>Settings → Admin → Chat activity</Strong> lists what chat assistants did through the chat door on <Strong>your own</Strong> decks, newest first. Each line has a result word
              (<Strong>Looked</Strong>, <Strong>Changed</Strong>, <Strong>Refused</Strong> or <Strong>Undone</Strong>), a sentence saying what happened, the time, and underneath it the deck, the ability that was asked for and who asked
              ("Claude", "ChatGPT" or "you, in the app" for an Undo). Only your own account's lines show: an Admin can't read anyone else's.
            </P>
            <P>
              The <Strong>search box</Strong> finds a deck name, an ability or a word in the sentence, and the chips (<Strong>All, Looked, Changed, Refused, Undone</Strong>, each with its number) show one kind of line. A
              <Strong> Refused</Strong> line is a request that did nothing: editing was switched off, a card was banned or not in the deck's allowed binders, or the ability doesn't exist (the chat door has no way to delete a deck, so a
              request to delete one shows up here as refused). An <Strong>Undone</Strong> line is you pressing Undo on a deck's chat changes; it is added, and the earlier lines stay.
            </P>
            <P>
              The page shows the newest 100 lines, and <Strong>Show 100 more</Strong> loads the next older ones. <Strong>Copy these lines</Strong> copies exactly the lines now showing as plain text, one per row, oldest first, with the time in UTC, so a
              copied log reads the same wherever you paste it. The list is read only: nothing here can change or delete a line. A line is kept for a year and then goes by itself, and deleting a deck keeps its lines (the deck's name is saved in them). Deleting
              your account removes them. (The phone app gets this page with its next build.)
            </P>
          </>
        ),
      },
    ],
  },
];

// Find the topic an id belongs to: the topic itself, or the topic
// holding the section with that id. (undefined if it's neither.)
export function topicFor(id: string): HelpTopic | undefined {
  return helpTopics.find((t) => t.id === id || t.sections.some((s) => s.id === id));
}
