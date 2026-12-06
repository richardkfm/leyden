# Usability review, round 2

Date: 2026-12-05. Reviewer: usability. Review only: nothing under `src/`, `data/`, `tests/`, scripts or config was
changed. HEAD `66aece1`.

## How it was checked

- Prebuilt copy `.rb-usab`, `NODE_ENV=test`, port 4710 with its own Postgres database; port 4711 with an unreachable
  database (`localhost:1`). Mock market provider.
- Playwright Chromium at 1360x900 (keyboard only where the task allows) and Pixel 7 (touch, reduced motion).
- Walked again: every round-1 task (globe, layers, country list, companies filter, company and fund pages, ranking,
  portfolio by hand and by CSV, sign-in, account settings, database down, sign-out). New flows: sign-in bound to the
  browser (same context, other context, used link, second browser on the same address within a minute), masked
  address, return to the page you started from, AccountNotice (save to empty account, use, keep, not now, replace,
  cancel), remove-saved confirmation, notices with the database down, import Replace / Add / Cancel and Undo, remove
  and Undo, add form, empty state, phone order, globe caption and live region, "All companies active in …" link,
  companies filter status, layer in the URL, error pages.
- Screen-reader lens: headings, labels, live regions, where focus goes after each action.

Screenshots in [usability/](usability/) (JPEG q70, CSS pixels).

## Verdict

Every round-1 finding is fixed or mostly fixed, and the new flows are clear in their wording. **Not clean yet: 2
medium findings.** U2-1: the email and the pages do not say that a sign-in link only works in the browser that asked
for it, so the usual path (ask on a laptop, open the mail on a phone) hits a dead end. U2-2: after many of the new
buttons, keyboard focus drops to the top of the page. Both are small fixes. The rest are 6 low findings.

## Round-1 findings

| ID | Status | Evidence |
| --- | --- | --- |
| U-1 second browser hides its portfolio | Fixed | B (1 holding) signs in to an account holding 2: "This browser has a different portfolio (1 holding) from the one saved in your account … (2 holdings). The account's is shown. [Use this browser's portfolio] [Keep the account's]"; Use asks "Replace the 2 holdings … with this browser's 1 holding?"; an empty account offers "Save this browser's portfolio to account …" / "Not now". /account offers the same. Sign-out lands on `/portfolio?signedout` and says what changed. Focus: see U2-2 |
| U-2 import replaces without asking | Fixed | Non-empty list: "Replace your 3 holdings with the 3 holdings in this file, or add them to your list? [Replace] [Add to them] [Cancel]", focus moves to Replace; status "Read 3 holdings from the file. Nothing changes until you choose."; each choice gives an Undo line; Undo restores the list. Edge case: U2-5 |
| U-3 remove saved in one click | Fixed | Required "Remove the copy saved in my account" box (native "Please check this box…" otherwise); afterwards "Saved portfolio removed. The copy in this browser, if any, is unchanged. You are no longer in the ranking…" |
| U-4 database down shows signed out | Fixed | Same cookie on 4711: header says "Account", /portfolio "Your account can't be reached right now, so this page works as if you were signed out…", /account "Leyden's database is not answering…" with "Sign out of this browser", /ranking 503 "Ranking unavailable", sign-in "unavailable right now" |
| U-5 account settings reload the page | Mostly fixed | `use:enhance` everywhere; scroll kept (250 → 250 on Pixel 7); a taken name keeps "usab_bob" in the field, focus moves to it, error visible at y=691. Focus after Private/Public/mix is lost: U2-2 |
| U-6 sign-in form thin and clears email | Fixed | Email kept after "Enter a valid email address." (focus on the field) and after the rate limit; "Check your inbox. If **x@example.org** can receive mail…", spam folder, "ask for another link after a minute"; the two limits have their own messages. Missing "this browser only": U2-1 |
| U-7 add form | Fixed | Real `<form>`, Enter adds; select starts on "Choose…" (Enter without a choice: "Choose a stock or fund first. Nothing was added.", focus to the select); names sorted; status "Added Vestas, €1,000." / "Added €1,000 to Vestas (now €2,000)." Wording slip: U2-4 |
| U-8 phone editor below results | Mostly fixed | With holdings the list comes first (Holdings at y=539, the summary line under it). Empty list: the add form is still below the first screen (U2-6) |
| U-9 phone globe tap off-screen | Fixed | Caption under the globe "Sudan · Built: 1.87 GW", `aria-live="polite"`, in view after each tap ([phone-globe-after-tap](usability/phone-globe-after-tap.jpg)); chips "Listed companies active in Sudan" |
| U-10 remove without undo / focus | Fixed | "Removed Vestas (€1,000). Undo"; focus moves to the next row's ×, after the last row to the stock select. Focus after Undo: U2-2 |
| U-11 headings and table semantics | Fixed | Company: Share price, Key figures, Analyst ratings, 12-month price targets, Build-out plan, Countries active as `h2`; fund: Look-through holdings, By area, By region; ranking is a `<table>` with 5 `th`, "W per €1k" in an `abbr` |
| U-12 first screen does not say what it is for | Fixed | Lede: "Leyden shows where renewable power is built, which listed companies build it, and how much of it your portfolio owns." Phones: "Select a country below for its figures." Globe in the first screen on the phone |
| U-13 no link from country to companies | Fixed | "All companies active in China, with prices →" goes to `/companies?country=156` |
| U-14 companies filter history and status | Fixed | Four ArrowDowns: history grows by one, Back leaves the page; focus stays on the select; `role="status"` "Showing 2 active in Belgium." |
| U-15 currency toggle converts silently | Fixed | "Switching converts your amounts at the ECB reference rate (1 € = $1.0827)[5]." |
| U-16 sign-in and sign-out lose the place | Fixed | Sign in from /portfolio returns to /portfolio, from /ranking to /ranking (also kept through errors and "Use another address"); sign-out returns to the page; "Signed out on all your devices, including this one."; /auth/request says "You are signed in as …"; random-name note on /account |
| U-17 jargon | Fixed | Look-through share explained with a methods link; "percentage points"; `abbr` for W per €1k |
| U-18 layer not kept | Fixed | `/?layer=added`; reload, Back from /companies and a shared link keep it |
| U-19 tiny GW figures | Mostly fixed | Chips show "32 MW"; the globe caption and country panel still show "Liberia · Built: 0.099 GW" (U2-7) |
| U-20 deprecated API warnings | Fixed | No console warnings on home, companies, portfolio |
| U-21 space-separated lines | Fixed | "Left out: 1 line without a column separator (put ; , or a tab between name and amount)." |

## New findings

### U2-1 · Medium · Nothing says a sign-in link only works in the browser that asked for it

Steps: ask for a link on the laptop and open the email on the phone (or in a mail app that opens links in its own
built-in browser, or when the default browser is not the one used). Then press "Email me a new link".

What happens: the phone shows "Confirm sign-in" and, in bold rust, "This link was asked for in another browser or on
another device, so it does not work here. This keeps anyone from signing you in to their account with a link they
send you. Open it in the browser you asked from, or ask for a new link here."
([phone-verify-other-browser](usability/phone-verify-other-browser.jpg)). This is the first time the user hears about
the rule: the email ("Open this link to sign in to Leyden. It works once, for 15 minutes"), the "Check your inbox" page
([phone-check-inbox](usability/phone-check-inbox.jpg)) and the help text say nothing about it. If they press "Email me a
new link" within a minute, the answer is "A link was sent to this address less than a minute ago. Check your inbox and
spam folder…", which sends them back to the link that does not work here. A mail app's built-in browser is a trap
either way: a new link asked for there signs the user in inside the mail app, not in the browser where their portfolio
is.

Where: `src/lib/server/auth/mail.ts:28-33`, `src/routes/auth/request/+page.svelte:20-21`,
`src/routes/auth/request/+page.server.ts:16`, `src/routes/auth/verify/+page.server.ts:12-13`,
`src/routes/auth/verify/+page.svelte:17` (heading).

Fix: say it before it bites. Check-inbox page: "Open the link in this browser (on this device). It does not work
anywhere else." Email: "Open it in the browser where you asked for it. If your mail app opens links in its own window,
use 'Open in browser' or copy the link." `limited-recent`: add "If you asked from another browser or device, that
link only works there." Verify refusal: a calm heading ("Open this link in the browser you asked from") with a
shorter normal-weight text and the security sentence in `.meta`.

### U2-2 · Medium · Keyboard focus drops to the top of the page after many of the new controls

Steps (keyboard): each action below, then check `document.activeElement` and press Tab.

What happens: focus lands on `body`; the next Tab goes to "Skip to content", and a screen reader hears nothing about
the result:
- Import choice: Replace, Add to them, Cancel (the choice box is removed). `src/routes/portfolio/+page.svelte:168`,
  `HoldingsEditor.svelte` choice box.
- Undo (the Undo button is removed). `src/routes/portfolio/+page.svelte:137`.
- AccountNotice: "Use this browser's portfolio" (replaced by the confirm step), Cancel, Replace, "Save this browser's
  portfolio…", "Not now", "Keep the account's". `src/lib/components/AccountNotice.svelte:57,66,75-76`.
- /account: Private, Public, "Show my mix by area" (SvelteKit's `enhance` resets focus after the update), "Remove
  saved portfolio" (the form goes away). `src/routes/account/+page.svelte:109,115`, the forget form.
- /companies "Show all" (the link is removed).

Fix: move focus to what replaces the control. After an import choice or Undo, focus the import status or the Undo
button (`tabindex="-1"` on the status line); after "Use this browser's portfolio" focus Replace, after Cancel the "Use"
button again, after decline/done the result line; on /account use a custom `enhance` callback (as the name form
already does) that refocuses the pressed button by `name`/`value` and the checkbox, and focuses the "Saved portfolio
removed" line; on /companies keep focus on the select.

### U2-3 · Low · Some status messages are inserted together with their live region, so they may not be read out

What happens: screen readers announce changes inside a live region that is already in the page; a region inserted
together with its text is often skipped. Here: the Undo line sits in a `role="status"` div hidden by
`.status:empty { display: none }` (`HoldingsEditor.svelte:177,296`); AccountNotice's result is
`{#if done}<p role="status">` (`AccountNotice.svelte:82`); /account's "Name changed", "Saved portfolio removed…" and the
sync note are rendered only after the action (`src/routes/account/+page.svelte:214` and nearby).

Fix: keep each status element always rendered (empty when there is nothing to say) and change its text; drop the
`display: none` on the Undo region (zero height is enough).

### U2-4 · Low · Stale or contradictory messages

- Adding to a holding you already have when it hits the cap shows "Added to the holding you already had, which is
  now capped at €1,000,000,000." and, under it, "Added Vestas, €1,000,000,000.", the wording for a new holding
  (`HoldingsEditor.svelte:127`: compare against whether the holding existed, not `r.now > c.amount`).
- "Added World ETF, €2,000." stays under the form after that holding is removed and the list is empty: clear `addDone`
  on any other change.
- /account after "Remove saved portfolio" then "Save this browser's portfolio": "Saved portfolio removed… You are no
  longer in the ranking" still shows next to "Saved this browser's portfolio to account …" and "Saved …, 2 holdings"
  (`form` survives `invalidateAll`; hide `forgotten` once `a.saved` is set, or clear it).

### U2-5 · Low · A pending import survives a currency switch, and its amounts are then taken in the new currency

Steps: EUR list, choose a CSV (VWS;2500), the Replace/Add choice appears; press USD; press "Add to them".

What happens: the list is converted to dollars, but the file's €2,500 is added as $2,500 (`7913.5 = 5413.5 + 2500`).

Where: `src/routes/portfolio/+page.svelte:203` (`setCurrency` keeps `pending`).

Fix: in `setCurrency`, convert `pending.holdings` with `convertHoldings`, or cancel the pending file with "Currency
changed: choose the file again."

### U2-6 · Low · On phones the empty portfolio still has the add form below the first screen

What happens (Pixel 7, 839 px): title, lede, disclaimer, the look-through note, "Load demo portfolio" and the mock
banner come first; "Holdings" starts at y=817 and the stock select at y=1000
([phone-portfolio-empty](usability/phone-portfolio-empty.jpg)). The text says "Add one below", but the first
screen only offers the demo. With holdings the order is right.

Where: `src/routes/portfolio/+page.svelte:377` (`.cols:not(.empty) .c2 { order: -1 }`).

Fix: also put `.c2` first when empty and give the holdings column the demo button ("No holdings yet. Add one, import a
file or [load the demo]"), or add an "Add a holding ↓" link under the lede while the list is empty.

### U2-7 · Low · Small layer values still read as "0.099 GW"

The globe caption and the country panel use `formatValue` (`src/lib/domain/lenses.ts:65`), three decimals in GW
below 1 GW: "Liberia · Built: 0.099 GW". The chips now say "32 MW". Fix: the same MW switch below 1 GW as `capacity()`.

### U2-8 · Low · "Email me a new link" from a refused link and "Use another address" both reach the per-address limit

Covered by U2-1 for the wording. Note for the fix: a second browser asking within a minute is refused, even though
the first link cannot work there. If the owner wants, the per-address one-minute limit could count per browser nonce
instead (the hourly limit of 10 still protects the inbox). This touches the rate-limit rule in CLAUDE.md, so it is the
owner's call; the wording fix in U2-1 is enough on its own.

## What works well

- The AccountNotice texts say exactly what will happen ("Replace the 2 holdings saved in account … with this
  browser's 1 holding? The account's current portfolio is not kept."), and nothing reaches the account unless the
  user chooses.
- The masked address on the confirm page ("u•••••e@example.org") lets the user spot a wrong account without showing
  the address to someone who opens a forwarded mail. A screen reader reads the dots as "bullet", which is acceptable.
- The return path survives an invalid email, the rate limit, "Use another address" and a refused link.
- The database-down notices are specific and calm, and the header no longer asks a signed-in user to sign in.
- Error pages: "No listed company or fund with the ticker NOPE." with "All companies" first; the generic 404 has
  Home, Companies, Sources.
- Tap targets on the portfolio page are all at least 44 px (the file input is visually hidden behind a 44 px label
  that shows focus).

## Screenshots

| File | Shows |
| --- | --- |
| [phone-check-inbox](usability/phone-check-inbox.jpg) | Check-inbox page: address repeated, nothing about "this browser only" (U2-1) |
| [phone-verify-other-browser](usability/phone-verify-other-browser.jpg) | Link opened on another device (U2-1) |
| [phone-portfolio-empty](usability/phone-portfolio-empty.jpg) | Empty portfolio on Pixel 7: add form below the fold (U2-6) |
| [phone-globe-after-tap](usability/phone-globe-after-tap.jpg) | Caption under the globe after a tap (U-9 fixed) |
| [desktop-import-choice](usability/desktop-import-choice.jpg) | Replace / Add to them / Cancel (U-2 fixed) |
