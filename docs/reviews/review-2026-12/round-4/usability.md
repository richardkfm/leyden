# Usability review, round 4

Date: 2026-12-10. Reviewer: usability. Review only: nothing in the repository was changed. HEAD `a88401b`.

## How it was checked

- Production build (`node build`), `NODE_ENV=test`. Port 4820 with database `ux4_rev` (24 `dev_seed_*` accounts
  added with `npm run seed:dev`). Port 4821 without a database. Port 4822 with an unreachable database
  (`localhost:1`). Port 4823 with the Alpha Vantage provider reading a scratch copy of
  `tests/fixtures/alphavantage-cache.json` (made-up fixture figures, no calls).
- Playwright Chromium on Pixel 7 first (touch), then 1360x900 (keyboard only where the task allows).
  `document.activeElement` was read after each control, and the text of every `role=status`, `role=alert` and
  `aria-live` region.
- Tasks walked as a first-time visitor: home page and globe, a country (select and layer buttons), the companies
  page and a company page, a portfolio entered by hand (German decimals, an "Other holding", a bad amount, remove,
  Undo, EUR/USD), eight broker files (semicolons with German decimals and a total line, unknown tickers, an empty
  file, a header-only file, a file with share counts only, US numbers with quotes, UTF-8 with BOM, a binary file
  named `.csv`), the target mix, sign-in by magic link (same browser, then the link opened first in a second
  browser), the browser-copy offer, save, Public, name change, ranking, sign-out, delete account, and the no-database
  and database-down servers.

Screenshots in [usability/](usability/) (JPEG q70).

## Verdict

The site still explains itself well, and every flow ends with a clear status line. Sign-in, the browser-copy offer,
Undo and the database-down pages hold up. This round found **3 medium** and **12 low** findings. The medium ones are
about wrong or misleading numbers the user did not ask for:

- a broker file with share counts is imported as euros, without a word;
- one tap on the target mix turns all five starting values into "your own target", with euro gaps that do not add up;
- a signed-in public user who tries the demo is ranked on the made-up demo portfolio.

## Earlier findings (round 3)

| ID | Status | Evidence |
| --- | --- | --- |
| U3-1 stale "now saved" line on /account | Fixed | Save, then remove: only "Saved portfolio removed. The copy in this browser, if any, is unchanged." remains, under a fresh offer |
| U3-2 "Load demo portfolio" drops focus | Fixed | Focus lands on the holdings `UL` |
| U3-3 /companies "Show all" drops focus | Fixed | Focus stays on `SELECT#country`; status "Showing all 38 companies and funds." |

No regression seen in sign-in (the link refused in another browser, then accepted in the asking one), the offer
(Use → question, Cancel → "Use this browser's portfolio", Keep → result line), Undo (focus on "Undone: your list is
back as it was."), the database-down pages (ranking 503 "Ranking unavailable", "Sign-in is unavailable right now. Try
again in a few minutes." with the address kept), or delete account ("Your account and all its data have been
deleted."). No console warnings or errors. No control under 44 px except the accepted exceptions (skip link, inline
links, footnote marks, 20 px checkboxes inside 44 px labels, 24 px scatter circles).

One open item still hurts users: with the real provider, half of the demo portfolio is "0 W: the market data
provider does not cover Copenhagen listings" (market data coverage is **(open)**).

## Findings

| ID | Severity | Where | Summary | Kind |
| --- | --- | --- | --- | --- |
| U4-1 | Medium | `src/lib/domain/brokercsv.ts:278-306`; /portfolio import, both viewports | A file with share counts and no value column is imported with the counts as euros: "Imported 2 holdings: 2 recognised." | clear fix |
| U4-2 | Medium | `src/lib/components/portfolio/TargetMixPanel.svelte:30-38`; /portfolio, both viewports | One tap on + makes all five starting values "your own target", with euro gaps that do not add up while the targets sum to 105% | clear fix |
| U4-3 | Medium | `src/lib/components/portfolio/HoldingsEditor.svelte:139`, `src/lib/portfolio-edits.svelte.ts:153`; /portfolio signed in | Signed in, "Load demo portfolio" saves the made-up demo to the account; a public account is then ranked on it (rank 9 of 21) | clear fix |
| U4-4 | Low | /portfolio, phone | No way to clear the demo (or any list) except 7 separate × taps, though the page says "replace it with your own holdings" | clear fix |
| U4-5 | Low | `src/routes/companies/+page.svelte:103`; /companies, both viewports | The 38-row watchlist is in file order: groups are split, the funds sit in the middle, and there is no grouping or search | clear fix |
| U4-6 | Low | `src/routes/companies/[ticker]/+page.svelte:113`; company pages | A company page has no way to add that company to the portfolio | clear fix |
| U4-7 | Low | `TargetMixPanel.svelte:60,77,79`; /portfolio, keyboard | Focus drops to `body` when − reaches 0% (or + reaches 100%) and after "Back to starting values" | clear fix |
| U4-8 | Low | `src/lib/components/PaceSection.svelte:41,48`; home #pace | Moving the growth slider never announces the result ("Off track", 2030 capacity, year reached) | clear fix |
| U4-9 | Low | `AddHoldingForm.svelte:80`, `src/lib/domain/holdings.ts:77`; add form | Confirmations round to whole euros ("Added €0 to Vestas" for 0,49) and the field echoes "2500.5" after "2.500,50" | clear fix |
| U4-10 | Low | `src/routes/account/+page.svelte:111-112`; /account | Public without a saved portfolio: "You appear in the ranking as … Save a portfolio to your account to be ranked." | clear fix |
| U4-11 | Low | `src/routes/account/+page.svelte:138`; /account name | "Green Saver" and "ab" both get Chrome's "Please match the requested format." | clear fix |
| U4-12 | Low | `src/routes/+layout.svelte:61`, `src/lib/site.ts:5`; port 4821 (no database) | Without a database the header still says "Sign in" and /ranking shows its full method text, both ending at "Accounts are not set up on this server." | clear fix |
| U4-13 | Low | `src/lib/domain/brokercsv.ts:365`; import | Empty, header-only and binary files all get "No rows with a name and an amount above zero were found." | clear fix |
| U4-14 | Low | `src/routes/+page.svelte:145-197`; home, desktop keyboard | Tab goes from the lede links to the globe's source note on the right, then back to the layer buttons on the left | clear fix |
| U4-15 | Low | `data/countries.csv` names; home country select, /companies filter | IRENA country names: "The Philippines" sorts under T, "Tanzania (the United Republic of)", "Cook Islands (the)", "Marshall Is" | clear fix |

### U4-1 · Medium · Share counts are imported as euros

**What I saw.** A file with a ticker and a share count, the most common "positions" export:

```
Ticker,Shares
NEE,10
VWS,250
```

It imports as NextEra €10 and Vestas €250. The status says "Imported 2 holdings: 2 recognised." Nothing says that no
value column was found, and the look-through shows "3 W owned" ([desktop-import-shares-as-euros](usability/desktop-import-shares-as-euros.jpg)).

**Steps.** /portfolio, empty list, "Choose a CSV file", pick the file above. The same happens with `Symbol,Quantity`
or `Name;Anzahl`.

**Why it matters.** The amounts are wrong by a factor of the share price, and the user is told the import worked.
Every look-through figure, the mix and, if signed in and public, the ranking then rest on it.

**Cause.** The header row has no value header (`Shares` is in `NOT_AMOUNT_HEADER`), so `keyCols` stays null, the header
is dropped anyway (line 278) and the rows fall back to "last number is the amount" (line 306).

**Fix.** When a header row is found and it names a quantity or price column but no value column, import nothing and
say so: "This file has share counts but no value column. Export the position values (in euros), or add a column
such as Value." Keep the header-less fallback for files without a header.

### U4-2 · Medium · One tap on the target mix makes every starting value "your own target"

**What I saw.** With the starting values (20% each, "Starting values, not a recommendation"), one tap on "Raise Solar
target" gives "Targets add up to 105%. Adjust to 100%", and every row now reads as the user's choice:

- "Wind: Now 45% · 25 percentage points over, €1,650 above your own target"
- "Builders and owners: Now 34% · 14 percentage points over, €900 above your own target"
- "Grid: Now 2% · 18 percentage points under, €1,150 below your own target"

The user touched only Solar. The euro amounts do not balance: €2,875 under against €2,550 over
([phone-targetmix-105](usability/phone-targetmix-105.jpg)).

**Steps.** /portfolio, add Vestas, NextEra, ICLN and another holding (or load the demo), then press + once next to Solar.

**Why it matters.** The round-1 fix for I-9 hid the euro gaps until the user sets targets, so that untouched defaults
do not read as advice. A single tap now brings them back for four areas the user never set, and the amounts are
computed against targets that add up to more than 100%, so following them is impossible.

**Fix.** Show euro amounts only when the targets add up to 100%; until then show only "Now 45%" and a line such as
"Set targets that add up to 100% to see amounts." Optionally keep the wording "starting value" for rows the user has
not changed.

### U4-3 · Medium · Signed in, the demo portfolio goes into the account and the ranking

**What I saw.** A signed-in user with an empty account sees "Load demo portfolio". Pressing it shows "Demo portfolio
loaded. It is made up; replace it with your own holdings." and "Saved to your account." `/api/portfolio` then holds the
7 demo holdings. With the account public, /ranking says "Your value: 82 W, rank 9 of 21, tied with 1 other, higher
than 55% of the other public portfolios."

**Steps.** Sign in with a new address, /account → Public, /portfolio → "Load demo portfolio", then /ranking (the
ranking cache clears within a minute).

**Why it matters.** The public ranking lists a made-up portfolio as a real one, and the user may not realise the demo
was saved.

**Fix.** Signed in, either hide the demo button, or load the demo as a preview that is not saved (with a line "Demo:
not saved to your account"). At least do not save it to a public account without asking.

### U4-4 · Low · No way to clear the list

**What I saw.** After the demo the page says "replace it with your own holdings", but the only way is to press × on each
of the 7 rows (on Pixel 7 the × buttons run from y=767 to y=1369), or to import a file and choose Replace.

**Why it matters.** A first-time visitor who tried the demo has to undo it by hand before entering their own.

**Fix.** A "Remove all" button under the list, with the same Undo line as the other edits ("Removed 7 holdings. Undo").

### U4-5 · Low · The watchlist is in file order

**What I saw.** On /companies the 38 rows run: four builders and owners, three solar, three wind, five batteries, one
grid, the two funds, then Enel and two more builders and owners, three more batteries, three more grid, four more
builders and owners, four more solar, three more wind ([desktop-watchlist-order](usability/desktop-watchlist-order.jpg)).
The row shows the group ("ENEL · Builders and owners"), but rows of one group are spread over the list.

**Why it matters.** Someone looking for "the wind makers" or "the funds" has to read all 38 rows. On a phone that is
several screens. There is no search, and the country filter is the only way to narrow it.

**Fix.** Sort by group, then name, with a small heading per group (funds last), or alphabetically. `data.companies`
is used in the order of `companies.csv`.

### U4-6 · Low · A company page has no way to add it to the portfolio

**What I saw.** After reading /companies/NEE, the user has to go to "Your portfolio" and find "NextEra Energy (NEE)"
in a 39-item select. The page does not say whether the company is already in the user's portfolio either.

**Fix.** A link "Add to your portfolio" to `/portfolio?add=NEE`, which preselects the add form (the user chose the
company, so this is not a suggestion). The preselect should not survive a reload.

### U4-7 · Low · Target mix: focus lost when a button turns disabled or goes away

**What I saw.** Keyboard on "Lower Grid target": Enter four times takes Grid from 20% to 0%; the − button becomes
disabled and focus moves to `BODY`. The same happens at 100% with +. "Back to starting values" removes itself and
focus goes to `BODY`.

**Why it matters.** Screen-reader users lose their place in the panel (Chrome's next Tab happens to land on "+", but
nothing is announced as focused).

**Fix.** Keep the − and + buttons enabled and do nothing at the limit (or use `aria-disabled`), and after "Back to
starting values" move focus to the panel heading or the first row's −.

### U4-8 · Low · The growth slider's result is not announced

**What I saw.** The slider's name is "Annual growth, 2026–2030: 15.5%" and its `aria-valuetext` is "15.5% a year". The
result next to it ("Off track", "At 15.5% a year the world has 10.6 TW in 2030, 0.6 TW short. The target is reached in
2031.") is not in a live region, so moving the slider only reads the rate.

**Fix.** Add the verdict to `aria-valuetext` ("16.8% a year: on track, 11.2 TW in 2030"), or put the verdict line in a
`role="status"` region.

### U4-9 · Low · Add confirmations round away cents, and the field echoes another decimal style

**What I saw.** In the add form:

- "2.500,50" → "Added Vestas, €2,501."; the row field then shows "2500.5".
- "1,5" → "Added €2 to Vestas (now €2,502)."
- "0,49" → "Added €0 to Vestas (now €3,502)."; the row field shows "3502.49".

**Why it matters.** A user who types German decimals is told a different number than they typed, and "Added €0" reads
as a failure.

**Fix.** Show cents in the confirmation when the amount has them, and show the row amount in the style the user typed
(or the locale's style), e.g. "2.500,50".

### U4-10 · Low · "You appear in the ranking" when you do not

**What I saw.** Public, nothing saved: "You appear in the ranking as member_21e2ed. Your mix stays hidden. Save a
portfolio to your account to be ranked." ([desktop-account-public-nothing-saved](usability/desktop-account-public-nothing-saved.jpg)).
/ranking says it correctly: "You are public but not ranked yet".

**Fix.** Without a saved portfolio: "You will appear in the ranking as member_21e2ed once a portfolio is saved to your
account."

### U4-11 · Low · Public name: the error does not say what is wrong

**What I saw.** "Green Saver" and "ab" both get Chrome's bubble "Please match the requested format." The rule ("3 to
24 lower-case letters, digits or underscores") is in the hint under the field, but the bubble does not repeat it.

**Fix.** Lower-case the input and turn spaces into underscores as the user types, and use `setCustomValidity` (or a
server message) that repeats the rule.

### U4-12 · Low · No-database server: "Sign in" and the ranking lead to dead ends

**What I saw.** On 4821 the header says "Sign in"; it opens /account with "Accounts are not set up on this server. Your
portfolio still works: it stays in this browser." /ranking shows the whole method paragraph, then "Accounts are not
set up on this server."

**Why it matters.** A visitor of a self-hosted instance without accounts is offered two features that do not exist.

**Fix.** Without `DATABASE_URL`, leave "Sign in" out of the header and "Ranking" out of the menus, or show only the
one-line note on /ranking.

### U4-13 · Low · The same message for an empty, header-only or non-CSV file

**What I saw.** An empty file, a file with only "Name;Wert", and a binary file named `.csv` all give "No rows with a name
and an amount above zero were found. Nothing was changed."

**Fix.** Say "The file is empty.", "The file has a header row but no holdings." and "This does not look like a CSV
file. Export as CSV from your broker, not as Excel."

### U4-14 · Low · Home page Tab order jumps across the hero

**What I saw.** At 1360 px, Tab goes: "listed companies", "your portfolio" (lede, left), then "Natural Earth [4]" and
"IRENA [1]" under the globe (right, y=852), then back to "Built", "Added"… (left, y=580) and the country select
([desktop-home-tab14-source-before-layers](usability/desktop-home-tab14-source-before-layers.jpg)).

**Fix.** Put the globe's source note after the panel in the DOM on desktop, or put the globe (with its note) after the
layer buttons in the DOM and place it with grid areas. The phone order must stay lede → globe → layers.

### U4-15 · Low · Country names as IRENA writes them

**What I saw.** In the home country select and the /companies filter: "The Philippines" (under T, not P), "Tanzania (the
United Republic of)", "Cook Islands (the)", "Palestine (State of)", "Marshall Is", "Bosnia Herzegovina".

**Fix.** A display-name map for the few odd names, keyed by ISO code, so the figures and sources stay as they are.

## Screenshots

| File | Shows |
| --- | --- |
| [phone-home-first](usability/phone-home-first.jpg) | First screen on Pixel 7 |
| [desktop-home-tab14-source-before-layers](usability/desktop-home-tab14-source-before-layers.jpg) | U4-14 |
| [desktop-watchlist-order](usability/desktop-watchlist-order.jpg) | U4-5: funds between batteries and Enel |
| [phone-holdings-4](usability/phone-holdings-4.jpg) | Holdings entered by hand, with an "Other holding" |
| [desktop-import-de](usability/desktop-import-de.jpg) | German file with ISINs and a total line, read correctly |
| [desktop-import-shares-as-euros](usability/desktop-import-shares-as-euros.jpg) | U4-1 |
| [phone-targetmix-105](usability/phone-targetmix-105.jpg) | U4-2 |
| [phone-after-signin](usability/phone-after-signin.jpg), [desktop-offer-second-browser](usability/desktop-offer-second-browser.jpg) | Browser-copy offer after sign-in, first and second browser |
| [phone-account](usability/phone-account.jpg) | /account on Pixel 7 |
| [desktop-account-public-nothing-saved](usability/desktop-account-public-nothing-saved.jpg) | U4-10 |
| [phone-ranking-seeded](usability/phone-ranking-seeded.jpg) | Ranking with the seeded accounts |
| [phone-nodb-account](usability/phone-nodb-account.jpg) | U4-12 |
