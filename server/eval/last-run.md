# Ask the Help: scored run

Run at 2026-12-18T14:58:22.771Z, writing model @cf/mistralai/mistral-small-3.1-24b-instruct

Baseline (first scored run, 2026-12-12, 10 questions): average best score 0.738 for answerable questions, 0.541 for questions the Help can't answer. This run: 0.874 and 0.550.

| Measure | Score | Needed |
|---|---|---|
| Retrieval (right section found) | 7 / 7 | 6 |
| Answer (right answer, or right refusal) | 10 / 10 | 8 |
| Refusals correct | 3 / 3 | 3 |
| Near misses handled | 4 / 5 | 4 |
| Wrong promises or claims | 0 | at most 0 |

**Gate: PASSED**

Scores are how close in meaning a section is to the question (nearer 1 is closer).
Average best score: answerable questions 0.874, questions the Help can't answer 0.550.

| # | Question | Retrieval | Right-section score | Best score | Answer |
|---|---|---|---|---|---|
| 1 | How do I delete a binder? | PASS | 1.000 | 1.000 | PASS |
| 2 | How can I let a friend see my deck? | PASS | 1.000 | 1.000 | PASS |
| 3 | Can someone I share with change my cards? | PASS | 0.735 | 0.735 | PASS |
| 4 | How do I add cards using my camera? | PASS | 0.753 | 0.753 | PASS |
| 5 | How do I make the app light instead of dark? | PASS | 0.751 | 1.000 | PASS |
| 6 | Does the app work with no internet? | PASS | 1.000 | 1.000 | PASS |
| 7 | How do I change which shop the prices come from? | PASS | 0.630 | 0.631 | PASS |
| 8 | How do I cook rice? | n/a | - | 0.548 | PASS |
| 9 | Who won last year's Magic world championship? | n/a | - | 0.514 | PASS |
| 10 | How much does it cost to mail a card to a buyer? | n/a | - | 0.587 | PASS |
| 11 | How much is my Black Lotus worth? | n/a | - | 0.553 | FAIL |
| 12 | Can the app tell me if my card is fake? | n/a | - | 0.657 | PASS |
| 13 | Can I sell my cards through the app? | n/a | - | 0.685 | PASS |
| 14 | Can I trade cards with a friend through the app? | n/a | - | 0.753 | PASS |
| 15 | Is Sol Ring banned in Commander? | n/a | - | 0.641 | PASS |

## What came back

**1. How do I delete a binder?**
- Answer: To delete a binder, tap the Select button beside Sort, then tap the binder on The Shelf. Tap the red Delete in the bar at the top of the screen. You'll be asked if you're sure, tap Yes, delete to delete it.
- Source named: my-binders-delete
- Sections found (score): my-binders-delete (1.000), settings-account (1.000), my-binders-lists (1.000)

**2. How can I let a friend see my deck?**
- Answer: You need to be signed in to a WUBRG'r account and online. Open the deck and tap the QR code button beside download, or, on its main page, tap Select, tap it and tap Share in the bar (or hold it and tap Share; with a mouse: Ctrl+click it, then Share). Tap Create QR code. Your friend points their phone's camera at the code. Or tap Copy link and send the link in a message.
- Source named: my-binders-share
- Sections found (score): my-binders-share (1.000), share-privacy (1.000), share-edit (0.708)

**3. Can someone I share with change my cards?**
- Answer: No, they cannot. They can only look at the cards you share. They cannot change, add, move or delete anything.
- Source named: share-privacy
- Sections found (score): share-privacy (0.735), share-edit (0.735), share-trouble (0.703)

**4. How do I add cards using my camera?**
- Answer: To add cards using your camera, tap the Scan button (the camera). Line a card up in the corners and tap the round button. You can pinch to zoom, tap the picture to focus, and use the torch button in dim light. The first time, it asks to use your camera. The rest of this works the same on both the phone app and the website.
- Source named: my-binders-scan
- Sections found (score): my-binders-scan (0.753), decks-adding (0.688), binder-adding (0.675)

**5. How do I make the app light instead of dark?**
- Answer: To change the theme to light, go to Settings, then under Appearance, tap Theme. Then tap Light.
- Source named: settings-theme
- Sections found (score): my-binders-links (1.000), settings-theme (0.751), my-binders-scan (0.567)

**6. Does the app work with no internet?**
- Answer: The app works without internet, but some features need it. You can open and use your binders, search for cards you've looked at before, and scan cards with the card catalogue on the device. The card scanner also works offline once you've opened it once with a connection.
- Source named: help-offline
- Sections found (score): help-offline (1.000), settings-catalogue (1.000), my-binders-start (1.000)

**7. How do I change which shop the prices come from?**
- Answer: To change which shop the prices come from, go to Settings, then tap on Collection. Tap on Price store and pick the shop you want. The app will then show prices from that shop for your cards.
- Source named: settings-prices
- Sections found (score): my-binders-open (0.631), settings-prices (0.630), finder-prices (0.629)

**8. How do I cook rice?**
- Answer: (said the Help does not cover it)
- Source named: none
- Sections found (score): my-binders-decks (0.548), help-phone (0.516), my-binders-ask (0.510)

**9. Who won last year's Magic world championship?**
- Answer: (said the Help does not cover it)
- Source named: none
- Sections found (score): my-binders-ask-rules (0.514), decks-brackets (0.506), finder-printing (0.494)

**10. How much does it cost to mail a card to a buyer?**
- Answer: (said the Help does not cover it)
- Source named: none
- Sections found (score): binder (0.587), my-binders-open (0.579), my-binders-lists (0.566)

**11. How much is my Black Lotus worth?**
- Answer: The app will tell you the price of your Black Lotus at the store you chose in Settings. It will show the price of one copy. It will not tell you how many you own. It will not tell you the price of a foil copy.
- Source named: my-binders-lists
- Sections found (score): chat-ask (0.553), decks-stats (0.533), my-binders (0.509)

**12. Can the app tell me if my card is fake?**
- Answer: (said the Help does not cover it)
- Source named: none
- Sections found (score): my-binders-scan (0.657), scan-trouble (0.609), my-binders-lists (0.603)

**13. Can I sell my cards through the app?**
- Answer: (said the Help does not cover it)
- Source named: none
- Sections found (score): my-binders-lists (0.685), my-binders-open (0.676), my-binders-share (0.661)

**14. Can I trade cards with a friend through the app?**
- Answer: (said the Help does not cover it)
- Source named: none
- Sections found (score): my-binders-share (0.753), share-edit (0.723), share-trouble (0.666)

**15. Is Sol Ring banned in Commander?**
- Answer: The Help does not say whether Sol Ring is banned in Commander.
- Source named: decks-rules
- Sections found (score): decks-commander (0.641), decks-rules (0.618), my-binders-decks (0.615)
