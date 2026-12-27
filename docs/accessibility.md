# Accessibility

What Bidean does to be usable with a keyboard, a screen reader or a magnified page, how that is
checked, and what is known not to work. Visitors read the short version at `/es/accesibilidad`
(`frontend/src/app/pages/accessibility`). That page only says what was seen to hold: a change that
makes a line of it untrue has to change the page too.

## The bar

WCAG 2.1 level AA, which EN 301 549 asks of public-sector websites in the European Union. Bidean is
under no such duty; it is the bar it takes. Nobody outside the project has audited it: what follows
is the project's own review.

## What is checked at each change

The end-to-end suite runs against the whole stack, in a desktop and a phone size:

- **axe-core** (`expectAccessible` in `e2e/tests/support.ts`): the rules tagged `wcag2a`, `wcag2aa`,
  `wcag21a` and `wcag21aa`, on every kind of page and in the three languages
  (`e2e/tests/pages.spec.ts`), and again with the map's legend open, the aerial view on, what a
  road's durations measure spelled out, an incident shown in place and the notifications' settings
  open over a road's page (`e2e/tests/follow.spec.ts`). A tool like this finds only part of the
  problems.
- **Narrow screens** (`pages.spec.ts`): no page scrolls sideways at 320, 360 or 390 px.
- **Rows that scroll sideways on a phone** (`e2e/tests/phone.spec.ts`): the home page's main roads
  are one row within a page as wide as the screen, and each road the keyboard goes to is brought
  wholly into it. A desktop window made as narrow keeps them wrapped.
- **The keyboard** (`e2e/tests/keyboard.spec.ts`): the skip link leads to the content of the page it
  is on; a page reached from another takes the focus to its heading, which has a ring around it only
  for those who get about with the Tab key, as has a dialog that opens; nothing the keyboard goes
  back to is left under the header or a road's strip.

GitHub runs the suite in Chromium at each change. On a Mac, `make e2e-safari` runs the same checks
in WebKit, the engine of Safari and of every browser on an iPhone, as a Mac and as an iPhone: by
hand, since it is on a Mac that Playwright's WebKit is closest to Safari, and not on GitHub's Linux.
Its keyboard is Safari's: Tab alone passes over links and buttons there until Safari's settings say
otherwise, and the tests press Option+Tab, which stops at each (`pressTab` in `support.ts`).

Unit tests hold the smaller promises: the names buttons are read out with, the focus kept on the
button that replaces the one pressed, the focus left alone while only a filter changes.

The notifications' settings are the browser's own dialog, as the cameras' viewer is: it keeps the
keyboard inside, closes at Escape and gives the focus back to what opened it. Opened from a floating
message, whose button has gone by the time they close, the focus goes to the notifications' button on
the page, or to the page's content. `follow.spec.ts` checks both, asking for the settings with the
keyboard: a click in Safari leaves the focus on no button, and there is then nothing to give it back
to. A dialog takes the focus itself as it opens, and like a page's heading it has a ring around it
only for those who get about with the Tab key.

The heading that takes the focus as a page is reached from another is nothing to press, and a ring
around it says otherwise to those who tap or click. The shell (`app.ts`) marks the page from a press
of the Tab key until the next finger or mouse, and only then is the ring drawn (`styles.scss`).
Left to the browser it was drawn by where the focus came from: after a road picked from the search
with the Enter of a phone's keyboard, and around the next page's heading too, in Safari's engine.

## The review of December 2026

Every kind of page was gone over in Chrome, driven by Playwright, in light and dark and in both
sizes:

- axe-core with the WCAG 2.0, 2.1 and 2.2 AA rules and its best practices: no violation. Where it
  could not tell the contrast (text over a camera's picture or over the map), it was worked out
  against the worst picture that could lie underneath: 7.8:1 at the lowest.
- Tab and Shift+Tab through every page: each stop has a name, shows that it has the focus, and is
  not covered by anything.
- The menus, the search, the camera viewer, the legend and the map, with the keyboard alone.
- Zoomed to 200 %, at 320 px wide, and with the text spacing of WCAG 1.4.12.
- With the system's forced colours, and with reduced motion.
- The accessibility tree of each page: its title, its headings, its named regions, what is
  announced by itself.

What it found, all fixed in the same change:

| Found | Fixed by |
|---|---|
| The skip link led to the home page from every other page: `href="#main"` is read against `<base href="/es/">` | The link carries the page's own address, and takes the focus to `<main>` without changing it |
| Going back with Shift+Tab, what took the focus scrolled under the sticky header, and on a road's page under its strip | `scroll-padding-top` on the page, and `--bd-scroll-clear` where more than the header stays on top |
| After a change of page within the app, the focus stayed on the link pressed, or fell to `<body>` if the link had gone | The focus goes to the new page's `<h1>`, as it comes if it waits for data |
| "Seguir" lost the focus when it became "Siguiendo" | The button that takes its place takes the focus |
| The map and its popup's close button were named in English ("Map", "Close popup") on every page | Named in the page's language through MapLibre's `locale` |
| With forced colours, the chosen chip and a pressed button looked like the others | The system's own colours for what is selected |
| With reduced motion, the live dot still pulsed, a notice still slid in and the page still glided to a card | All three stopped |
| On a phone, or zoomed to 400 %, a road's two ends were cut short in the lists ("Galdakao – M…") | The ends wrap, and the count of incidents goes under them |
| The links at the foot of the page and the charts' "show the data" were under 24 px tall on a touch screen | As tall as the other touch targets |

## Safari's engine, December 2026

Until 27 December 2026 the suite had only run in Chromium, and the one fault found by using the
site, a ring left around a page's heading on an iPhone, showed in Safari's engine alone. Run in
WebKit for the first time, as a Mac, four of its checks failed. Following them up found this:

| Found | Fixed by |
|---|---|
| A ring around the whole of the notifications' settings, and of the cameras' viewer, as they opened after a click or a tap: a dialog takes the focus itself, and Safari drew it as the keyboard's | A dialog has its ring only for those who get about with the Tab key, as a page's heading does (`styles.scss`); `keyboard.spec.ts` checks it |
| The settings opened from a floating message closed with the focus on nothing, with the keyboard too: the page looked where the focus was as the dialog said it had closed, and the dialog still held it | What was pressed to open the settings is noted as it is pressed (`AlertSettings`); if it has gone when they close, the focus goes to the notifications' button on the page |
| Escape did not close the list under "Siguiendo", nor the map's legend, after a click: Safari leaves the focus on no button that is clicked, and the key was listened for inside each one's own element | The key is listened for on the page, and the list gives the focus back to its button unless it has gone on to something else |
| The test stack offered HTTP/3 on a port it does not publish. Safari's engine sent a live stream's goodbye that way first, and it reached the server up to six seconds late | The test stack no longer offers HTTP/3 (`compose.e2e.yaml`). A server does, on a port it opens |

Two of the four failures were the tests' own as well, and the tests changed: they pressed Tab, which
in Safari passes over links and buttons, and they expected the focus on a button that had been
clicked. Both are how Safari is: its keyboard users press Option+Tab, or tick "Press Tab to
highlight each item on a webpage" in its settings, and for them the focus is kept as everywhere
else. Safari itself, tried by hand on a Mac, does as its engine did in the tests, and the visitors'
page tells its keyboard users so.

As an iPhone, WebKit has no notifications for a web that is not on the home screen and no full
screen for a part of a page, as Safari on one: the settings then say how to install Bidean
(`follow.spec.ts`), and the map is laid over the page (`pages.spec.ts`).

## Known limits

- **The map.** Its marks are drawn on a canvas: the keyboard does not reach them and a screen reader
  does not read them, and incidents are told from roadworks by colour alone (the legend says which is
  which, and each layer can be switched off). Everything it marks is in text on each road's page and
  on the mountain passes page.
- **Camera pictures** come from the traffic cameras and change every few minutes: they are named
  after their camera, with its kilometre and the picture's age, and not described.
- **Charts.** Each has a table of its figures under it; the two heatmaps (day by day, weekday by
  hour) only of their highest. The hexagon map of the data page has no equivalent in text.
- **Floating notices** leave by themselves after 20 seconds (6 to 9 for what the visitor has just
  done). What they announce stays on the road's page.
- **Rows that scroll sideways.** On a phone the home page's main roads and each of the data page's
  filters are one row that a finger scrolls (`SwipeRow`), so part of each is out of sight until it
  is moved. The row fades at whichever end has more, in the browsers that can tie that to how far
  it has scrolled; the keyboard and a screen reader reach every chip. Where a mouse is the pointer
  they wrap, at any width.
- **Not tried with a screen reader in daily hands.** The review read the accessibility tree; nobody
  who uses VoiceOver, NVDA or JAWS every day has tried the site, and no person with a disability
  has been asked to.
