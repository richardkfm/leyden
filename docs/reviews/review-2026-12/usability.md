# Usability review, December 2026

Date: 2026-12-05. Reviewer: usability. Review only: no file under `src/`, `data/`, `tests/` or config was changed.

## How it was checked

- Production build (`node build`), `NODE_ENV=test`, port 4410, own Postgres database; a second server on 4411 with an
  unreachable database. Mock market provider (the default).
- Playwright Chromium at 1360x900 (mouse, keyboard) and the Pixel 7 profile (touch). Reduced motion for globe tests.
- Tasks walked end to end: first visit and globe (drag, tap, click, all six layers, country list, Back/Forward/reload);
  companies by country, a company (NEE, VWS) and a fund (ICLN), projection labels; portfolio by hand (add, edit,
  remove, EUR/USD, odd inputs such as `1.234,56`, `1 000`, `€500`, `1e3`, `-5`, `0`, `99999999999`) and by CSV
  (empty, binary, junk, EU and US numbers, header with "Value (EUR)", total line, negative and zero rows, DKK/USD/ZAR
  rows, space-separated); magic-link sign-in, used and malformed links, rate limit, invalid email, save portfolio,
  public, mix, rename (taken name), ranking, a second device on the same account, remove saved portfolio, sign out,
  sign out everywhere, delete account; database down while signed out and while signed in.
- Screen-reader lens: headings, landmarks, labels, live regions, focus after actions, Tab order on the home page.
  No axe in `node_modules`, so checks were scripted by hand (unlabelled controls, nameless buttons, duplicate ids,
  h1 count): all pages pass those basics.

Screenshots are in [usability/](usability/) (JPEG, quality 70).

## Summary

The site explains itself, the CSV importer is forgiving and reports exactly what it did, errors on the database-down
path are friendly, and the controls are labelled. The weak spots are around **keeping the user's data and place**:
an import or a sign-in on a second device can replace or hide a hand-built portfolio with no undo or notice; the
account page reloads to the top after every setting, so errors land off-screen and a typed name is lost; one click
removes the saved portfolio. On phones the portfolio editor sits below the results and a tap on the globe changes a
panel that is off-screen. Screen-reader users get no feedback when a holding is added and few headings to navigate by.

2 high, 9 medium, 10 low.

Touches an (open) item or hard constraint: U-7 (no recommendations: one listed stock is preselected in the add
form), U-17 ("built or shipped" wording, the open shipments-as-built item; wording only, not settled here).

## Findings

### U-1 · High · Signing in on a second browser hides that browser's portfolio, with no way to keep it

Steps: device A signs in and saves a portfolio. On device B (signed out) enter a different portfolio (NextEra €777),
then sign in to the same account. Open /portfolio. Sign out again.

What happens: after sign-in B shows A's portfolio with "Changes are saved to your account." Nothing says B had its
own portfolio. /account offers no "Save my portfolio to my account" button (it only appears when the account is
empty) and `saveLocal` refuses to replace. After signing out, B's old €777 portfolio reappears, and the edits made
while signed in are not there. To the user, data appears and disappears.

Should: tell the user and let them choose.

Where: `src/lib/account-backend.ts:124-129` (the browser copy is only used when the account is empty),
`src/routes/account/+page.svelte:129-131`.

Fix: in `load()`, when the account has a portfolio and the browser copy differs and is non-empty, set a status such
as `{ kind: 'browser-differs' }` and show: "This browser has a different portfolio (N holdings). [Use this browser's
portfolio] [Keep the account's]". On /account, offer "Replace saved portfolio with this browser's" (with confirm)
when both exist. On sign-out, say "Signed out. This browser shows the portfolio it had before you signed in."

### U-2 · High · A broker import replaces the whole list at once, with no confirmation or undo (signed in: also the account copy)

Steps: build a list by hand, then choose a CSV with at least one usable row (for example a transactions export or
the wrong file).

What happens: the list is replaced immediately (`importFile`). "Replaces the list above" is in the help text, but
there is no confirmation and no undo. Signed in, the replacement is sent to the account after 600 ms, so the saved
copy is gone too.

Where: `src/routes/portfolio/+page.svelte:115`, help text `src/lib/components/portfolio/HoldingsEditor.svelte:183`.

Fix: keep the previous holdings in memory and show "Imported 12 holdings, replacing your 7. [Undo]" in the import
message for the session; or, when the list is not empty, ask "Replace your 7 holdings with the 12 in this file?
[Replace] [Add to them] [Cancel]".

### U-3 · Medium · "Remove saved portfolio" deletes the account copy with one click

Steps: /account → "Remove saved portfolio".

What happens: no confirmation, no message beyond the status line changing; if the user is public they also drop out
of the ranking silently. Delete account, by contrast, needs a ticked box.

Where: `src/routes/account/+page.svelte:132-136`, action `src/routes/account/+page.server.ts:70`.

Fix: same pattern as delete (a required "I understand" box) or a `confirm()` with JavaScript; afterwards show
"Saved portfolio removed. The copy in this browser (if any) is unchanged. You are no longer ranked."

### U-4 · Medium · During a database outage a signed-in user is shown as signed out, with privacy wording that is wrong for them

Steps: sign in on 4410, open the same pages on 4411 (database unreachable; the cookie is shared on localhost).

What happens: header shows "Sign in"; /account shows the sign-in form; /portfolio shows the browser copy with
"Everything stays in this browser". Edits go to that (possibly old) browser copy; when the database returns the
account copy is shown again and those edits are not in it. Signing in from the form fails with "Sign-in is
unavailable right now".

Where: `src/hooks.server.ts:32-38` (lookup error is logged and `locals.user` stays null).

Fix: on a lookup error keep the cookie and set e.g. `locals.sessionUnavailable = true`; the layout shows "Your account
can't be reached right now. Changes you make here are kept in this browser only." and /account shows that instead of
the sign-in form.

### U-5 · Medium · Account settings reload the page: scroll jumps to the top, errors land off-screen, typed input is lost

Steps (Pixel 7): /account, scroll to "Public name", type a name that is taken, press "Change name". Also: press
Public, tick "Show my mix by area".

What happens: each is a full page POST without `use:enhance`. The page returns at the top (`scrollY 0`), URL becomes
`/account?/handle` (or `?/visibility`, `?/mix`), focus is on `body`. The error "That name is taken." is at y=845 on an
839 px screen ([phone-account-handle-taken](usability/phone-account-handle-taken.jpg)) and, being a `role="alert"`
present at load, is usually not announced. The field shows the old handle again, so the attempt is lost. A reload
offers to resubmit the form.

Where: `src/routes/account/+page.svelte:76-87`, `:104-110` (`value={a.handle}` at `:107`).

Fix: add `use:enhance` to these forms (progressive enhancement keeps no-JS working), keep scroll and focus; on
`handleError` echo the submitted value back (`form.handle`) and move focus to the field with `aria-describedby`
pointing at the error.

### U-6 · Medium · Sign-in form: email is cleared on every error; messages and the "check your inbox" step are thin

Steps: request a link, then request again within a minute (typical "it didn't arrive"); or enter `a@b`.

What happens:
- The email field comes back empty after "Too many sign-in requests…" and after "Enter a valid email address."
  ([desktop-signin-ratelimited](usability/desktop-signin-ratelimited.jpg)).
- "Check your inbox" does not repeat the address, so a typo cannot be spotted, does not mention spam folders, and
  does not say when another link may be requested; the natural "send again" within 60 s is answered with an error.
- The limit message always mentions "one address gets at most 10 links an hour", also when the per-client limit
  (30 per 15 minutes) was hit.
- After a second device requests a link within a minute of the first, it is refused; the message does not say that a
  link was already sent.

Where: `src/lib/components/SignInForm.svelte:8`, `src/routes/auth/request/+page.server.ts:26-27`,
`src/routes/auth/request/+page.svelte:45-50`, `src/lib/server/auth/index.ts:41`.

Fix: return `{ email }` with `fail()` and set it as the input value; on "sent" show "We sent a link to
x@example.org if it can receive mail. Check spam. You can ask for another in a minute." Return distinct results for
the two limiters ("Too many requests from this network, try again in 15 minutes" / "A link was sent to this address
less than a minute ago").

### U-7 · Medium · Add-a-holding: Enter does nothing, a specific stock is preselected, success is silent

Steps: /portfolio, type an amount, press Enter; or click Add without touching the select.

What happens:
- The add controls are a `div role="group"`, not a `<form>`, so Enter in the amount or name field does nothing.
- The select starts on "NextEra Energy (NEE)", so a quick "type amount, Add" adds NextEra. Preselecting one listed
  company can read as a suggestion (**hard constraint: no buy/sell recommendations**). The 39 options are not sorted.
- On success there is no message and no live region: if the company was already held the amount is silently added
  to it (no new row), and on phones the changed figures are off-screen (U-8). Screen-reader users hear nothing.

Where: `src/lib/components/portfolio/HoldingsEditor.svelte:44` (default), `:70-86` (add), `:155-179` (group).

Fix: wrap in `<form onsubmit|preventDefault={add}>` with a submit button; start the select on an empty "Choose a stock
or fund" option and validate it; sort names within each optgroup; after a successful add set a `role="status"`
message: "Added €1,500 to Vestas (now €3,000). Look-through: 4.6 kW."

### U-8 · Medium · On phones the portfolio editor is 1.4 screens down, below the results

Steps: Pixel 7, /portfolio, empty.

What happens: the first screen is title, disclaimer and a big "0 W"
([phone-portfolio-empty](usability/phone-portfolio-empty.jpg)). "Holdings" starts at y=1152, the add row at y=1335,
the import button further down. After the demo the add row is at y=1976. Each change updates results that are
off-screen above.

Where: `src/routes/portfolio/+page.svelte:162-191` (column order c1 look-through, c2 holdings), `:280-288`.

Fix: on narrow screens put the holdings column first (CSS `order` on `.c2`, or source order holdings-then-results with
`order` for desktop), or at least a short "Add holdings ↓" link under the lede while the list is empty; show a one-line
result summary ("4.6 kW · 61% in the transition") right under the list.

### U-9 · Medium · Tapping a country on the phone globe changes a panel that is off-screen

Steps: Pixel 7, scroll so the globe is in view, tap a country.

What happens: the country outline changes, but its name and figures are in the panel above the globe (the name's top
is at -57 px) ([phone-globe-after-tap](usability/phone-globe-after-tap.jpg)). Touch gets no tooltip. The chips below
say "Listed companies active here" without naming the country. The selection change is not announced to screen
readers either (no live region on the panel heading).

Where: `src/routes/+page.svelte:143-197`, `:169`; `src/lib/components/Globe.svelte:207-214`.

Fix: below the globe on phones show a caption "Saudi Arabia · Built 12.3 GW · see figures ↑" (or change the chips
kicker to "Listed companies active in Saudi Arabia"); give the panel heading `aria-live="polite"` or a visually hidden
status "Showing Saudi Arabia".

### U-10 · Medium · Removing a holding has no undo; removing the last one drops focus to the page start

Steps: keyboard, /portfolio with holdings, Tab to a remove (×) button, press Enter repeatedly.

What happens: rows are keyed by index, so focus stays on the × in the same position, now naming the next holding;
repeated Enter deletes row after row with no undo. After the last row goes, focus falls to `body` (next Tab is "Skip
to content").

Where: `src/lib/components/portfolio/HoldingsEditor.svelte:142`, `src/routes/portfolio/+page.svelte:175`.

Fix: show "Removed Vestas (€1,500). [Undo]" in a `role="status"` line for a few seconds; when the list becomes empty,
move focus to the "Load demo portfolio"/"Add a stock or fund" control.

### U-11 · Medium · Few headings and no table semantics on companies, company, fund and ranking pages

What happens: /companies, /companies/[ticker] and /ranking have one `h1` and then only the footer `h2`s. "Watchlist",
"Projection label", "Analyst ratings", "Build-out plan", "Countries active", "Look-through holdings" are `.kicker`
paragraphs, so heading navigation skips them. The ranking table is `div`s with an `aria-hidden` header row, so a
screen reader reads "1 usab_desktop (you) image 300 W" with no column names.

Where: `src/routes/companies/+page.svelte:86`, `src/routes/companies/[ticker]/+page.svelte` (kickers),
`src/routes/ranking/+page.svelte:100-112`.

Fix: render these kickers as `<h2 class="kicker">` (as HoldingsEditor already does for "Holdings"); give the ranking
`role="table"`/`row`/`columnheader`/`cell` (or a real `<table>` styled as now) and drop `aria-hidden` on the header.

### U-12 · Low · The first screen does not say what Leyden is for

What happens: within 10 s a visitor learns the world target (clear), but not that the site is about listed companies
and their own portfolio; that sentence exists only in the footer. On the phone the globe the lede tells you to "spin"
starts below the first screen ([phone-home-first](usability/phone-home-first.jpg)).

Where: `src/routes/+layout.svelte:68`, `src/routes/+page.svelte:112-118`.

Fix: a one-line dek under the wordmark or in the lede: "See where clean power is built, who builds it, and how much
of it your portfolio owns." On phones say "Select a country below" rather than "Spin the globe".

### U-13 · Low · No path from a country on the home page to the filtered company list

What happens: the country panel shows chips, but no "All companies active in Germany →" link to
`/companies?country=276`, which already exists. Finding companies by country needs knowing the filter.

Where: `src/routes/+page.svelte:168-191`.

Fix: add that link after the chips.

### U-14 · Low · Companies filter: every change adds a history entry; the result count is not announced

Steps: /companies, focus the country select, ArrowDown four times, then Back.

What happens: four history entries (Back goes to the previous country, not the previous page). "Showing 8 active in
Brazil" is not a live region.

Where: `src/routes/companies/+page.svelte:49-52`, `:62`.

Fix: `goto(..., { replaceState: true, keepFocus: true, noScroll: true })`; `role="status"` on the filter note.

### U-15 · Low · EUR/USD toggle converts amounts without saying so

What happens: €2,500 becomes $2,706.75 when USD is pressed. A user who typed dollars under EUR and wants to relabel
gets converted (and wrong) amounts. The ECB note is at the bottom of the page.

Where: `src/lib/components/portfolio/HoldingsEditor.svelte:112-116`, `src/routes/portfolio/+page.svelte:129-132`.

Fix: a line under the toggle: "Switching converts your amounts at the ECB rate (1 € = 1.08 $)."

### U-16 · Low · Navigation around sign-in and sign-out loses the user's place

- After the magic link the user always lands on /account, also when they started from /portfolio or /ranking
  (`src/routes/auth/verify/+page.server.ts:30`).
- Header "Sign out" always goes to the home page (`src/routes/auth/signout/+server.ts:10`).
- "Sign out everywhere" lands on the sign-in form with no confirmation message (`src/routes/account/+page.server.ts:81`).
- /auth/request shows the sign-in form to a signed-in user (`signedIn` is loaded but unused,
  `src/routes/auth/request/+page.svelte`).
- A first sign-in gets a random public name (member_xxxx) with no word that it can be changed.

Fix: carry a same-origin `next` path through the request and verify steps; redirect sign-out back to the page it was
on (Referer or a hidden field); `/account?signedout=all` with "Signed out on all devices"; on /auth/request when signed
in show "You are signed in as … [Account]"; on first sign-in show "We gave you the public name member_xxxx. Change it
below."

### U-17 · Low · Jargon without definition

"Look-through share" (first thing on /portfolio), "pts" in the target mix, "W per €1k", "your account has no
readable saved portfolio" (ranking), "built or shipped" (look-through headline). Suggested: one sentence under
"Your look-through share" ("your slice of the capacity the companies you hold have built, by your share of each"),
"percentage points", "watts per €1,000", "no saved portfolio we can read".

Note: "built or shipped" describes the **(open)** item on counting makers' shipments as built. Wording only; the
decision stays with the owner.

### U-18 · Low · The chosen map layer is not kept

The country is kept in the URL, the layer is not: reload, Back from a company, or a shared link always shows Built
(`src/routes/+page.svelte:19`). Fix: add `&layer=` alongside `country`, replaced the same way.

### U-19 · Low · Very small figures in GW read as odd

"Vestas 0.032 GW shipped a year" (China chip). `capacity()` uses three decimals below 0.1 GW
(`src/lib/format.ts:36-38`). Fix: show values under 1 GW in MW ("32 MW").

### U-20 · Low · Console warnings for deprecated SvelteKit APIs

`replaceState` (`src/routes/+page.svelte:33,39`) and `data-sveltekit-keepfocus` (`src/routes/companies/+page.svelte:42`)
log deprecation warnings. Keyboard focus after filtering works today; once the old attribute stops working focus
may jump to `body`. Fix: `goto(url, { shallow: true, replaceState: true })` and `data-sveltekit-reset="false"`.

### U-21 · Low · Space-separated broker lines are not read, and the message does not say why

`VWS 1500` gives "Left out: 1 line without a name and an amount." Fix: say which separators are accepted ("Use ; ,
or tab between columns"), or split on runs of spaces when no other separator is found
(`src/lib/domain/brokercsv.ts:134-138`).

## What works well

- CSV import handled every odd file tried: EU/US numbers, header "Value (EUR)", total lines, zero and negative rows,
  DKK and USD conversion, ZAR without a rate, binary and empty files. The summary always adds up and says "Nothing
  was changed" when nothing usable was found.
- Manual amounts accept `1.234,56`, `1,234.56`, `12,5`, `1 000`, `€500`; invalid edits revert with a clear message.
- Magic link: the GET page only confirms; used, expired and malformed links give clear errors with a "new link" path.
- Database down: home, companies and portfolio work; ranking says "Ranking unavailable" (503); sign-in says
  "unavailable, try again in a few minutes".
- Delete account needs a ticked box and confirms afterwards.
- All inputs, selects and icon buttons have accessible names; one `h1` per page; keyboard focus stays on the country
  selects after a change.

## Screenshots

| File | Shows |
| --- | --- |
| [desktop-home-first](usability/desktop-home-first.jpg) | First screen, desktop |
| [phone-home-first](usability/phone-home-first.jpg) | First screen, Pixel 7 (U-12) |
| [phone-globe-after-tap](usability/phone-globe-after-tap.jpg) | After tapping Saudi Arabia: name off-screen (U-9) |
| [desktop-companies-276](usability/desktop-companies-276.jpg) | Companies filtered to Germany |
| [phone-portfolio-empty](usability/phone-portfolio-empty.jpg) | Empty portfolio, editor below the fold (U-8) |
| [desktop-portfolio-demo](usability/desktop-portfolio-demo.jpg) | Demo portfolio |
| [desktop-signin-ratelimited](usability/desktop-signin-ratelimited.jpg) | Rate-limit message, email cleared (U-6) |
| [desktop-signin-dbdown](usability/desktop-signin-dbdown.jpg) | Sign-in with the database down |
| [phone-account-handle-taken](usability/phone-account-handle-taken.jpg) | After "name taken": page at top, error off-screen (U-5) |
| [desktop-account-public](usability/desktop-account-public.jpg) | Account, public with mix |
| [desktop-ranking-me](usability/desktop-ranking-me.jpg) | Ranking, signed in and ranked |
