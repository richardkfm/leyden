# Design review, round 3 (final)

Date: 2026-12-06. Reviewer: design. HEAD `fe53128`, branch `ccr-51560fef-nfqa6n`.

## Verdict

**Clean: no high or medium findings.**

- All 9 round-2 findings are fixed. D2-7 is fixed with a small residual (D3-2).
- The automated audit passes on every screen at both viewports, with mock data and with Alpha Vantage:
  - type scale, weights and AA contrast;
  - overflow at 390, 412 and 1360 px;
  - 44 px targets;
  - focus rings;
  - console errors.
- The new parts look right:
  - basis tags on holding lines and company pages;
  - the split portfolio components;
  - the fund page layout;
  - the scatter labels;
  - the account notices.
- There are 4 new findings, all low.

## Method

**Servers:** a prebuilt copy `.rb-design` (identical to `build/`).

| Port | Setup |
| --- | --- |
| 4700 | `NODE_ENV=test`, database `design3_rev`, seeded with `npm run seed:dev` |
| 4701 | `MARKET_PROVIDER=alphavantage`, `ALPHAVANTAGE_DAILY_CALLS=0`, a copy of `tests/fixtures/alphavantage-cache.json` |
| 4702 | Same as 4701, but the cache copy adds made-up overviews and prices for NEE, BEP, ICLN, 600905 and AES |

Port 4702 was added because the fixture covers only FSLR and ENR. With the fixture alone, no holding line adds watts, so no basis tag could appear. **Figures in the `av2` screenshots are therefore made up**, like the fixture's.

**Browser:** Chromium at desktop 1360x900 and Pixel 7 (412x839), deviceScaleFactor 1, reduced motion. 390x844 was checked for overflow on 22 pages.

**Checks on each screen, the same as round 2:**
- computed size and weight of every HTML text node, and SVG text at its rendered size;
- WCAG contrast against the blended background;
- `scrollWidth`, and any element past the right edge;
- targets under 44 px;
- up to 70 Tab stops, with the ring's contrast;
- console errors;
- the bottoms of the main column and the sidebar on company and fund pages.

**Pages:**
- Mock (32 screens per viewport): home with no country, China and Germany chosen; /companies; VWS, ICLN, TAN, NEE, 1211, RWE and IBE; both error pages; /sources; /portfolio (empty, demo, import choice); /account and /portfolio notices (`?signedout`, `?deleted`); the full sign-in flow; the browser-copy offer; the different-copy offer and the Replace confirmation on /portfolio and /account; going public; /ranking signed out and signed in.
- Alpha Vantage, on both 4701 and 4702: /companies; IBE, FSLR, ICLN, TAN, VWS, NEE, BEP, 600905, 1211 and AES; the portfolio demo; /ranking.
- Port 4702 only: holdings with consolidated, pro rata and lower-bound figures (NEE, BEP, 600905, AES added to the demo).

### Audit results

| Check | Result |
| --- | --- |
| Type scale | No HTML text off the 12/14/16/20/28/title/48 scale. SVG text is 12 px (400/600) in every chart at 390, 412 and 1360 px, on 4700, 4701 and 4702 |
| Weights | 400 and 600 only |
| Contrast | No failure on any screen |
| Overflow | `scrollWidth` equals the viewport on every page at 390, 412 and 1360. Nothing sticks out past the right edge |
| Targets | Only the accepted exceptions: the skip link (shown on focus only), inline links, footnote marks, 20 px checkboxes inside 44 px labels, scatter circles (at least 24 px), and source titles (29 px) |
| Focus | Every Tab stop has a ring of 3:1 or more. Scatter links use the 3 px stroke, as accepted |
| Console | Only the expected 404 on the error pages |

## Screenshots

All are in `round3/design/`: 12 files, 1.3 MB, JPEG quality 70.

| File | Shows |
| --- | --- |
| `desktop-av2-fund-ICLN.jpg` | Fund page with a real provider: the holdings are in the main column |
| `pixel7-fund-ICLN.jpg` | Fund page on the phone |
| `desktop-av-VWS-no-price.jpg` | No price: the countries move to the main column; the disclosure sits under its row |
| `desktop-av2-BEP-basis.jpg` | Consolidated tag on a company page |
| `w390-av2-holding-lines-basis.jpg` | Pro rata and consolidated tags on holding lines at 390 px |
| `desktop-av2-portfolio-demo.jpg` | Portfolio with a real provider |
| `pixel7-portfolio-demo.jpg` | Phone order: the summary leads the list |
| `desktop-companies-scatter.jpg` | Scatter labels with names |
| `desktop-av2-scatter-china-label.jpg` | D3-1 |
| `desktop-ranking-signedin.jpg` | D3-3 |
| `pixel7-account-replace-confirm.jpg` | Replace confirmation in danger style |
| `desktop-portfolio-signedin-offer.jpg` | One dark button only |

## Round-2 findings

| ID | Sev. | Status | Evidence |
| --- | --- | --- | --- |
| D2-1 | Medium | **Fixed** | Holdings are in `.main` with a top-8 fold ("Show the 10 other holdings"). Without a price, the countries move to `.main` (`countriesInMain`). Sidebar bottom minus main bottom at 1360 px: ICLN with Alpha Vantage +25 px (was +1,530); VWS with Alpha Vantage -593 (main longer, sidebar holds one line); ICLN mock -247; VWS mock +457; NEE mock -7; FSLR with Alpha Vantage -219. No page leaves a large empty main column |
| D2-2 | Low | **Fixed** | Figures join number and unit with a no-break space ("1.25 kW", "311 Wh"). No holding line breaks inside a figure at 390 or 412 px. Only the fixed "0 W" strings in reason text use an ordinary space; they sit at the start of the line, so this does not matter |
| D2-3 | Low | **Fixed** | /account uses `AccountNotice`, so its notices match /portfolio: 14 px, 640 px measure |
| D2-4 | Low | **Fixed** | Import: the three buttons are plain `.btn`, and focus goes to the prompt text (`ImportBox.svelte:15,40`). The account Replace buttons are `.btn danger`, matching Delete |
| D2-5 | Low | **Fixed** | The disclosure follows the bar list, before the source note, and reads "Show the 31 other countries" |
| D2-6 | Low | **Fixed** | Fund panel: "Role and countries from Leyden's company list; regions from the issuer's country weights as of 3 Dec 2026." |
| D2-7 | Low | **Fixed, small residual** | Regions use list-aware `percents()`. With Alpha Vantage, China's bar is now 0.19 px (invisible), but it reads "0.0%" for a share of 0.035% (D3-2) |
| D2-8 | Low | **Fixed** | Labels use names ("Adani", "NTPC", "EDP", "Enel"). 4 labels on desktop, 2 on phones, with collision skipping and a dark halo. X ticks are at least 48 px apart. One naming residual: D3-1 |
| D2-9 | Low | **Fixed** | With the offer showing, "Load demo portfolio" is a plain `.btn` in the holdings column |

## New findings

### D3-1 · Low · Scatter: China Three Gorges is labelled "China"

- **Evidence:** `tagOf` keeps the first word of names longer than 11 characters, so "China Three Gorges Renewables" becomes **"China"**. With a real provider, 600905 (Shanghai, covered by Alpha Vantage) is among the largest circles and gets a label (`desktop-av2-scatter-china-label.jpg`). On a page with a "Country where companies are active" filter, "China" reads as a country.
- **Location:** `src/lib/components/Scatter.svelte:41`.
- **Fix:** give companies an optional short name, e.g. a `short_name` column in `data/companies.csv` ("Three Gorges"), and fall back to `tagOf`. Alternatively, skip a first word that matches a country name and use the next one.

### D3-2 · Low · "0.0%" for a share above zero

- **Evidence:** with Alpha Vantage and the demo, "Where your money builds" reads "China 0.0%, United States 10.0%, European Union 9.4%, India 0.0%, …". China is 0.035% and India 0.005%. The bars are now invisible, so nothing contradicts the text. But a nonzero share reads as zero, and the one-decimal precision spreads to every row.
- **Location:** `src/lib/format.ts:78-81` (`percents`).
- **Fix:** in `percents`, print "<0.1%" for 0 < s < 0.0005, or "<1%" for 0 < s < 0.005 while keeping whole numbers for the rest of the list. Either way, no nonzero share shows as zero.

### D3-3 · Low · /ranking: the explanation now runs 5 lines at 1,152 px

- **Evidence:** the paragraph that says what the ranking measures grew with the basis and no-market-value sentences. It is 14 px muted text at 1,152 px wide, about 165 characters a line (`desktop-ranking-signedin.jpg`). /portfolio and /account cap such text at 640 px.
- **Location:** `src/routes/ranking/+page.svelte:38` (`p.meta` with `data-testid="ranking-measure"`).
- **Fix:** give it `max-width: 720px` (or `70ch`). Optionally, move the basis sentence into its own short paragraph.

### D3-4 · Low · Phone /portfolio: the mock label is about 1,800 px below the first mock figures

- **Evidence:** on phones the summary line ("1.25 kW owned · 3.31 kW shipped a year · 61% in the transition") and the per-holding watts now come first. `MockBanner` sits inside `LookThroughPanel`, after the big look-through figure, at y ≈ 2,050 on a Pixel 7. The first 2.5 screens show mock-derived watts with no mock label. Desktop is unaffected: the banner sits beside the list. This is not a breach (the page carries the label), but the label is far from the figures it qualifies.
- **Location:** `src/lib/components/portfolio/HoldingsEditor.svelte:131`; `src/lib/components/portfolio/LookThroughPanel.svelte:56`; the `order: -1` rule in `src/routes/portfolio/+page.svelte:267`.
- **Fix:** when `market.capacityMock`, add a one-line mock note under the summary line on phones ("Demo market data: these watts are generated, not real"). Or render `MockBanner` above the page columns on /portfolio, as /companies and /ranking do.

## Not counted

- "By area, holdings Leyden lists" on a sourced fund page adds up to about 30%, not 100%. The bars are shares of the whole fund, and the heading says so. Unchanged and correct.
- Scatter labels outside a small circle are white with a dark halo on paper. They read well at 12 px.
- On company pages a long basis tag ("consolidated, includes partners' shares") widens its fact cell, so the facts row is unevenly spaced. It wraps cleanly at every width.

## Hard constraints and open items

- No finding weakens a hard constraint.
- The disclaimer is present on /companies, every company page, /portfolio and /ranking. `MockBanner` shows wherever mock data is shown and is absent with Alpha Vantage.
- Basis tags appear on holding lines and company pages, as decided. They are absent with the mock provider (`figures` is empty), so mock numbers never carry a sourced tag.
