# Design review, round 4

Date: 2026-12-10. Reviewer: design (senior product designer). HEAD `a88401b`, branch `claude/nifty-curie-bo2bki`.

## Verdict

**No high findings. Four medium, twelve low.**

- The four round-3 findings (D3-1 to D3-4) are fixed. No regression found.
- The automated audit passes again on all 54 screens (27 per viewport):
  - type scale and weights (400 and 600 only);
  - no horizontal overflow at 1360 and 412 px;
  - no console errors (only the expected 404s on the error pages).
- This round looks past the rule checks, at the craft a professional would expect. The main gaps:
  - **the globe legend**: no "No data" key, and on the Demand layer no-data countries look like the lowest values;
  - **colour meaning**: solar is navy on the home page and ochre everywhere else;
  - **the methods** sit in a narrow grey sidebar on /sources, seven screens down on phones;
  - **the phone header** takes 23% of every first screen.
- Most fixes are a few lines of CSS or a colour constant.

## Method

| Port | Setup |
| --- | --- |
| 4830 | `build/`, `NODE_ENV=test`, database `des4_rev`, seeded with `npm run seed:dev` (24 accounts, 20 public) |
| 4831 | `MARKET_PROVIDER=alphavantage`, `ALPHAVANTAGE_DAILY_CALLS=0`, a copy of `tests/fixtures/alphavantage-cache.json`. **The fixture's figures are made up**; it covers FSLR, ENR and BEP only |

**Browser:** Chromium, desktop 1360x900 at deviceScaleFactor 1, and Pixel 7 (412x839). Reduced motion.

**Screens, both viewports:**
- home, plus `?country=276`;
- /companies, NEE, VWS, the ICLN fund page;
- /portfolio empty and with the demo;
- /account signed out, signed in, and public;
- /ranking signed out and signed in;
- sign-in sent and confirm;
- /sources;
- two 404s.

With Alpha Vantage: /companies, FSLR, ICLN, IBE and the portfolio demo. Extra screens:
- the Demand layer with Kenya chosen;
- the target mix with the user's own targets.

**Checks:**
- computed font size and weight of every visible HTML text node;
- `scrollWidth`;
- console errors;
- WCAG contrast, measured where in doubt;
- reading of the code behind each finding.

## Findings

| ID | Sev. | Where | Summary | Kind |
| --- | --- | --- | --- | --- |
| D4-1 | Medium | `/` globe, both viewports; `src/lib/domain/lenses.ts:18-30`, `src/routes/+page.svelte:182-190` | No "No data" key in the legend. The no-data fill has the same luminance as the lowest Built colour (1.00:1). On Demand, about half the map is no-data grey next to dark purple | clear fix |
| D4-2 | Medium | `/` home donut vs every other chart; `src/lib/components/MixSection.svelte:22` | Solar is navy in the home donut, but ochre in the scatter, fund bars, mix and ranking. Navy means "Builders and owners" everywhere else | clear fix |
| D4-3 | Medium | `/sources`, both viewports; `src/routes/sources/+page.svelte:73,172,220` | Methods sit in a 368 px sidebar in 14 px grey text, 1,704 px tall. On a phone they start at y = 6,093 of 8,500, after all 45 sources | clear fix |
| D4-4 | Medium | Every page, phone; `src/routes/+layout.svelte:14-20,172-210` | The header is 190 of 839 px (23%) on every first screen. The nav wraps to two centred rows and mixes three home-page anchors with three pages | clear fix |
| D4-5 | Low | `/sources`; same file, the source groups | Source numbers run 1–20, 23–44, then 21, 22, 45. A reader looking for [21] finds it far below [44] | clear fix |
| D4-6 | Low | Sign-in "check your inbox", both viewports; `src/routes/auth/request/+page.svelte:19-23` | Three paragraphs in three styles with no space between them. The one rule users miss ("this browser only") has no emphasis | clear fix |
| D4-7 | Low | Company and fund price charts; `src/lib/components/PriceChart.svelte:16,25-26,69` | Area fill under a y axis that starts near the low (e.g. $93), which suggests a zero baseline. The middle x tick is an arbitrary date ("10 Jun 2026") | clear fix |
| D4-8 | Low | `/ranking`, both viewports; `src/routes/ranking/+page.svelte:87-92`, `palette.ts` `PRIVATE_MIX_COLOR` | The histogram has no counts and no baseline. "Mix kept private" is a solid grey bar that reads as data. On a phone, 13 lines of grey text come before the chart | clear fix |
| D4-9 | Low | `/portfolio` holding lines and projections panel; `src/routes/portfolio/+page.svelte:86-92`, `HorizonSplit.svelte:11-14` | Upside labels are navy (the link colour, without an underline) and "Neither" is grey. Elsewhere all labels are ink 600. The darkest bar segment goes to "Analyst target ≥15%" | clear fix |
| D4-10 | Low | `/portfolio` target mix with own targets; `TargetMixPanel.svelte:125-135` | Over target is amber (`#9a5b00`, hard-coded), under is navy, on target is green. Being off target in either direction is signalled unevenly | clear fix |
| D4-11 | Low | `/portfolio` empty, phone ≈ 500 px; `TargetMixPanel.svelte:62-70` | With no holdings, the mix shows five empty tracks with live − / + steppers. "Where your money builds" next to it collapses to one line | clear fix |
| D4-12 | Low | `/` country panel, both viewports; `src/routes/+page.svelte:228-230` | "11 more companies" is styled exactly like a company chip, with no disclosure marker. Company pages use "Show the 31 other countries" with a marker | clear fix |
| D4-13 | Low | `/` #pace and #mix; `ScenarioChart.svelte:78`, `MixSection.svelte:44` | The scenario chart has no title: the instruction "Hover the chart…" sits where the title goes. In "The race against demand", "of which wind and solar" has the same colour and indent as its total | clear fix |
| D4-14 | Low | `/` and /companies; `src/lib/format.ts:31-34`, `src/lib/domain/lenses.ts:66` | Negatives use a hyphen ("-12.3%", "-0.3% a year") instead of a minus sign. "Who added" mixes "440 GW" with "46.0 GW", "40.0 GW" and "97.0 GW" in one list | clear fix |
| D4-15 | Low | `/account` signed in, both viewports; `src/routes/account/+page.svelte:82-90` | Two sign-out buttons take the prime spot under the title. Every section has both a kicker and an h2 saying nearly the same thing ("Your name" / "Public name") | clear fix |
| D4-16 | Low | `/portfolio` desktop; `HoldingsEditor.svelte:124-126,199-200` | The right-aligned ECB note breaks before its footnote mark, leaving "[5]" alone on a line | clear fix |

## D4-1 · Medium · Globe legend: no "No data" key, and no-data countries look like the lowest values

**What I saw**
- The legend is a gradient with two end labels. Nothing shows the colour of a country without data.
- The no-data fill `#2B3A4A` has the same luminance as the Built and Added low colour `rgb(36,58,84)`: **1.00:1**.
- On **Built**, a country with no IRENA row looks exactly like one with 100 MW or less.
- On **Demand**:
  - Ember covers 94 countries, so about half the map is no-data grey (`desktop-home-demand-nodata.jpg`: most of Africa);
  - the grey sits next to the purple low end (`#3A2A50`) at 1.11:1. A reader cannot tell "no data" from "demand fell".
- The panel says no-data layers show "No data". The map itself never says which countries have none.

**Steps**
1. Open `/?layer=demand&country=404`.
2. Compare Kenya's neighbours (no data) with countries at the low end.

**Why it matters**
- A choropleth's first job is to separate "low" from "unknown".
- The project rule "a value that is not sourced is absent" only works if absence is visible.

**Fix**
1. Give no-data a fill that cannot be read as a value:
   - a light hatch (a `CanvasPattern` of 1 px diagonal lines in `--night-rule` on `--night`);
   - or a fill clearly lighter than the low end and desaturated, e.g. `#3B4654`, plus a hatch.
2. Add a swatch after the ramp in `+page.svelte:186`: `<span class="sw nodata"></span>No data`, using the same pattern.
3. Show the swatch only when at least one visible country has no data.

## D4-2 · Medium · Solar is navy on the home page and ochre everywhere else

**What I saw**
- `MixSection.svelte:22`: `MIX_COLORS = { solar: C.navy, hydro: C.blue, wind: C.teal, other: C.pale }`.
- Everywhere else, `GROUP_COLORS` holds: solar `#B86E00` (ochre), wind `#2A7F8E`, builders and owners `#12324F` (navy). That covers the scatter, the fund page's "By area", the portfolio mix and the ranking mix bars.
- So "Solar" in the home donut has the colour that means "Builders and owners" on every other page. Compare `desktop-home-charts.jpg` with `desktop-fund-ICLN.jpg`.
- Wind is teal in both places, which makes the solar mismatch stand out more.

**Why it matters**
- A user going from the home page to a fund page or their portfolio learns one colour for solar and then has to unlearn it.
- Consistent category colour is what makes a set of charts read as one system.

**Fix**
- In `MixSection.svelte:22`, set `solar: GROUP_COLORS.sol` and `wind: GROUP_COLORS.win`. Keep `hydro: C.blue` and `other: C.pale`.
- Ochre on paper is 3.82:1, above the 3:1 needed for graphics.
- Navy stays free to mean "builders and owners" (and the world total in the "Who added" bar).

## D4-3 · Medium · /sources: the methods are a grey sidebar, and seven screens down on phones

**What I saw**
- `/sources` is a 2fr/1fr grid. The **Methods** column, including the worked look-through examples the investor reviews asked for, is:
  - 368 px wide, about 45 characters a line;
  - 14 px `--muted` text;
  - **1,704 px tall** next to the source list (`desktop-sources.jpg`).
- On a Pixel 7 the methods start at **y = 6,093 of 8,500**, after all 45 citations.
- The page title is "Where the numbers come from", yet *how* they are worked out is set as secondary text.

**Why it matters**
- For this audience the methods are the trust argument, and the list of 45 citations is reference material.
- The hierarchy is the wrong way round. Long reading in 14 px grey at a 45-character measure is tiring.

**Fix**
- Make Methods its own full-width section before the source list:
  - `grid-template-columns: minmax(0, 1fr)` for `.cols`, with `.methods` first;
  - or a separate `<section>` above it;
  - set it at `font-size: var(--t-md); color: var(--ink-2); max-width: 68ch`.
- Turn the worked examples (An owner, A maker, A fund) into a three-column row of cards on desktop, using `.rule` and a `.kicker` each.
- Add a short in-page index under the lede: "Methods · Datasets · Company reports · Fund holdings · Market data".

## D4-4 · Medium · Phones: the header takes 23% of every first screen

**What I saw**
- On a Pixel 7 the header (strip, wordmark, nav) is **190 px of 839** on every page (`pixel7-header-first-screen.jpg`).
- The six nav items wrap to two centred rows: "World · Your portfolio · Pace · Ranking", then "Supply and demand · Companies".
- Three items are anchors on the home page (`/#map`, `/#pace`, `/#mix`). Three are pages.
- From /portfolio, "Pace" leaves the page for a section of another page. Only page links can show the current-page underline.

**Why it matters**
- On phones the first screen is the most valuable space. A quarter of it is chrome on every page.
- Mixing section anchors with pages blurs where the user is.

**Fix**
- Primary nav, pages only: `World` (home) · `Companies` · `Your portfolio` · `Ranking` · `Sources`. That is 5 items, which fit one row at 412 px with `gap: 0 16px` at 14 px.
- Move "Pace" and "Supply and demand" into a small in-page index on the home page under the hero. The footer already lists them.
- If all six stay: under 480 px use `flex-wrap: nowrap; overflow-x: auto; justify-content: flex-start; scrollbar-width: none`, with a right-edge fade (`mask-image: linear-gradient(90deg, #000 85%, transparent)`). This gives one 44 px row.
- Either way the header drops to about 145 px.

## D4-5 · Low · /sources: numbers out of order

**What I saw:** the numbers read 1–20, 23–44 (Company reports), then 21, 22 (Fund holdings), then 45. The grouping (D-14 fix) kept the global `#src-n` numbers, which are assigned in the order sources were added.

**Why it matters:**
- A reader following "[21]" from the ICLN page scans down a numbered list and passes 44 before finding 21.
- The numbering looks like a mistake.

**Fix:**
- Number by display order: assign `n` after grouping, in `sources.ts`, so `sourceNumber` follows the groups.
- Footnote marks are computed, so they follow.
- If stable numbers matter more, drop the visible numbers in the list and keep the anchors.

## D4-6 · Low · "Check your inbox": three blocks with no space between them

**What I saw**
- After "Email me a sign-in link", the page shows three paragraphs:
  - a 20 px serif lede;
  - 16 px ink;
  - 14 px grey.
- They are stacked with **0 px between them** (`desktop-signin-sent.jpg`, `pixel7-signin-sent.jpg`).
- The page's `gap: 16px` applies to `.page`'s children. The three paragraphs sit inside one `<div role="status">`, so they get no gap.
- The middle line, "Open the link in this browser, on this device", is the instruction users most often miss. It is plain body text between two louder or quieter lines.
- The h1 still says "Sign in or create an account".

**Fix**
1. Space the paragraphs: `[data-testid='check-inbox'] { display: flex; flex-direction: column; gap: 12px; }`.
2. Make the browser rule stand out: `font-weight: 600`, or a `.note` box (`border-left: 3px solid var(--navy); padding: 8px 12px; background: var(--mark)`).
3. Change the h1 to "Check your inbox" once `form.sent` is set, and make the lede start "We sent a link to …".

## D4-7 · Low · Price charts: area fill on a cut-off axis, arbitrary middle date

**What I saw**
- `PriceChart.svelte` fits the y domain to the data (`lo * 0.97` to `hi * 1.03`), then fills the area down to the plot bottom.
- For NEE the fill starts at about $93 under ticks of $100–$120 (`desktop-company-NEE-price.jpg`). A filled area reads as "amount from zero", so the 1-year move looks larger than it is.
- The x ticks are first, middle and last data point ("15 Dec 2025 · 10 Jun 2026 · 3 Dec 2026"). The middle one is an arbitrary date.

**Fix**
- Drop the area (`PriceChart.svelte:69`) and keep the 2 px line. Or keep a very light fill only with a domain from 0, which would flatten the line, so dropping it is better.
- For x ticks, use calendar boundaries: the first of each quarter for 1Y ("Jan 2026, Apr, Jul, Oct"), months for 6M, years for 5Y. Keep the end labels.

## D4-8 · Low · /ranking: a histogram without counts, and private mixes that look like data

**What I saw** (`desktop-ranking.jpg`, `pixel7-ranking-top.jpg`)
- The histogram has bars and x ticks, but:
  - no counts, no y axis, no baseline;
  - the tall bar at 0 W could be 5 portfolios or 50.
- In the table, 4 of 10 rows have a solid `#ABABAB` bar at full width for "Mix kept private". It is as heavy as the real mix bars, so privacy reads as a grey category.
- On a phone, the explanation paragraph runs 13 lines of grey text before the chart.

**Fix**
- Label each non-empty bin with its count above the bar: 12 px `--muted`, `text-anchor: middle`, outside the `preserveAspectRatio="none"` SVG (HTML labels positioned like the ticks).
- Add a 1 px `--ink` baseline. The aria label can carry the counts too.
- Private mix: draw no bar. Show the text "Private" in 12 px `--muted` in the Mix cell, or an empty track (`background: var(--track)` at 4 px). Drop the swatch from the legend.
- Phones: keep the first sentence of the explanation and fold the rest into `<details><summary>How the ranking is measured</summary>`, with a 44 px summary as on company pages.

## D4-9 · Low · Projection labels styled three ways; upside labels stand out

**What I saw**
- The same labels are styled differently on three screens:

| Where | "Analyst target ≥15%" and "2030 ≥60%" | "Neither" |
| --- | --- | --- |
| Holding lines (`BADGES`) | `C.navy` 12 px 400 | `C.muted` |
| Watchlist and company facts | ink 600 | ink 600 |
| Projections panel (`HorizonSplit`) | navy segment, then slate | pale |

- Navy is also the site's link colour (`a { color: var(--navy) }`). In the holding lines these labels look like links that lost their underline.
- On /portfolio, colour and weight make the upside labels the salient ones. CLAUDE.md asks for neutral colours so that no label reads as a buy signal.
- Navy also means "Builders and owners" in the mix bars further down the same page (`desktop-portfolio-demo.jpg`).

**Fix**
- One style for all labels: in `BADGES` use `C.muted` for every key, or ink 600 as on the watchlist.
- In `HorizonSplit`, use a neutral ramp that carries no group colour and puts no label first in weight. For example sand tones `#8C8577`, `#B5AE9F`, `#DAD6CC`, with "Not in Leyden's list" as a hatched `--track`. Check that the darkest segment against paper is at least 3:1.

## D4-10 · Low · Target mix: over and under are coloured unevenly

**What I saw**
- With the user's own targets (`desktop-mix-own-targets.jpg`):
  - "on your target" is green (`--up`);
  - "… under" is navy;
  - "… over" is amber `#9a5b00`.
- Amber is a hard-coded hex in `TargetMixPanel.svelte:134`, not a custom property. CLAUDE.md says CSS colours are custom properties in `app.css`.
- Being 17 points over and 13 points under are the same kind of gap, but only "over" looks like a warning. That nudges toward selling the over-weight area.

**Fix**
- Use one neutral colour for both directions, `--ink-2`, and let the words carry the direction.
- Keep green for "on your target" or make that `--ink-2` too.
- If amber stays, add it to `app.css` as `--over: #9a5b00` (5.2:1 on paper) and give "under" the same treatment.

## D4-11 · Low · Empty portfolio: the mix shows five empty tracks with live steppers

**What I saw**
- With no holdings, "Your mix by area" still draws all five rows (`pixel7-portfolio-empty-mix.jpg`):
  - label;
  - empty track with a target line;
  - − / 20% / + steppers.
- That is about 500 px on a phone, with one bold sentence above it.
- "Where your money builds", in the same section, collapses to one line ("Shows once you hold listed companies or funds.").

**Fix**
- While `empty`, collapse to a compact block:
  - the sentence, plus a one-line list "Solar 20% · Wind 20% · Batteries and storage 20% · Grid 20% · Builders and owners 20% (starting values)";
  - a `.btn` "Set your own targets" that expands the steppers.
- This keeps the option of setting targets before holdings, and matches the other panel's empty state.

## D4-12 · Low · "11 more companies" looks like a company

**What I saw**
- In the hero's country panel the disclosure is `<summary class="chip">11 more companies</summary>`:
  - same border, weight and size as the company chips;
  - no marker (`desktop-home-china-chips.jpg`).
- It reads as a company called "11 more companies".
- Company pages use a `<summary>` with the native marker and the words "Show the 31 other countries".

**Fix**
- Make it a disclosure in the same style as company pages: text "Show 11 more companies", the `▸` marker kept (`list-style: revert` or a `::before` triangle), and no chip border. Alternatively, keep the chip and use `border-style: dashed` with `color: var(--night-link)`.

## D4-13 · Low · Home charts: an untitled scenario chart and an unmarked subset bar

**What I saw** (`desktop-home-charts.jpg`)
- **Scenario chart:** the slot above it holds "Hover the chart, or focus it and use the arrow keys, for yearly values." in 14 px 600, the style of a chart title. The chart has no title saying what it plots: world renewable capacity in TW, 2015–2030.
- **The race against demand:** "of which wind and solar, 2025" has the same navy, weight and indent as "New clean generation". It is a subset, but it reads as a third competing bar.

**Fix**
- Scenario: title "World renewable capacity, TW" in `.kicker` style. Move the instruction under the legend as `.fine`, or into the readout line only once the user interacts.
- Race:
  - draw the subset bar in `C.slate` or `C.pale`;
  - indent its label 16 px (`padding-left: 16px` on that row);
  - or draw it inside the total bar as a lighter overlay, the standard part-of-whole encoding.

## D4-14 · Low · Number typesetting: hyphen as minus, mixed precision in one list

**What I saw**
- `signedPct` writes "-12.3%", "-0.3% a year" with U+002D. With tabular figures the hyphen is narrower than "+", so signs do not line up in the watchlist and country panel.
- "Who added the 693 GW in 2025" lists "440 GW, 70.3 GW, 46.0 GW, 40.0 GW, 97.0 GW". The three-significant-figure rule gives China no decimal and three others a trailing ".0".

**Fix**
- Use U+2212 in `signedPct`: `(n > 0 ? '+' : n < 0 ? '−' : '') + fixed(Math.abs(v), digits)`. Keep screen-reader text sensible, since "−" is read as "minus".
- Give the bar list one precision, chosen from its largest value: whole GW when the largest is 100 GW or more ("440, 70, 46, 40, 97 GW"), as `percents()` already does for shares.

## D4-15 · Low · /account: sign-out first, and doubled headings

**What I saw** (`desktop-account.jpg`)
- "Sign out" and "Sign out everywhere" sit right under "Signed in as …", before anything the user came to change. The header already has "Sign out".
- Each section has a kicker and an h2 that say nearly the same thing:
  - "Your name" / "Public name";
  - "Your data" / "Delete account";
  - "Your portfolio" / "Saved portfolio".
- This doubles the vertical rhythm per section.

**Fix**
- Move both sign-out buttons into a "Sessions" block just above "Your data".
- Keep one heading level per section: drop the kicker, or make the h2 the state ("Public in the ranking") under a kicker for the topic, but not both for static sections.

## D4-16 · Low · /portfolio desktop: an orphaned footnote mark

**What I saw:** "Switching converts your amounts at the ECB reference rate (1 € = $1.0827)" is right-aligned 12 px text. It wraps so that "[5]." is alone, right-aligned, on a second line under the EUR/USD switch (`desktop-portfolio-demo.jpg`).

**Fix:**
- Keep the mark with the last word: `white-space: nowrap` on a span around "($1.0827)<Ref/>.".
- Or left-align the note under the "Holdings" label (`text-align: left`, as on phones).

## Round-3 findings

| ID | Status | Evidence |
| --- | --- | --- |
| D3-1 | Fixed | The mock scatter labels Adani, NTPC, EDP and Enel. No label reads "China" |
| D3-2 | Fixed | With Alpha Vantage, "Where your money builds" reads "China <1%", "India <1%", the rest whole numbers |
| D3-3 | Fixed | The /ranking explanation is 720 px wide on desktop. Phones: see D4-8 |
| D3-4 | Fixed | On a Pixel 7, "Demo market data: these watts are generated, not real." sits right under the summary line |

## Open items that still show

- With the Alpha Vantage fixture, 33 of 36 watchlist rows read "No data", and the scatter has one circle. This is the (open) market-data item and the fixture's small coverage, not a design defect. Real caches fill over days.
- Three of six globe layers (Planned, Batteries, Gap) and the home "Battery storage" block are empty states, as the data table in CLAUDE.md says. They are honest, but they take a lot of the landing page.

## Screenshots

All are in `round-4/design/`: 15 files, 2.2 MB, JPEG quality 70.

| File | Shows |
| --- | --- |
| `desktop-home-demand-nodata.jpg` | D4-1: Demand layer, no-data Africa next to the purple low end, legend without a no-data key |
| `desktop-home-charts.jpg` | D4-2, D4-13, D4-14: navy solar in the donut, untitled scenario chart, subset bar, "46.0 GW" |
| `desktop-fund-ICLN.jpg` | D4-2: ochre solar on a fund page |
| `desktop-sources.jpg` | D4-3, D4-5: methods sidebar; numbers 20 → 23 |
| `pixel7-header-first-screen.jpg` | D4-4: 190 px header with the two-row nav |
| `desktop-signin-sent.jpg`, `pixel7-signin-sent.jpg` | D4-6 |
| `desktop-company-NEE-price.jpg` | D4-7 |
| `desktop-ranking.jpg`, `pixel7-ranking-top.jpg` | D4-8 |
| `desktop-portfolio-demo.jpg` | D4-9, D4-16 |
| `desktop-mix-own-targets.jpg` | D4-10 |
| `pixel7-portfolio-empty-mix.jpg` | D4-11 |
| `desktop-home-china-chips.jpg` | D4-12 |
| `desktop-account.jpg` | D4-15 |

## Hard constraints

- No finding weakens a hard constraint. D4-9 and D4-10 make the "neutral wording and colours" rule stronger.
- The disclaimer is on /companies, every company and fund page, /portfolio and /ranking. `MockBanner` shows with mock data and is absent with Alpha Vantage.
