# Review, December 2026: round 4

Date: 2026-12-10. Four reviewers worked in parallel on `a88401b`. Each ran its own production build, on desktop
(1360x900) and Pixel 7, with its own Postgres database, and some also against the Alpha Vantage provider reading a
copy of `tests/fixtures/alphavantage-cache.json` (made-up figures, no calls).

| Report | Reviewer | Findings |
| --- | --- | --- |
| [investor.md](investor.md) | usefulness for a small investor with eco goals and money goals | 6 (1 high, 2 medium, 3 low) |
| [usability.md](usability.md) | tasks end to end, keyboard, screen reader, error paths | 15 (3 medium, 12 low) |
| [design.md](design.md) | a professional designer's eye, both viewports | 16 (4 medium, 12 low) |
| [code.md](code.md) | senior engineer: bugs, security, privacy, code quality | 10 (3 medium, 7 low) |

Checks at the start: lint clean (ESLint 0 problems, svelte-check 977 files, 0 errors, 0 warnings), 623 unit tests pass
in 42 files, build OK. Playwright was not run by the reviewers.

All round-3 findings (I3-1, I3-2, U3-1 to U3-3, D3-1 to D3-4, B3-1, B3-2, C3-1, C3-2) are fixed, with no regression.

## Verdicts

- **Useful to a small investor with eco and money goals?** Yes for the eco goal, with three honesty gaps. No other
  free tool gives per-holding watts owned, shipped and planned, each from the company's own report with its basis
  tag and the reason for a zero. But the headline does not measure quite what it says: holdings are fixed euro
  amounts, so owned watts and the rank rise when share prices fall (I4-1); watts per euro favours companies that are
  cheap per watt, often through debt (I4-2); and "clean capacity" is wind and solar only while the benchmark includes
  hydro (I4-3). The money goal gets little: no current value, no exposure through funds, no currency mix (I4-6).
  Nothing reads as advice.
- **UX.** The site explains itself and every flow ends with a clear status line. Sign-in, the browser-copy offer,
  Undo and the database-down pages hold up. The medium findings are numbers the user did not ask for: share counts
  imported as euros (U4-1), one tap turning starting values into "your own target" (U4-2), and the demo portfolio
  saved and ranked (U4-3).
- **Design.** The rule checks pass on all 54 screens. The gaps are craft: no "No data" key on the globe (D4-1), solar
  in two colours (D4-2), the methods in a grey sidebar on /sources (D4-3), and a phone header that takes 23% of every
  first screen (D4-4).
- **Code.** No high findings. Auth, CSRF, the privacy allow-list and the Alpha Vantage refresher held up under probing.
  Two medium bugs (B4-1 target mix with funds, B4-2 an outage read as "signed out") and a missing unit test and CI for
  the privacy-critical `/api/portfolio` (C4-1).

The high and medium findings that could be checked by reading the code were checked: I4-1 (`Holding` is
`{ticker, amount}`), I4-3 (owned rows exclude hydro: Enel 28.3 GW, Brookfield 8.5 GW), U4-1 (a header without a value
column falls back to "last number is the amount"), B4-1 (fund area mix covers only listed holdings and is dropped
without a snapshot), B4-2 (`guard()` and `signedIn()` ignore `accountUnreachable`), C4-1 (no test, no `.github/`),
D4-2 (`MIX_COLORS.solar` is navy). All hold. None was dropped as wrong.

## Findings by theme

### 1. What the headline measures

- **Euro amounts, not units.** I4-1 (high). Owned watts, the benchmark and the rank go up when prices fall, and the
  total never follows prices. Storing units is for the owner; saying so is a clear fix.
- **Watts per euro rewards debt and falling prices.** I4-2. The disclosure is a clear fix; enterprise value is for the
  owner.
- **"Clean" means wind and solar.** I4-3. Rename and explain now; counting hydro is for the owner.
- **Undated, unlimited-age market data.** I4-4.
- **Unknown shown as zero.** I4-5: "0 Wh of battery storage" when no storage holding has a market value.

### 2. Figures in the look-through and the target mix

- **Funds read as mostly "no area".** B4-1. Every area reads "under", and without a fund price its sourced mix and
  regions vanish.
- **Starting values become "your own target" on one tap.** U4-2. Euro gaps for areas never set, and they do not
  balance at 105%.
- **Market value rounded before the stake.** B4-4 (up to 4% too many watts; tiny companies drop to "no market value").
- **Colour and focus in the target mix.** D4-10 (over amber, under navy, hard-coded colour), U4-7 (focus drops to body
  at 0%/100% and after a reset), D4-11 (empty tracks and live steppers on an empty portfolio).

### 3. Portfolio editor and broker import

- U4-1: share counts imported as euros without a warning.
- U4-3: the demo portfolio is saved to the account and ranked.
- B4-3: a ticker held twice crashes `/portfolio` (`seed:dev` creates one).
- U4-4: no way to clear the list.
- U4-13: one message for empty, header-only and non-CSV files.
- U4-9: confirmations drop the cents; the field echoes another decimal style.
- U4-6: a company page cannot add the company to the portfolio.
- D4-16: an orphaned footnote mark under the currency switch.

### 4. Accounts, API and deployment

- B4-2: a database outage mid-session reads as "signed out".
- C4-1: no unit test for `/api/portfolio`, and no CI.
- B4-5: production over plain `http://` (not localhost) drops the `__Host-` cookies silently.
- B4-6: no security headers (CSP, frame-ancestors, nosniff, Referrer-Policy).
- B4-7: `.dockerignore` lets `.env` into the build stage.
- C4-3: `engines` says Node >=22, the scripts need 22.18.
- U4-10: "You appear in the ranking" with nothing saved.
- U4-11: the public-name error does not say what is wrong.
- U4-12: a server without a database still offers Sign in and the ranking.
- D4-6: the check-your-inbox page: no gap, the browser rule not emphasised, the old h1.
- D4-15: `/account` puts sign-out first; kickers and h2s repeat each other.

### 5. Design: colour, globe, navigation, sources

- D4-1: no "No data" key on the globe; no-data looks like the lowest values.
- D4-2: solar is navy on the home page, ochre elsewhere.
- D4-3: the methods are a narrow grey sidebar on /sources, seven screens down on phones.
- D4-4: the phone header takes 190 of 839 px; the nav mixes anchors and pages.
- D4-5: /sources numbers out of order.
- D4-9: projection labels styled three ways; upside labels stand out.
- D4-14: hyphen as minus; mixed precision in one bar list.
- C4-2: rates and TW formatted in components; `app.html` hard-codes "11.2 TW by 2030".
- U4-8: the growth slider's verdict is not announced.
- U4-14: Tab order jumps across the hero on desktop.
- D4-7 (price chart fill on a cut-off axis), D4-8 (ranking histogram and private mix), D4-12 ("11 more companies"
  looks like a chip), D4-13 (untitled scenario chart).

### 6. Lists and names

- U4-5: watchlist rows in file order, groups split.
- U4-15: country names as IRENA writes them.

### 7. Money-side view (investor)

- I4-6: no exposure per company through funds, no currency mix, no concentration.

## Fixed in this round

All 35 findings taken into the round are fixed, in 45 commits on top of `a88401b` (`git log a88401b..HEAD`). Each
was reproduced first (by a failing test, in the running app or from the code), then checked again after the fix.

### 1. Say what the headline measures

| ID | Outcome | Commits |
| --- | --- | --- |
| I4-1 | Fixed (disclosure). `/portfolio` (beside the headline), `/ranking` (own paragraph) and the methods say amounts do not follow share prices, so owned watts rise when a market value falls. Storing units is for the owner. | af4a308, ad5bea3, 214e49b |
| I4-2 | Fixed (disclosure). `/ranking` and the methods say watts per EUR 1,000 is higher for shares cheap against what the company owns (more debt, a fallen price) and measures capacity per euro, not value for money. Enterprise value is for the owner. | 29bba64, ad5bea3 |
| I4-3 | Fixed (labels). "Wind and solar owned" in the figure labels, headline, benchmark, ranking title and source notes; the benchmark and methods say the target also counts hydro, geothermal and bioenergy. Counting hydro is for the owner. | ed4bb98 |
| I4-4 | Fixed. Market values older than 60 days (`MARKET_VALUE_MAX_AGE_DAYS`) are not used: the holding adds 0 W with the reason "market data too old"; company pages and `/portfolio` date the market value and analyst figures. | f56a0f3, 214e49b |

### 2. Look-through and target-mix figures

| ID | Outcome | Commits |
| --- | --- | --- |
| B4-1 | Fixed. A fund's weight outside the listed holdings (or a whole fund without holdings data) is "Not classified by area" and left out of the shares; without a fund price the issuer's mix and regions are still used. | d74eaa9, a4352cb |
| U4-2 | Fixed. Gaps and amounts to match show only once the user's own targets add up to 100%. | f8feac0 |
| D4-10 | Fixed. Over and under share one ink colour; the words carry the direction. | 929cce6 |
| U4-7 | Fixed. Steppers keep focus at 0% and 100% (`aria-disabled`); after a reset focus moves to the panel heading. | de5f046 |
| I4-5 | Fixed. A pipeline or storage sum with no holding that adds reads "No data" with the reason; a partial one says how many holdings it is from. | 5731ab5 |
| B4-4 | Fixed. The Alpha Vantage market value is kept unrounded; only the display rounds. | 779d997 |

### 3. Accounts, API and deployment safety

| ID | Outcome | Commits |
| --- | --- | --- |
| B4-2 | Fixed. With the database down mid-session, `/api/portfolio` and the account actions answer 503 "Could not reach your account", not 401. | e4cd1b2 |
| C4-1 | Fixed. 13 unit tests for `/api/portfolio`; `.github/workflows/ci.yml` runs lint, unit tests and Playwright with Postgres (not yet run on GitHub: nothing is pushed). | 13a1941 |
| B4-5 | Fixed. One start-up warning when a production ORIGIN is plain `http://` on a non-loopback host. | 151480d |
| B4-6 | Fixed. CSP (nonce scripts, `frame-ancestors 'none'`), `nosniff` and `Referrer-Policy: same-origin`; `tests/security.spec.ts` walks the pages for CSP violations and off-origin requests. | c498a09, 3201fb0 |
| B4-7 | Fixed. `.dockerignore` keeps `.env*`, `.cache`, `.claude` and `.rb-*` out (no Docker daemon here to build with). | 45d0e47 |
| C4-3 | Fixed. `engines` requires Node 22.21; the README says why. | ddb1f9a |
| U4-10 | Fixed. A public account with nothing saved reads "You will appear in the ranking as … once a portfolio is saved". | 94bddcc |
| U4-12 | Fixed. Without a database the menus offer neither sign-in nor the ranking; `/ranking` by URL shows only the not-set-up note and the disclaimer. | efb6f8d |

### 4. Portfolio editor and broker import

| ID | Outcome | Commits |
| --- | --- | --- |
| U4-1 | Fixed. A header naming share counts or prices but no value column imports nothing and says why. | 78a9b20 |
| U4-13 | Fixed. Separate messages for an empty file, a header-only file and a file that is not CSV. | f873b37 |
| B4-3 | Fixed. A ticker held twice in a stored copy is added up (capped), in both parsers; `seed:dev` no longer draws a ticker twice. | 897c25a |
| U4-3 | Fixed. Signed in, the demo portfolio is not offered, so it is never saved or ranked. | 0851a5a, 88ddc01 |
| U4-4 | Fixed. "Remove all" (44 px) under a list of two or more, with Undo. | fdbde52, 82b8c9b |
| U4-9 | Fixed. Confirmations keep cents; amount fields keep the decimal style typed. | cdca1d1, a5a79d4 |
| D4-16 | Fixed. The ECB rate's source mark stays on the rate's line. | d6eb85b |

### 5. Design: colour meaning, globe legend, navigation, sources page

| ID | Outcome | Commits |
| --- | --- | --- |
| D4-1 | Fixed. Countries without data are hatched; the legend has a No data key. | f77b8ba, 5bde045, d5d3bd3 |
| D4-2 | Fixed. Solar and wind in the home donut use the group colours. | eb80f10 |
| D4-3 | Fixed. Methods first on `/sources`, full width, with an index under the lede; examples in three cards on desktop. | b5de1af |
| D4-4 | Fixed. The nav lists pages only on one row; the phone header is 145 px (was 190); Pace and Supply and demand have an index under the home lede. | 7305b14 |
| D4-5 | Fixed. Sources are numbered by kind, so `/sources` reads 1 to 45 in order. | 3aecabf |
| D4-9 | Fixed. One neutral `.projection` style; the projections bar uses a sand ramp. | d7e6c49 |
| D4-14 | Fixed. A real minus sign; one precision per bar list. | a3e6184 |
| C4-2 | Fixed. Rates, measures and tick decimals through `format.ts`; the meta description is built from the data. | a3e6184, b2483eb, 5734760 |
| U4-8 | Fixed. The growth slider's `aria-valuetext` carries the verdict. | ae67967 |
| U4-14 | Fixed. Tab reaches the layers and the country panel before the map's sources. | 5258c42 |

### Final check

Run on the final commit of the round, `5734760`:

- Lint: ESLint 0 problems; svelte-check 981 files, 0 errors, 0 warnings.
- Unit tests: 688 passed in 44 files.
- Build: OK.
- Playwright, full suite with a Postgres database, desktop and Pixel 7: 473 passed, 13 skipped (viewport-only
  tests), 0 failed, 0 flaky.
- In the running app (desktop 1360x900 and Pixel 7): the price and wind-and-solar notes and the market-value date on
  `/portfolio`, the ranking title, the dated market value on `/companies/NEE`, the hatched no-data countries on the
  Demand layer, `/sources` numbered 1 to 45 in order with the methods first, the 145 px phone header and the
  security headers; no console errors. No regression found.

## For the owner

- **I4-1, units.** Should holdings store units (read the broker's quantity column, format `v: 3`) and be valued at the
  latest price, so owned watts change only when the user trades or a company reports? This changes the documented
  method (stake = amount / market value) and the saved format, and holdings on exchanges the provider does not
  cover (open) could then not be valued at all.
- **I4-2, enterprise value.** Should watts per euro divide by market value plus net debt instead of market value? It
  needs a sourced net-debt figure per company.
- **I4-3, hydro.** Should owned capacity count hydro (and geothermal, bioenergy) where the reports give it, so the
  figure matches the IRENA benchmark? It needs new sourced rows and changes every owner's figure.
- **I4-6, money-side view.** Should `/portfolio` get an Exposure panel (top companies direct and through funds, currency
  mix by listing), computed in the browser? It widens the product's scope.
- **C4-1, CI.** The repository is public, so GitHub Actions minutes are free and `.github/workflows/ci.yml` was
  added (pushes to `main` and pull requests). It has not run on GitHub yet, because nothing is pushed; if the
  repository is ever made private, its minutes are billed.
- Still open from earlier rounds and touched again: Alpha Vantage coverage (half the demo portfolio is 0 W with the
  real provider; 66% of the persona's money), I-10 (transition share counts all of mixed utilities), I-11 and I-12
  (`/companies` leads with analyst upside, no eco figure in the watchlist).

## Not fixed

- **U4-6** (add to portfolio from a company page): the proposed `/portfolio?add=TICKER` puts a holding intent in a URL,
  against "no portfolio data in URLs". Worth doing later without the URL (for example through `sessionStorage`).
- **U4-5** (watchlist order) and **U4-15** (country display names): low value this round; next round.
- **U4-11** (public-name error message) and **D4-15** (`/account` layout): low and cosmetic; next round.
- **D4-6** (check-your-inbox spacing and h1): low; next round.
- **D4-7, D4-8, D4-11, D4-12, D4-13**: low, cosmetic charts and empty states; skipped to keep the round small.
- None dropped as wrong: every high and medium finding checked against the code held.
