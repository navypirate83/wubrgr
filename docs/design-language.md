# WUBRG'r design rules

Rules every screen follows, old and new.

## Back returns to the screen you left

Back puts the screen back **exactly as it was left**: how far down it was
scrolled, the tab or binder page showing, search text, filters, sorting,
list or grid view, and sections that were open.

- This covers the header's back arrow, the browser's Back button, a phone's
  back swipe and Android's Back button.
- Only Back restores. Opening a page from the side menu or the tabs works
  the usual way.
- A card or pop-up that was open when you left is not reopened: you land on
  the list behind it.
- Reloading the website or closing the app starts fresh. Ticked selections
  are not restored.

### How it works

The app keeps earlier screens alive underneath the current one. Each visit
notes which screen showed it (`src/lib/screenSpot.ts`), and Back uncovers
that same screen again (`src/lib/navHistory.ts`).

### When adding a screen

- Go back with `goBackInApp()`, never by navigating to the earlier page's
  address (that opens a new, empty copy of it).
- Don't use `router.replace` to move between pages someone may come Back to:
  it throws the screen away.
- A screen shown again may be out of date: re-read saved data in
  `useFocusEffect`, and don't reset the scroll position there.
- Close a pop-up before it sends you to another page.
