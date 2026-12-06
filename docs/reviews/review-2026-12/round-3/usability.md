# Usability review, round 3 (final)

Date: 2026-12-06. Reviewer: usability. Review only: nothing in the repository was changed. HEAD `fe53128`.

## How it was checked

- Prebuilt copy `.rb-usab`, `NODE_ENV=test`, port 4710 with database `usab3_rev`. Port 4711 was used three ways in
  turn: with an unreachable database (`localhost:1`); with the Alpha Vantage provider reading a scratch copy of the
  fixture cache, plus made-up entries for NEE, BEP, RWE, Adani Green and Three Gorges so their basis tags show; and
  with `NODE_ENV=production` plus a local SMTP sink, to test the `__Host-` cookie names in a real browser.
- Playwright Chromium at 1360x900 (keyboard only where the task allows) and Pixel 7 (touch, reduced motion).
  `document.activeElement` was checked after every control, and the text of every `role=status` region was read.
- Walked: sign-in (same browser, other browser, a new link asked for in the other browser within the minute, a used
  link, signed in on /auth/request), the email text, the browser-copy offer on /portfolio and /account (Use, Cancel,
  Replace, Keep, Save, then remove and save again), /account controls, add / cap / remove / Undo, import Replace /
  Add / Cancel / Undo, a file waiting for a choice during a currency switch, the empty portfolio and demo on a phone,
  globe captions for small countries, the companies filter, the database-down pages, basis tags on holding lines and
  company pages (desktop and phone), and the production cookie names, including the move of a legacy session cookie.

Screenshots in [usability/](usability/) (JPEG q70).

## Verdict

**Clean: no high or medium findings.** Both round-2 medium findings are fixed. The sign-in pages and the email now
say that a link works only in the browser that asked for it. Focus now moves to what replaces the control after
every new control in the portfolio, the browser-copy offer and /account. Of the six low findings, five are fixed and
one is partly fixed (/companies "Show all"). Nothing regressed in sign-in (the cookie names changed), the shared
offer, import and Undo, or the basis tags. This round found two new low findings.

## Round-2 findings

| ID | Status | Evidence |
| --- | --- | --- |
| U2-1 link only works in the asking browser | Fixed | Check-inbox: "Open the link in this browser, on this device: it does not work anywhere else." Email: "…and only in the browser where you asked for it" plus "If your mail app opens links in its own window, use "Open in browser" or copy the link into that browser." Refusal: calm heading "Open this link in the browser you asked from", normal-weight text, security sentence in `.meta` ([phone-verify-other-browser](usability/phone-verify-other-browser.jpg)). A new link asked for within the minute: "…It works only in the browser you asked from. For a link that works in this browser, ask again in a minute." |
| U2-2 focus drops to the top | Fixed, except /companies | Import file waiting for a choice: focus goes to the question (so Enter replaces nothing), then Tab to Replace / Add to them / Cancel. After each choice, focus goes to the import status. Undo: focus goes to "Undone: your list is back as it was." Offer: Use → question, Cancel → "Use this browser's portfolio", Replace / Keep / Save → result line. /account: Private, Public and "Show my mix" keep focus, "Change name" keeps focus, "Remove saved portfolio" → "Saved portfolio removed…". Still open: /companies "Show all" (focus on `BODY` after it), see U3-3 |
| U2-3 live regions inserted with their text | Fixed | Undo region, offer result, add-done, import status, /account "Name changed" and "forgotten" are always in the page and only their text changes |
| U2-4 stale messages | Fixed | Cap add: "Added to the holding you already had, which is now capped at €1,000,000,000." with "Added €1,000,000,000 to Vestas (now €1,000,000,000)" (existing-holding wording). Add line cleared by a removal. "Saved portfolio removed" goes once a portfolio is saved again. A similar stale line remains in the offer: U3-1 |
| U2-5 pending import and currency switch | Fixed | Switching to USD while a file waits: the choice closes, "Currency changed, so the file was not imported. Choose it again to read it in the new currency."; list converted (2500 → 2706.75), nothing added |
| U2-6 empty portfolio on phone | Fixed | Pixel 7 (839 px): Holdings at y=539, "Load demo portfolio" (in the holdings column) at y=700, stock select at y=798 ([phone-portfolio-empty](usability/phone-portfolio-empty.jpg)). After the demo, the summary line leads the list at y=629 |
| U2-7 "0.099 GW" | Fixed | Captions: "Liberia · Built: 99 MW", "Cabo Verde · Built: 73 MW", "Liberia · Added: 2 MW" |
| U2-8 rate limit per address | Owner's call, wording done | Rate limit stays per address (owner decision); the wording in U2-1 covers it |

## Regressions checked

- **Sign-in with the new cookie names.** In test mode the names are `leyden_signin` (path `/`, 15 min) and
  `leyden_session`. With `NODE_ENV=production` on `http://localhost` Chromium stores `__Host-leyden_signin`, then
  `__Host-leyden_session` (Secure, HttpOnly, Lax), and the full request → email → confirm → /portfolio → /account →
  sign-out flow works. An old `leyden_session` cookie whose session row has `legacy_cookie = true` is moved to
  `__Host-leyden_session` and the user stays signed in. A session row without the flag is refused and both cookies
  are cleared. The return to the page you started from still works.
- **Shared browser-copy offer.** The wording is the same on /portfolio and /account. On /account the copy is offered
  again even after it was declined on /portfolio, which is by design. Replace updates the shown list, and a second
  browser sees the new account portfolio on reload.
- **Import and Undo.** Each choice gives its Undo line. Cancel keeps the earlier Undo line, which is still correct
  because the list is unchanged.
- **Basis tags.** Holding lines: "8.84 kW owned (pro rata) · 6.50 kW pipeline", "6.66 kW owned (consolidated,
  includes partners' shares)", "4.03 kW owned (pro rata) · 1.48 kW pipeline (pro rata)". Company pages: "10.8 GW
  (consolidated, includes partners' shares)", "60.0 GWh (lower bound)". They wrap cleanly at 412 px
  ([phone-holdings-basis](usability/phone-holdings-basis.jpg)), and the methods section explains the three bases.
  They are hidden with mock capacity, as intended.
- **Database down.** Header says "Account", /portfolio and /account notices, /ranking 503 "Ranking unavailable",
  sign-in "Sign-in is unavailable right now", sign-out still clears the cookie.
- No console warnings or errors on any page visited. No control under 44 px on the phone portfolio page.

## New findings

### U3-1 · Low · /account: "now saved in account …" stays after the saved portfolio is removed

Steps: on /account, press "Save this browser's portfolio to account …", then tick the box and press "Remove saved
portfolio".

What happens: the section reads "Nothing saved to your account yet…", the offer to save again, then "This
browser's portfolio is now saved in account member_6b12xf." and under it "Saved portfolio removed…". The two
lines contradict each other ([desktop-account-stale-done](usability/desktop-account-stale-done.jpg)).

Where: `src/lib/components/BrowserCopyOffer.svelte:22-27`. `result` is never cleared when the offer comes back.

Fix: clear the result when a new offer arrives: `backend.offers((c) => { if (c && !offer) result = ''; offer = c; … })`.

### U3-2 · Low · "Load demo portfolio" drops keyboard focus to the top of the page

Steps (keyboard, empty list): focus "Load demo portfolio" and press Enter.

What happens: the empty-state box, button included, is replaced by the list, and focus lands on `body`. The next Tab
goes to "Skip to content". Screen readers do hear "Demo portfolio loaded…" from the import status, but that line is
at the bottom of the column.

Where: `src/lib/components/portfolio/HoldingsEditor.svelte:131` (`onclick={edits.loadDemo}`).

Fix: as with Undo, `await tick()` after `loadDemo()` and focus the summary line or the list (`tabindex="-1"`), or the
first row's amount field.

### U3-3 · Low · /companies "Show all" still drops focus (rest of U2-2)

Steps (keyboard): /companies?country=056, focus "Show all", press Enter.

What happens: the list shows all 38, the status says "Showing all 38 companies and funds.", the link goes away and
focus is on `body`.

Where: `src/routes/companies/+page.svelte:68`.

Fix: add `data-sveltekit-keepfocus` and move focus to the select, or make it a button that calls the same `goto` as
the select and then focuses `#country`.

## Screenshots

| File | Shows |
| --- | --- |
| [phone-verify-other-browser](usability/phone-verify-other-browser.jpg) | Refused link on another device, calm wording (U2-1 fixed) |
| [phone-portfolio-empty](usability/phone-portfolio-empty.jpg) | Empty portfolio on Pixel 7, demo and add form in the first screen (U2-6 fixed) |
| [phone-portfolio-demo](usability/phone-portfolio-demo.jpg) | After the demo: the summary leads the list |
| [phone-globe-liberia](usability/phone-globe-liberia.jpg) | "Liberia · Built: 99 MW" (U2-7 fixed) |
| [desktop-import-choice](usability/desktop-import-choice.jpg) | A file waiting for a choice, focus on the question |
| [desktop-offer](usability/desktop-offer.jpg) | Browser-copy offer on /portfolio |
| [desktop-account-offer](usability/desktop-account-offer.jpg) | The same offer on /account |
| [desktop-account-stale-done](usability/desktop-account-stale-done.jpg) | U3-1 |
| [desktop-holdings-basis](usability/desktop-holdings-basis.jpg), [phone-holdings-basis](usability/phone-holdings-basis.jpg) | Basis tags on holding lines (made-up market values) |
| [phone-company-basis](usability/phone-company-basis.jpg) | Basis tag on a company page |
