# Design review, round 2

Date: 2026-12-05. Reviewer: design. HEAD `66aece1`, branch `ccr-51560fef-nfqa6n`.

## Verdict

**Not yet clean: one medium finding is left (D2-1).** All 17 round-1 findings are fixed. The automated audit (type scale, weights, contrast, overflow, targets, focus) passes on every screen, both viewports, with mock and with Alpha Vantage data. There are 9 new findings: 1 medium and 8 low. The medium one is the long sidebar on company and fund pages. With a real provider, a fund page leaves about 1,530 px of empty main column.

## Method

- **Servers:** a prebuilt copy (`.rb-design`).
  - Port 4700: `NODE_ENV=test`, database `design2_rev`, seeded with `npm run seed:dev` (24 accounts).
  - Port 4701: `MARKET_PROVIDER=alphavantage`, `ALPHAVANTAGE_DAILY_CALLS=0`, and a copy of `tests/fixtures/alphavantage-cache.json`.
- **Browser:** Chromium (Playwright) at desktop 1360x900 and Pixel 7 (412x839), deviceScaleFactor 1, `reducedMotion: 'reduce'`. Overflow was also checked at 390x844 on 15 pages.
- **Checks on every screen**, the same as round 1:
  - computed font size and weight of every HTML text node;
  - WCAG contrast of every text node against its blended background;
  - `scrollWidth`, and any element past the right edge;
  - interactive elements under 44 px;
  - up to 60 Tab stops, with the ring's colour and contrast;
  - console errors.
- **SVG text** was measured at its rendered size, after viewBox scaling.
- **Layout:** column bottoms measured with `getBoundingClientRect`.
- **Flows driven:**
  - signed out with the demo portfolio, then sign in through `/auth/test-link`;
  - the "This browser has its own portfolio" offer, saving it, then making the account differ, so the different-copy notice and the Replace confirmation appear on /portfolio and /account;
  - going public;
  - a 0 W account, to produce the rank gap marker;
  - a broker CSV import over a non-empty list (Replace / Add to them / Cancel);
  - the `?signedout`, `?signedout=all` and `?deleted` notices.

### Audit results (52 screens with mock data, 16 with Alpha Vantage)

| Check | Result |
| --- | --- |
| Type scale | No HTML text off the 12/14/16/20/28/title/48 scale. SVG text renders at 12 px in the scenario chart, scatter, price chart and bars at every width (390, 412, 1360) |
| Weights | 400 and 600 only |
| Contrast | No text below AA, on any screen, including the hero source note (D-1) |
| Overflow | `scrollWidth` equals the viewport at 390, 412 and 1360. Nothing sticks out past the right edge |
| Targets | Everything is at least 44 px except the round-1 exceptions: the skip link (shown on focus only), inline links, footnote marks, 20 px checkboxes inside 44 px labels, and scatter circles (each at least 24 px, backed up by the watchlist). Source titles on /sources are now 29 px tall (D-14) |
| Focus | Every Tab stop shows a ring of 3:1 or more. Scatter links show a 3 px navy stroke on the circle instead, as in round 1 |
| Console | Only the expected 404 on error pages |

## Screenshots

All are in [round-2/design/](design/): JPEG quality 70, 39 files, 3.9 MB. Some full-page shots are cropped to the part that matters.

| View | Desktop | Pixel 7 |
| --- | --- | --- |
| Home | [home](design/desktop-home.jpg) | [first screen](design/pixel7-home-first.jpg), [hero and pace](design/pixel7-home.jpg) |
| /companies, mock and Alpha Vantage | [mock](design/desktop-companies.jpg), [Alpha Vantage](design/desktop-av-companies.jpg) | [mock](design/pixel7-companies.jpg) |
| Company pages | [VWS](design/desktop-companies-VWS.jpg), [VWS other countries open](design/desktop-companies-VWS-details.jpg), [AV IBE](design/desktop-av-IBE.jpg), [AV FSLR](design/desktop-av-FSLR.jpg), [AV ICLN](design/desktop-av-ICLN.jpg) | [VWS other countries open](design/pixel7-companies-VWS-details.jpg), [AV IBE](design/pixel7-av-IBE.jpg) |
| Error page | [unknown ticker](design/desktop-error-companies-XXXX.jpg), [unknown URL](design/desktop-error-nope.jpg) | [unknown ticker](design/pixel7-error-companies-XXXX.jpg), [unknown URL](design/pixel7-error-nope.jpg) |
| /sources and methods | [sources](design/desktop-sources.jpg) | [sources](design/pixel7-sources.jpg), [#methods-lookthrough](design/pixel7-sources-methods.jpg) |
| /portfolio empty | [empty](design/desktop-portfolio-empty.jpg) | [first screen](design/pixel7-portfolio-empty-first.jpg) |
| /portfolio demo, mock and Alpha Vantage | [mock](design/desktop-portfolio-demo.jpg), [Alpha Vantage](design/desktop-av-portfolio-demo.jpg) | [mock](design/pixel7-portfolio-demo.jpg) |
| Import: Replace or Add | [import choice](design/desktop-portfolio-import-choice.jpg) | [import choice](design/pixel7-portfolio-import-choice.jpg) |
| Account notices | [signed out](design/desktop-account-notice-signedout.jpg), [deleted](design/desktop-account-notice-deleted.jpg) | [signed out](design/pixel7-account-notice-signedout.jpg), [deleted](design/pixel7-account-notice-deleted.jpg) |
| Browser-copy offer and Replace confirmation | [offer on /portfolio](design/desktop-portfolio-signedin-offer.jpg), [different copy](design/desktop-portfolio-different-offer.jpg), [confirm on /portfolio](design/desktop-portfolio-replace-confirm.jpg), [confirm on /account](design/desktop-account-replace-confirm.jpg) | [offer on /portfolio](design/pixel7-portfolio-signedin-offer.jpg), [confirm on /portfolio](design/pixel7-portfolio-replace-confirm.jpg) |
| /ranking | [signed in](design/desktop-ranking-signedin.jpg), [gap marker](design/desktop-ranking-gap.jpg) | |

## Round-1 findings

| ID | Sev. | Status | Evidence |
| --- | --- | --- | --- |
| D-1 | High | **Fixed** | The hero companies source note passes AA. The contrast audit finds no failure on any home screen, with China, Germany or no country chosen |
| D-2 | Medium | **Fixed** | `src/routes/+error.svelte`: kicker "Error 404", serif title, message as lede, `.btn` ways back. "All companies" is the first and dark button for an unknown ticker. Tab ring present |
| D-3 | Medium | **Fixed** | IBE with Alpha Vantage reads "No sourced capacity figures for this company yet: Leyden quotes only the company's own reports…". "Source: ." is gone |
| D-4 | Medium | **Fixed** | The chips now sit under the globe (`'head visual' 'controls visual' 'controls chips'`). On desktop the left column ends at y=1032 and the chips at y=1228, 196 px apart (was 490). The hero is 1,078 px tall (was 1,171). "11 more companies" folds the rest away |
| D-5 | Medium | **Fixed**, with a residual (D2-1, D2-5) | More than 8 countries fold into a `<details>` ("31 other countries", 44 px summary). The VWS sidebar ends 449 px below the main column (was about 900). Fund pages are still very uneven, most with a real provider (D2-1) |
| D-6 | Medium | **Fixed** | Empty /portfolio shows one sentence and "Load demo portfolio" in place of the zeros. HorizonSplit is hidden while the list is empty. On the phone the demo button is on the first screen, and the holdings come first once the list has rows |
| D-7 | Medium | **Fixed** | "No data" in company facts is 14 px sans in muted colour |
| D-8 | Medium | **Fixed** | `niceCeil` steps 1, 1.5, 2, 2.5, 3, 4, 5, 7.5 and 10. The top value of 389 W gives an axis to 400 W, with no "+" |
| D-9 | Low | **Fixed** | On the phone the globe follows the headline and lede on the first screen. The layer buttons, legend and country panel come after it |
| D-10 | Low | **Fixed** | A "…" row appears between rank 10 and the viewer's rank 13 ([gap marker](design/desktop-ranking-gap.jpg)) |
| D-11 | Low | **Fixed** | Capacities under 1 GW show in MW ("Vestas 32 MW shipped a year", "992 MW"). Fund weights use one precision per list ("7.5%, 7.2%, … 0.2%") |
| D-12 | Low | **Fixed** | "Market value, USD" |
| D-13 | Low | **Fixed** | The home link is 158x77 px, the wordmark's size, no longer the full row |
| D-14 | Low | **Fixed** | Sources are grouped (Datasets, Company reports, Fund holdings, Market data). Titles are not underlined, "Published 2026" sits in the meta line, and title links are 29 px tall |
| D-15 | Low | **Fixed** | The donut's centre labels are HTML (`.centre`) on the type scale |
| D-16 | Low | **Fixed** | "mean DKK 539.75 (line) · … (band from low to high) · ring = price now"; FSLR reads "Mean $260.00 (line) · ring = price now" |
| D-17 | Low | **Fixed** | The scatter uses a square-root x scale, labels the 4 largest circles, and says "Shows 36 of 36 companies" (Alpha Vantage: "Shows 1 of 36 companies: the rest have no analyst target or market value, …") |

## New findings

### D2-1 · Medium · Company and fund pages, desktop: the sidebar runs far below the main column, worst for funds with a real provider

- **Evidence:** bottoms of the main column and the sidebar at 1360 px:

  | Page | Main column ends | Sidebar ends | Empty main column |
  | --- | --- | --- | --- |
  | ICLN, mock | y=922 | y=1,551 | ≈630 px |
  | ICLN, Alpha Vantage | y=455 | y=1,983 | ≈1,530 px |
  | VWS, mock | y=991 | y=1,440 | ≈450 px |
  | VWS, Alpha Vantage | y=550 | y=1,013 | ≈460 px |

  On the real-provider fund page the main column holds one sentence ("No price data yet…") and a rule. The 18 look-through holdings, the area and region bars and the countries all sit in the 400 px sidebar. See [desktop-av-ICLN](design/desktop-av-ICLN.jpg). With a real provider this is the normal case, not an edge case.
- **Cause:** `src/routes/companies/[ticker]/+page.svelte:145-176`. For funds, everything the page is about (holdings, by area, by region, fund source) goes into `<aside class="side">`, while `.main` (`:105`) only has the price chart and facts.
- **Fix:**
  - For `co.group === 'fund'`: render the "Look-through holdings" list and the fund source note in `.main`, under the price chart and facts. Keep "By area" and "By region" in the side.
  - Alternatively, show the top 8 holdings and fold the rest into a `<details>`, as D-5 did for countries.
  - For companies: when there is no price series (`!s`), put "Countries active" (the bars) in `.main` under the facts, where the space is.

### D2-2 · Low · Holding lines and other figures break between the number and its unit

- **Evidence:** on the phone, NextEra's line wraps as "… 847 W pipeline · 41 / Wh storage a year". Ørsted: "22 / Wh storage a year". On desktop, ICLN's line wraps as "1.05 / kW pipeline". See [pixel7-portfolio-demo](design/pixel7-portfolio-demo.jpg).
- **Cause:** `scaled()` in `src/lib/format.ts:46,51` and `capacity()` at `:69-71` join the value and unit with an ordinary space. `holdingLine()` in `src/lib/domain/lookthrough.ts:241-247` joins the parts with " · ".
- **Fix:** use a no-break space (` `) between the number and the unit in `scaled()` and `capacity()`. That fixes every figure on the site at once. Update the unit tests that compare strings.

### D2-3 · Low · /account notices: plain body text at full width, unlike the same notice on /portfolio

- **Evidence:**
  - On /account, "Signed out. This browser shows its own portfolio again…" is 16 px ink text, 1,089 px wide on desktop, with no notice styling. It reads like part of the sign-in copy.
  - On /portfolio the same message (from `AccountNotice`) is 14 px with a 640 px measure.
  - "Your account and all its data have been deleted." likewise sits unstyled above "Sign in or create an account".
  - See [desktop-account-notice-signedout](design/desktop-account-notice-signedout.jpg).
- **Cause:** `src/routes/account/+page.svelte:83-90`, plain `<p role="status">` elements in a `.page` without the `section > * { max-width: 640px }` rule.
- **Fix:** give these three paragraphs one shared notice style, e.g. `max-width: 640px; font-size: var(--t-sm); padding: 8px 12px; border-left: 3px solid var(--navy)`. Use the same class as `AccountNotice`'s `.note`, so both pages look the same.

### D2-4 · Low · Replace prompts: the destructive choice is the dark default and gets focus

- **Evidence:**
  - In the import prompt ("Replace your 7 holdings with the 2 holdings in this file, or add them to your list?"), "Replace" is `.btn dark` and receives focus as the prompt opens, so pressing Enter replaces the list. See [desktop-portfolio-import-choice](design/desktop-portfolio-import-choice.jpg).
  - The two account Replace confirmations also use `.btn dark`.
  - Elsewhere the site marks destructive actions with `.btn danger` ("Delete my account and all data").
  - Undo exists for the import, so the damage is recoverable there. It is not recoverable for the account copy ("The account's current portfolio is not kept").
- **Cause:**
  - `src/lib/components/portfolio/HoldingsEditor.svelte:91` (focuses the first button) and `:254`;
  - `src/lib/components/AccountNotice.svelte:65`;
  - `src/routes/account/+page.svelte:197`.
- **Fix:**
  - Import: move focus to the prompt text (`tabindex="-1"`) or to "Add to them", and make Replace a plain `.btn`.
  - Account confirmations: use `.btn danger` for "Replace", so the visual language matches Delete.

### D2-5 · Low · Company page: the "31 other countries" disclosure is separated from its row

- **Evidence:** the bar list ends with "31 other countries 4.7 GW". Then comes the 12 px source note. Only then comes the summary "▸ 31 other countries", which repeats the row's label. See [desktop-companies-VWS](design/desktop-companies-VWS.jpg).
- **Cause:** `src/routes/companies/[ticker]/+page.svelte:190-219`. The `<details>` is rendered after the `{#each data.splits}` block, which ends with its `SourceNote`.
- **Fix:** render the `<details>` straight after the `BarList`, before the `SourceNote`, and word the summary as an action: "Show the 31 other countries".

### D2-6 · Low · Fund page: the panel's source note speaks of a company's annual report and analyst figures

- **Evidence:** ICLN's sidebar ends with "Role and countries from the company's annual report; analyst figures from the market data provider". A fund has neither, and the page itself says "Funds have no analyst ratings". See [desktop-av-ICLN](design/desktop-av-ICLN.jpg).
- **Cause:** `src/routes/companies/[ticker]/+page.svelte:225`, one `lead` for every group.
- **Fix:** for funds, use e.g. "Role and countries from Leyden's company list; price and market value from the market data provider."

### D2-7 · Low · "Where your money builds": "0%" next to a visible bar

- **Evidence:** with Alpha Vantage and the demo, China reads "0%" while its bar draws a sliver (width 0.05%). See [desktop-av-portfolio-demo](design/desktop-av-portfolio-demo.jpg).
- **Cause:** `src/lib/components/portfolio/RegionBars.svelte:18` uses `share()`, not the list-aware `percents()` that the fund page uses.
- **Fix:** show "<1%" for shares above 0 and below 0.5%, or format the list with `percents()`.

### D2-8 · Low · Scatter labels: ticker codes, and overlap on phones

- **Evidence:**
  - The labels read "ADANIGREEN", "NTPCGREEN", "BYD" and "LG". The watchlist next to them uses names.
  - "NTPCGREEN" spans three neighbouring circles on desktop.
  - On the phone the labels stay 12 px while the circles shrink, so they cover more of the cluster. See [pixel7-companies](design/pixel7-companies.jpg).
  - With Alpha Vantage the last two x ticks, "50" and "60", sit close together.
- **Cause:** `src/lib/components/Scatter.svelte:40` (`tag` uses the key when it has letters) and `:67-68`.
- **Fix:**
  - Label with the first word of the name ("Adani", "NTPC", "BYD", "LG").
  - Below 480 px, label only the 2 largest.
  - Drop the domain-end tick when it is closer than about 40 px to the previous one.

### D2-9 · Low · /portfolio, signed in with a browser copy: two competing dark buttons

- **Evidence:** while the "This browser has its own portfolio" offer shows its dark "Save this browser's portfolio to account …", the empty state just below shows a second dark button, "Load demo portfolio". See [desktop-portfolio-signedin-offer](design/desktop-portfolio-signedin-offer.jpg).
- **Cause:** `src/lib/components/portfolio/LookThroughPanel.svelte:37` renders its empty-state CTA regardless of the account offer.
- **Fix:** while an offer is shown, render "Load demo portfolio" as a plain `.btn`, or hide it.

## Not counted

- Source numbers jump within groups on /sources (Company reports go from [20] to [23]), because grouping keeps the global `#src-n` numbering, as the round-1 fix asked. Expected.
- The scatter's links have `outline: none` and show focus as a 3 px navy stroke on the circle. This is unchanged and accepted in round 1.
- With Alpha Vantage, the whole demo portfolio adds 0 W, because the fixture covers only FSLR and ENR. A rust note explains it and each holding states its reason. That is the data, not the design.
- The hero still takes about 1.2 screens on desktop before Pace starts. Acceptable now that the columns are balanced.

## Hard constraints and open items

No finding weakens a hard constraint. The disclaimer is present on /companies, every company page, /portfolio and /ranking. MockBanner shows wherever mock market data is shown and is absent with Alpha Vantage. D2-1 and D2-6 touch how real-provider "No data" pages look, an open item, but change presentation only.
