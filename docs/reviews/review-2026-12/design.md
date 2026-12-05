# Design review, December 2026

Date: 2026-12-05. Reviewer: design. HEAD `fdc61ad`.

## Summary

Leyden looks like a credible, finished editorial product. The type scale holds everywhere: every HTML text node is 12, 14, 16, 20, 28, 32–44 or 48 px, at weight 400 or 600. Colours are restrained and the navy focus ring is consistent. No screen scrolls sideways at 412 px, and no console errors appeared apart from the expected 404. All nine round-2 issues (A–I) are fixed, and the globe now turns to the chosen country.

The new work (companies split by country, the "Listed companies active here" chips in the hero, the country bars on company pages) brings most of the new problems:

- The hero source note fails contrast.
- The hero and the company sidebar have grown much taller than the columns beside them.
- On a company page with no sourced figures, the source note reads "Source: .".
- Unknown URLs fall back to SvelteKit's unstyled error page.
- The empty and "No data" states are loud or buried. These will be the normal case once a real market provider is on, so they matter more than their current reach suggests.

**What would lift it most:**

1. Rebalance the hero so the chips sit under the globe.
2. Make "No data" and the empty portfolio look designed rather than leftover.
3. Add a styled error page.

Findings: 17 (1 high, 7 medium, 9 low).

## Method

- I ran `node build` (the existing build) on port 4400 with `NODE_ENV=test` and the database `design_rev`, seeded with `npm run seed:dev` so the ranking has 24 accounts. Afterwards I stopped the server and dropped the database.
- For the "No data" states I ran a second pass with `MARKET_PROVIDER=alphavantage`, using a copy of `tests/fixtures/alphavantage-cache.json` and no API calls.
- Chromium (Playwright) at 1360x900 and on Pixel 7 (412x839), deviceScaleFactor 1, `reducedMotion: 'reduce'`.
- On every screen I checked:
  - Horizontal overflow: `scrollWidth`, and any element past the right edge.
  - Interactive elements under 44 px.
  - Computed font size and weight of every text node, against the scale.
  - WCAG contrast of every text node against its blended background.
  - Up to 60 Tab stops, with the outline colour and its contrast.
  - Console errors.
- Layout geometry (column bottoms, hero height) measured with `getBoundingClientRect`.
- I signed in through `/account`, `/auth/test-link` and "Sign in to Leyden", saved the demo portfolio and went public.

## Screenshots

All are in [design/](design/): JPEG quality 70, 41 files, 4.8 MB. They are full page, except `home-country276`, `pixel7-home-first`, `sources`, `portfolio-signedin`, `signin-*` and `companies-404`, which show the first screen.

| View | Desktop | Pixel 7 |
| --- | --- | --- |
| Home | [desktop-home](design/desktop-home.jpg) | [pixel7-home](design/pixel7-home.jpg), [first screen](design/pixel7-home-first.jpg) |
| `/?country=276` | [desktop-home-country276](design/desktop-home-country276.jpg) | [pixel7-home-country276](design/pixel7-home-country276.jpg) |
| Hero chips and their source note (crop) | [desktop-hero-chips-note](design/desktop-hero-chips-note.jpg) | |
| /companies | [desktop-companies](design/desktop-companies.jpg), [scatter focus](design/desktop-scatter-focus.jpg) | [pixel7-companies](design/pixel7-companies.jpg) |
| /companies/VWS | [desktop-companies-VWS](design/desktop-companies-VWS.jpg) | [pixel7-companies-VWS](design/pixel7-companies-VWS.jpg) |
| /companies/ICLN | [desktop-companies-ICLN](design/desktop-companies-ICLN.jpg) | [pixel7-companies-ICLN](design/pixel7-companies-ICLN.jpg) |
| /companies/XXXX (404) | [desktop-companies-404](design/desktop-companies-404.jpg) | [pixel7-companies-404](design/pixel7-companies-404.jpg) |
| Alpha Vantage: /companies, IBE, FSLR | [companies](design/desktop-av-companies.jpg), [IBE](design/desktop-av-IBE.jpg), [FSLR](design/desktop-av-FSLR.jpg) | [IBE](design/pixel7-av-IBE.jpg) |
| /portfolio, empty | [desktop-portfolio-empty](design/desktop-portfolio-empty.jpg) | [pixel7-portfolio-empty](design/pixel7-portfolio-empty.jpg) |
| /portfolio, demo | [desktop-portfolio-demo](design/desktop-portfolio-demo.jpg) | [pixel7-portfolio-demo](design/pixel7-portfolio-demo.jpg) |
| /portfolio, signed in | [desktop-portfolio-signedin](design/desktop-portfolio-signedin.jpg) | [pixel7-portfolio-signedin](design/pixel7-portfolio-signedin.jpg) |
| /account, signed out | [desktop-account-signedout](design/desktop-account-signedout.jpg) | [pixel7-account-signedout](design/pixel7-account-signedout.jpg) |
| Check your inbox / Confirm sign-in | [sent](design/desktop-signin-sent.jpg), [confirm](design/desktop-signin-confirm.jpg) | [sent](design/pixel7-signin-sent.jpg), [confirm](design/pixel7-signin-confirm.jpg) |
| /account, signed in / public | [signed in](design/desktop-account-signedin.jpg), [public](design/desktop-account-public.jpg) | [signed in](design/pixel7-account-signedin.jpg), [public](design/pixel7-account-public.jpg) |
| /ranking, signed out / signed in | [signed out](design/desktop-ranking-signedout.jpg), [signed in](design/desktop-ranking-signedin.jpg) | [signed out](design/pixel7-ranking-signedout.jpg), [signed in](design/pixel7-ranking-signedin.jpg) |
| /sources | [desktop-sources](design/desktop-sources.jpg) | [pixel7-sources](design/pixel7-sources.jpg) |

## What holds up

- **Type:**
  - No HTML text is off the scale, and no weight is other than 400 or 600, on any of the 36 audited screens.
  - Serif is used for headings and figures, sans for everything else.
  - The only off-scale text is SVG text that scales with its viewBox (D-15).
- **Overflow:** `scrollWidth` is 1360 and 412 on every screen, and nothing sticks out past the right edge.
- **Contrast:** everything passes AA except the hero's company source note (D-1).
- **Focus:**
  - Every Tab stop shows a navy ring on paper (12.6:1) or orange in the hero.
  - Scatter circles get a navy stroke instead ([desktop-scatter-focus](design/desktop-scatter-focus.jpg)). It is visible, though faint inside the dense cluster.
- **Touch targets:** everything is at least 44 px except:
  - footnote numbers, which have 24 px `::after` hit areas;
  - inline links;
  - 20 px checkboxes inside 44 px labels;
  - scatter circles, which the watchlist backs up;
  - the skip link, shown on focus only;
  - the source-title links on /sources (D-14).
- **Components:** `.btn`, `.seg`, `.chip` and the fields look the same on every page. The dark footer is consistent and carries the site menu. The disclaimer is present on /companies, every company page, /portfolio and /ranking. MockBanner is present wherever market data is shown and absent with Alpha Vantage, as it should be.
- **Round 2:**
  - A: "Target ≥15%" and "2030 ≥60%".
  - B: ties now read "rank 12 of 23, tied with 2 others, higher than 41%".
  - C: badges always on their own line.
  - D: funds no longer show a projection label.
  - E: "By area, whole fund".
  - F: the target-mix base is stated.
  - G: the "No data yet" tag is hidden on phones, so the switcher takes two rows.
  - H: 1Y is at least 44 px.
  - I: "% of portfolio" sits on its own line.
  - All fixed.

## Findings

Ranked by severity.

### D-1 · High · Home hero, all viewports and countries: company source note at 2.64:1

- **Evidence:** the note under "Listed companies active here" ("Figures in this country as each company's own report splits them… Sources: China Three Gorges Renewables [24], …") and its links render #5A5A5A on #0E1621, **2.64:1**. AA asks for 4.5:1 for 12 px text. Measured on all four home screens. See [desktop-hero-chips-note](design/desktop-hero-chips-note.jpg).
- **Cause:** `src/routes/+page.svelte:237` (`#map .fine { color: var(--night-muted) }`) and `:250` (`#map a`) are scoped styles. They do not reach the `<p class="fine source-note">` and the links that `SourceNote.svelte` renders, so the global `.fine { color: var(--muted) }` and SourceNote's `a { color: inherit }` win.
- **Fix:** in `+page.svelte`, add `#map :global(.source-note) { color: var(--night-muted) }` and `#map :global(.source-note a) { color: var(--night-link) }`. That gives about 7.9:1 and 11:1. Or add a `dark` prop to SourceNote. Add a Playwright contrast check for this note.

### D-2 · Medium · Any unknown URL, e.g. /companies/XXXX, both viewports: unstyled error page

- **Evidence:** SvelteKit's fallback renders "404" in sans at x=0, outside `.page` padding, with the bare error message. It is the only screen with no page head, kicker, serif or way back. See [desktop-companies-404](design/desktop-companies-404.jpg) and [pixel7-companies-404](design/pixel7-companies-404.jpg).
- **Cause:** there is no `src/routes/+error.svelte`; only `src/routes/ranking/+error.svelte` exists.
- **Fix:** add a root `+error.svelte` in the ranking one's pattern:
  - `.page`, kicker "Error {status}", a `.page-title` serif h1 ("Page not found" or "Something went wrong"), and the message as `.lede`;
  - links to /, /companies and /sources as `.btn`;
  - for an unknown ticker, a link to "All companies".

### D-3 · Medium · Company page with no sourced capacity (real provider; e.g. /companies/IBE): "Source: ."

- **Evidence:** under the facts the note reads "No sourced capacity figures for this company yet. Source: ." See [desktop-av-IBE](design/desktop-av-IBE.jpg).
- **Cause:** `src/routes/companies/[ticker]/+page.svelte:118` passes an empty `cap.capacitySourceIds` to `SourceNote`. `SourceNote.svelte` always prints "Source:" and the closing period.
- **Fix:** in SourceNote, leave out the "Source(s):" part when `used.length === 0 && !market`. Or at :118 render a plain `<p class="fine">` when there are no ids.
- **(open):** this only changes how Iberdrola's "No data" is shown. It does not settle the open Iberdrola item.

### D-4 · Medium · Home hero, desktop: tall left column, 490 px of empty dark ground beside it

- **Evidence:**
  - China: the hero is 1,171 px tall (y 190–1360). The globe ends at y=868, and the chips block runs y 960–1320 in the left column under the country panel. That leaves about 490 px of empty night background to the right.
  - Germany and the United States: about 475 px.
  - The hero now takes 1.3 screens before Pace starts.
  - See [desktop-home](design/desktop-home.jpg).
- **Cause:** `src/routes/+page.svelte:226` sets `grid-template-areas: 'copy visual' 'chips visual'`.
- **Fix:** put the chips under the globe, where there is room: `'copy visual' 'copy chips'`. Keep `'copy' 'visual' 'chips'` under 880 px. The two columns then end within about 100 px of each other.
  - If that is not enough, show 6–8 chips and fold the rest into the existing `details`. `SHOWN` at `:94` currently grows with every company that has a figure.

### D-5 · Medium · Company pages, both viewports: "Other countries" chip wall makes the sidebar about 900 px longer than the main column

- **Evidence:**
  - /companies/VWS has 31 chips at 44 px, a 460 px block on desktop.
  - The main column's content ends at about y=960, while the side runs to y=1864.
  - On the phone the page is 3,406 px tall.
  - The chips also repeat the "31 other countries 4.7 GW" row just above them.
  - See [desktop-companies-VWS](design/desktop-companies-VWS.jpg).
- **Cause:** `src/routes/companies/[ticker]/+page.svelte:184-192` (`.chips`).
- **Fix:**
  - Up to 8 countries: keep the chips.
  - More than 8: render a `<details>` whose summary is "31 other countries", or a comma-separated run of plain links at 14 px. The links can be shorter than 44 px because they sit inside running text.
  - Optionally move "Countries active" under the facts in the main column, where there is room.

### D-6 · Medium · /portfolio empty, phone: the first screen is zeros, the action is 1.5 screens down

- **Evidence:**
  - With no holdings, the phone shows "0 W" at 48 px, "0% of 1.36 kW", an empty bar, then "0 W", "0 Wh", "0%" and "€0".
  - "Load demo portfolio" is at y=1275 and the Add form at y=1373, on a 839 px screen.
  - On desktop the "Analyst and 2030 projections" bar is an empty grey slab with four "0%" rows.
  - See [pixel7-portfolio-empty](design/pixel7-portfolio-empty.jpg) and [desktop-portfolio-empty](design/desktop-portfolio-empty.jpg).
- **Cause:** `src/routes/portfolio/+page.svelte:162-190`: column order c1 (results), c2 (holdings), c3. `LookThroughPanel` and `HorizonSplit` have no empty state.
- **Fix:**
  - When `rows.length === 0`, render a short empty state in place of the figures. For example, under the kicker: "Add a holding or load the demo to see the watts you own", with the Load demo button.
  - Hide the zero sub-figures and the empty HorizonSplit bar.
  - On phones, put the holdings column first while it is empty (`order: -1`).

### D-7 · Medium · Company facts, real provider: "No data" set as a 20 px serif figure

- **Evidence:** "No data" under "Clean capacity owned" and "Pipeline or backlog" uses the same `600 20px Newsreader` as a real "16.4 GW", so the absent values are the loudest thing on the page. See [desktop-av-IBE](design/desktop-av-IBE.jpg). The globe panel already handles this well: `.val.none` uses weight 400 in muted colour.
- **Cause:** `src/routes/companies/[ticker]/+page.svelte:108`, `:112` and `.facts dd` at `:268-271`.
- **Fix:** add `class:none` on those `dd`s, with `.facts dd.none { font: 400 var(--t-sm)/1.3 var(--sans); color: var(--muted); padding-top: 4px }`.
- **(open):** this touches how the open "No data" company figures look. It does not change which figures are shown.

### D-8 · Medium · /ranking, both viewports: histogram axis runs to 5,000+ W while the top value is 2,069 W

- **Evidence:** about 59% of the histogram's width is empty. The last tick reads "5,000+ W", which suggests clipped values where there are none. See [desktop-ranking-signedin](design/desktop-ranking-signedin.jpg).
- **Cause:**
  - `niceCeil` in `src/lib/domain/ranking.ts:57-62` only steps 1-2-5, so 2,069 becomes 5,000.
  - The "+" is added unconditionally in `src/routes/ranking/+page.svelte:83`.
- **Fix:**
  - Use steps `[1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10]`, so 2,069 becomes 2,500, and update the `ranking.ts` tests.
  - Print "+" only when the data has a value above `max`. Today that cannot happen, so drop it, unless the server caps the maximum for privacy.

### D-9 · Low · Home hero, phone: the globe is below the first screen

- **Evidence:** the header ends at y=190. The globe starts at y=966 on a 839 px screen, after the layer buttons, the legend and the country panel. See [pixel7-home-first](design/pixel7-home-first.jpg).
- **Context:** the order matches the prototype, so this is an opportunity, not a defect.
- **Fix:** under 880 px, split `.copy` so the order becomes headline and lede, then the globe, then the layer buttons, the legend and the country panel. For example, grid areas `'head' 'visual' 'controls' 'chips'`, with the h1 and lede in their own element.

### D-10 · Low · /ranking: rank jumps from 10 to 12 with no gap marker

- **Evidence:** "10 dev_seed_09", then straight to "12 member_… (you)". See [desktop-ranking-signedin](design/desktop-ranking-signedin.jpg).
- **Cause:** `src/routes/ranking/+page.svelte:24-25` pushes the viewer's row after the top list.
- **Fix:** when `st.rank > rows.at(-2).rank + 1`, insert an `aria-hidden` "…" row in muted colour.

### D-11 · Low · Hero chips and company country bars: number format

- **Evidence:**
  - "Vestas 0.032 GW shipped a year" (China chip) and "0.99 GW", "0.73 GW", "0.53 GW" next to "3.8 GW" and "2.1 GW" in the same list.
  - ICLN bars mix "10%" with "5.0%".
  - Three decimals of a gigawatt read as noise.
- **Cause:** `capacity()` in `src/lib/format.ts:36-38`. The percentage formatter is used by the BarList rows on the fund page.
- **Fix:** show values under 1 GW in MW ("32 MW", "990 MW"), or use one decimal place throughout a list. Keep one precision per list for percentages ("10%" and "5%").

### D-12 · Low · Company pages: market value always in dollars

- **Evidence:** /companies/VWS shows a price of "DKK 557.75" next to "Market value $15.9 bn". IBE does the same with euros.
- **Cause:** `src/routes/companies/[ticker]/+page.svelte:108` (`marketCapUsdBn`).
- **Fix:** label it "Market value, USD", or convert it to the listing currency with the ECB rates already loaded.

### D-13 · Low · Header, all pages: the home link fills the whole masthead row

- **Evidence:** `header a.title` is 1152x77 px while the wordmark is 158x57. A click anywhere in the blank band beside the logo goes home, and on focus the ring outlines the whole band (seen during the Tab audit).
- **Cause:** `src/routes/+layout.svelte:80`, `.title { display: flex }` at `:177`.
- **Fix:** `.title { width: fit-content; margin-inline: auto }`. Keep the 44 px minimum height.

### D-14 · Low · /sources: 45 sources in one flat list, two underlined links each

- **Evidence:**
  - Every entry has a bold, underlined navy title and an underlined licence link. The 7 datasets are lost among 37 company reports.
  - Each description starts with a bare "2026.".
  - The title links are 17 px tall, stacked within about 20 px of the licence link (WCAG 2.5.8 spacing is borderline).
  - See [desktop-sources](design/desktop-sources.jpg).
- **Cause:** `src/routes/sources/+page.svelte:31-57`.
- **Fix:**
  - Group the list under h2s: Datasets, Company reports, Fund holdings, Market data. Keep the `#src-n` numbering.
  - Underline titles on hover only, so they read as headings.
  - Move the year into the meta as "Published 2026".
  - Give the title links `display: inline-block; padding-block: 4px`.

### D-15 · Low · Home, "Installed capacity by technology": donut centre text off the type scale

- **Evidence:** the centre labels render at 15.2 px and 21.7 px on desktop (14 and 20 px scaled by the 240→261 px viewBox). The size also changes with viewport width.
- **Cause:** `src/lib/components/Donut.svelte:36-41`.
- **Fix:** fix the SVG at `width="240"`, or place the two labels as an absolutely positioned HTML overlay using `--t-sm` and `--t-lg`.

### D-16 · Low · Company page, real provider: unexplained target tick

- **Evidence:** with a mean but no range (FSLR), the strip shows a ring and a navy tick. The caption reads "Mean $260.00 · ring = price now", which never says what the tick is. See [desktop-av-FSLR](design/desktop-av-FSLR.jpg).
- **Cause:** `src/lib/components/AnalystPanel.svelte:45`.
- **Fix:** "Mean $260.00 (line) · ring = price now". Use the same "(line)" in the range case.

### D-17 · Low · /companies scatter: dense cluster with mock data, near-empty with real data

- **Evidence:**
  - With mock data, about 25 translucent circles overlap between 0 and 20 GW, while one 80 GW outlier compresses the rest into the left fifth. No circle carries a label.
  - With Alpha Vantage, one bubble sits on otherwise empty axes, with no word on how many companies are missing.
  - See [desktop-companies](design/desktop-companies.jpg) and [desktop-av-companies](design/desktop-av-companies.jpg).
- **Cause:** `src/lib/components/Scatter.svelte` (x scale) and `src/routes/companies/+page.svelte:70-82`.
- **Fix:**
  - Use a sqrt or log x scale, as the globe does for Built.
  - Label the 3–5 largest circles with their ticker.
  - Add a meta line "Shows N of M companies: the rest have no analyst target or no sourced pipeline."
- **(open):** the sparse real-data case is tied to the open market-data item. This finding changes presentation only.

## Not counted

- /companies desktop is 3,868 px tall with a 38-row watchlist. The scatter is `position: sticky` (`companies/+page.svelte:160-165`), so the empty left column only shows in full-page screenshots, not while scrolling.
- On /account the content keeps a 740 px measure under full-width rules, by design since round 1.
- The prototype puts "Sources" in the header nav. It now lives in the footer and on /sources, by an earlier decision.

## Hard constraints and open items

No finding weakens a hard constraint. D-3, D-7 and D-17 touch how (open) items look ("No data" company figures, Alpha Vantage coverage) but leave the decisions to the owner. No fix changes which figures are shown.
