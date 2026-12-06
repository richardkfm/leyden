# Product usefulness review: the eco-conscious stock picker

Date: 2026-12-05. Reviewer role: product usefulness. Line numbers refer to HEAD `fdc61ad`.

## Persona and method

The persona holds about €43,000 in 13 single clean-energy stocks and one clean-energy ETF. They read annual
reports, want to know the real-world impact of each euro and where their companies build, and often use a phone.

Portfolio used (DEGIRO-style export, [investor/persona-degiro.csv](investor/persona-degiro.csv), amounts in EUR):
Vestas 3,988 · Ørsted 2,493 · First Solar 3,987 · Enphase 1,484 · NextEra 4,495 · Iberdrola 4,002 · RWE 3,000 ·
Siemens Energy 3,500 · BYD 2,010 · CATL 2,495 · Brookfield Renewable 2,497 · Nordex 1,498 · Prysmian 1,980 ·
iShares Global Clean Energy **UCITS** ETF 4,991 · cash 512.

- Server A, port 4420: mock provider, `NODE_ENV=test`, database `inv_rev`. I imported the CSV and added holdings
  by hand, signed in through `/auth/test-link`, saved the portfolio to the account, went public and opened
  `/ranking`. I used a desktop (1360x900) and a Pixel 7.
- Server B, port 4421: Alpha Vantage provider reading `tests/fixtures/alphavantage-cache.json` with 0 calls.
  Fixture figures are made up, so I judged the structure only.
- Data: I read `data/companies.csv`, `company-capacity.csv`, `company-countries.csv`, `fund-holdings.csv` and
  `sources.csv`, plus `lib/domain/{lookthrough,capacity,ranking,targetmix,companies}.ts`.
- Screenshots are in [investor/](investor/) as JPEG at quality 70, 690 KB in total.

Side note for operators: server B first returned 500 on every page except `/` because I had left out
`ALPHAVANTAGE_API_KEY`. The provider throws per request instead of at start-up (`src/lib/server/market/index.ts:24`).
This does not affect the persona.

## Verdict

The site's idea suits this persona: impact per euro, where companies build, and annual-report figures with a
link to the page they came from. Sourcing is unusually honest. Each company figure has a note that says what it
includes ("pro rata", "consolidated", "lower bound"), and "No data" is used instead of guesses. The persona would
trust that.

They would not come back weekly yet, for three reasons:

1. **With a real provider, half of a European picker's portfolio drops out silently.** It is also labelled wrong.
   Alpha Vantage does not cover Copenhagen, Madrid, Hong Kong, Milan, Paris, Lisbon or Seoul. So Vestas, Ørsted,
   Iberdrola, BYD and Prysmian have no market value and count 0 W. The portfolio then calls them "Not in Leyden's
   list" and says "17% of your money is in the transition", although 99% of it is (I-1, I-2).
2. **The one headline number cannot be taken apart.** "3.02 kW" adds owners' installed capacity (a stock) to
   makers' yearly shipments (a flow). It never shows which holding contributes what, or why Siemens Energy adds
   nothing. The methods page does not explain look-through at all (I-3, I-4, I-5).
3. **Nothing changes week to week except prices.** Capacity figures change once a year. The site has no "what
   changed" view, no per-company impact metric to compare, and no portfolio view on the globe (bigger ideas).

Nothing reads as an outright buy signal. The disclaimer is present on every investment view, kept to one calm
paragraph, and not obnoxious. Two elements come close to a signal: "Consensus: **Buy**" on company pages (I-8)
and the pre-filled target mix that tells you that you are "€10,498 above your own target", although you never
set a target (I-9).

## Coverage of the persona's holdings

Real-provider view. Exchange coverage is from `alphavantage.ts:10-20`. Figures are from `data/company-capacity.csv`.

| Holding | Sourced figure | Price and market value (Alpha Vantage) | Counts in look-through |
| --- | --- | --- | --- |
| Vestas | 14.5 GW shipped/yr, 31.0 GW backlog, 37-country split | Copenhagen not covered | 0 W, labelled "Not in Leyden's list" |
| Ørsted | 10.8 GW owned, 8.9 GW decided, country split | Copenhagen not covered | 0 W, same label |
| First Solar | 17.5 GW shipped/yr, 50.1 GW backlog | yes | yes |
| Enphase | 0.71 GWh storage/yr only; microinverters (solar) not counted | yes | storage only |
| NextEra | 40.8 GW owned, 30 GW backlog | yes | yes |
| Iberdrola | No data **(open)** | Madrid not covered | 0 W |
| RWE | 20.2 GW pro rata, 7.4 GW building, split | Xetra, yes | yes |
| Siemens Energy | No data **(open)** | Xetra, yes | counted in the transition, adds 0 W, and the page does not say why |
| BYD | 60 GWh storage, lower bound **(open)** | Hong Kong not covered | 0 W |
| CATL | 121 GWh storage | Shenzhen A share yes; an H share or a legal-name import does not match | 0 W (import missed it, I-6) |
| Brookfield Renewable | 30.7 GW **consolidated**, about 3x its own share **(open)** | yes | yes, overstated |
| Nordex | 7.7 GW installed/yr, split | Xetra, yes | yes |
| Prysmian | grid: 0 by design | Milan not covered | 0 W either way |
| iShares Clean Energy UCITS | mapped to the US ICLN without notice; 18 of about 100 holdings, 36% of weight | ICLN yes | partly. With Alpha Vantage only about 16% of ICLN's weight has a market value (Iberdrola, Vestas, Ørsted, Goldwind and EDPR drop out) |

## Findings

### I-1 (high): with a real provider, uncovered listings are labelled "Not in Leyden's list" and drop out of the transition

- **What the persona sees.** On server B, 11 of their 14 holdings show "Not in Leyden's list: counted as 0 W",
  including Vestas, Ørsted and NextEra, which are on the list. "17% of your money is in the transition."
  "Analyst and 2030 projections" puts 83% under "Not in Leyden's list". The target mix shows Wind at 47%, made
  up of Siemens Energy alone, and Batteries and Grid at 0%. Screenshot:
  [av-desktop-portfolio](investor/av-desktop-portfolio.jpg).
- **Why it matters.** This is the first number the persona checks, and it is wrong in a way that looks like a
  bug. In production it is permanent for every Copenhagen, Madrid, Hong Kong, Milan, Paris, Lisbon and Seoul
  listing, which is 11 of the 36 companies and most European favourites. The target mix and regions are then
  computed from the wrong base.
- **Where.**
  - `src/lib/domain/lookthrough.ts:112`: `if (!c || !s)` sends listed companies without a snapshot to `other`.
  - `src/routes/portfolio/+page.svelte:91`: the badge falls back to `NOT_IN_LIST`.
- **Suggestion.**
  - Separate "not in list" from "in list, no market value". Count the second kind in `transition`, `byArea` and
    `regions`: those need only the amount and the company, not a price.
  - Give them their own badge, e.g. "No market value from Alpha Vantage (Copenhagen): 0 W".
  - In `LookThroughPanel`, show one line: "4 holdings (€12,483) have no market value, so they add no watts."

### I-2 (high): no market value for non-US European and Hong Kong listings

- **What the persona sees.**
  - The Vestas page says "No price data: Alpha Vantage has no prices for this listing yet. Data for a newly added
    company arrives within a day; some exchanges are not covered." The data will never arrive: `symbolFor`
    returns null for Copenhagen. See [av-desktop-company-VWS](investor/av-desktop-company-VWS.jpg).
  - ICLN's look-through coverage falls from 36% to about 16%.
- **Why it matters.** A European stock picker's core holdings get no impact figure, although Leyden has carefully
  sourced capacity figures for them.
- **Where.**
  - `src/routes/companies/[ticker]/+page.svelte:105`
  - `src/lib/server/market/alphavantage.ts:10-20`
  - Ties to the **(open)** market-data item.
- **Suggestion.**
  - Quick: when `symbolFor` is null, say so plainly: "Alpha Vantage does not cover Copenhagen listings. Vestas is
    in your look-through at 0 W."
  - Bigger (owner): look-through needs only the market value, not a price feed. A sourced
    `shares_outstanding` row per company from the same annual reports, times a price, would work. So would a US
    ADR or OTC symbol per company (VWDRY, DNNGY, IBDRY, BYDDY) in `companies.csv`, if Alpha Vantage gives market
    values for those. Keep this within the open market-data decision.

### I-3 (high): the headline adds owned capacity to yearly shipments, and the ranking rewards makers by orders of magnitude (open item)

- **What the persona sees.** The headline is one number: "3.02 kW of clean capacity built or shipped". On server B
  all 3.02 kW comes from First Solar's yearly module sales.
- **Why it matters.** Rough magnitudes, using market values I assumed (they are not site data):
  - A module maker shipping about 87 GW a year with a market value of a few $bn gives tens of kW per €1,000.
  - NextEra, owning 40.8 GW with a market value well above $100 bn, gives a few hundred W per €1,000.
  - The ratio is about 100x. A ranking-minded user learns to buy small Chinese module makers. That is an
    implicit nudge toward specific stocks, which sits badly with "no buy signals". It also misstates real-world
    impact: a stake in a maker does not "own" the panels it sold.
- **Where.**
  - `src/lib/domain/capacity.ts:19-26` (`BUILT`)
  - `LookThroughPanel.svelte:28-29`
  - `/ranking`
  - **(open)**: makers' shipments.
- **Suggestion (input for the owner).**
  - At minimum, show two separate figures, "owned: X W" and "shipped a year: Y W/yr", and never add them.
  - Rank on owned capacity only, or rank only within a group.
  - If shipments stay in, label the ranking "includes makers' yearly shipments" right next to the number.

### I-4 (high): no per-holding breakdown of watts

- **What the persona sees.** Holdings show a projection label and "% of portfolio". They do not show how many
  watts each holding contributes, or whether it contributes nothing and why (no data, no market value, a grid
  company). The persona cannot tell that Siemens Energy (8% of the portfolio) adds 0 W.
- **Why it matters.** This is the persona's main question: which euro does the most? It is also the only way to
  check the headline.
- **Where.**
  - `src/lib/domain/lookthrough.ts:98-106`: `stake()` already computes each holding's share but discards it.
  - `HoldingsEditor` rows.
- **Suggestion.**
  - Return `perHolding: { builtW, pipelineW, storageWh, reason?: 'no-figure' | 'no-market-value' | 'not-applicable' }`
    from `lookThrough`.
  - Show it as a second line per row, e.g. "420 W owned · 1.1 kW pipeline", or "0 W: no sourced capacity
    figure". This is pure domain code with a unit test.

### I-5 (high): the methods page does not explain look-through, the ranking measure or projection labels

- **What the persona sees.** `/sources` → Methods covers only the globe layers and "Which companies are listed…".
  Nowhere does the site explain:
  - stake = amount ÷ market value;
  - owners counting owned GW while makers count shipments;
  - consolidated vs pro rata figures;
  - fund coverage;
  - the region split;
  - watts per €1,000;
  - the default target mix.

  The only explanation is the line "in proportion to your stake".
- **Why it matters.** A user who reads annual reports will not trust or share a number whose formula is hidden.
  This is the cheapest trust gain on the list.
- **Where.** `src/routes/sources/+page.svelte:60-75`.
- **Suggestion.** Add a "Look-through and ranking" subsection with a link (`/sources#method-lookthrough`) from the
  look-through panel and the ranking. Give a worked example with one owner and one maker, and say what counts as
  built per group, as in `capacity.ts`. Name the open caveats: makers' shipments, Brookfield consolidated, lower
  bounds.

### I-6 (medium): the broker import ignores ISINs and legal names

- **What the persona sees.**
  - "CONTEMPORARY AMPEREX TECHNOLOGY CO LTD" (CATL) is imported as "Not in Leyden's list".
  - The ISIN column, the most reliable key in European broker exports, is skipped.
  - "ISHARES GLOBAL CLEAN ENERGY UCITS ETF" (IE00B1XNHC34) is matched to the US ICLN without notice.
- **Why it matters.** The import is the persona's way in. A silent miss puts €2,500 of batteries at 0 W. The silent
  UCITS→ICLN mapping touches the **(open)** UCITS item: it is a reasonable proxy, since both funds follow the
  S&P Global Clean Energy index, but the user should be told.
- **Where.** `src/lib/domain/brokercsv.ts:180` (ISINs are filtered out) and `data/companies.csv` (no ISIN or
  alias column).
- **Suggestion.**
  - Add `isin` (one or more, including H and A shares and the UCITS twin) and `aliases` columns to
    `companies.csv`, and match ISIN first.
  - The import summary should name proxy matches: "iShares Global Clean Energy UCITS ETF read as ICLN (same
    index)." The owner should decide whether that proxy is acceptable.

### I-7 (medium): "Where your money builds" splits each company equally across its countries

- **What the persona sees.** Half of NextEra is put in "Rest of world" because `companies.csv` lists 840 and 124
  (Canada). A fifth of Vestas is put in each of Germany, the US, the UK, Denmark and Brazil, although Vestas
  delivered 0.002 GW in Denmark. The fine per-country figures in `company-countries.csv`, already shown on
  company pages, are not used.
- **Why it matters.** "Where do my companies build" is the persona's second question. The bars look precise but
  are a guess, and a figure without a source breaks rule 2's spirit.
- **Where.** `src/lib/domain/lookthrough.ts:130`.
- **Suggestion.**
  - Where `company-countries.csv` has a split for the headline metric, weight by it and treat "not split" as
    unknown.
  - Otherwise use the main country only, or show the holding as "not split".
  - Add a caption that says which method was used.

### I-8 (medium): "Consensus: **Buy**" reads as a recommendation

- **What the persona sees.** On company pages with analyst cover: a green "Buy" bar first, then "Buy, hold, sell.
  Consensus: **Buy**" in bold ink. See [av-desktop-company-FSLR](investor/av-desktop-company-FSLR.jpg).
- **Why it matters.** It is the one word on the site that looks like a broker's call. It is reported, not advised,
  but a quick reader on a phone sees "Buy" in bold under the company name.
- **Where.** `src/lib/components/AnalystPanel.svelte:33` and `src/lib/domain/companies.ts:70`.
- **Suggestion.**
  - Drop the summary verdict and keep the counts: "20 of 28 analysts rate it buy, 6 hold, 2 sell."
  - Or prefix it with "Analysts' consensus".
  - Use neutral colours for the bar, as the projection labels already do.

### I-9 (medium): the pre-filled target mix looks like Leyden's recommended allocation

- **What the persona sees.** A first-time user who never set a target reads "Builders and owners: Now 46% · 26 pts
  over, €10,498 above your own target".
- **Why it matters.** "Your own target" is not theirs: it is an unsourced default of 25/20/20/15/20. The euro
  amounts then read as instructions to sell €10k of owners and buy €4.5k of solar.
- **Where.** `src/lib/portfolio.ts:11`.
- **Suggestion.**
  - Start with no target, or with the current mix, so all deltas are 0, plus a prompt to "Set your targets".
  - Or label it "Starting values, not a recommendation" until the user changes one.
  - Bigger idea: offer an optional sourced reference line, e.g. the technology split in the IRENA tripling report,
    clearly labelled as the world's need, not a portfolio rule.

### I-10 (medium): one group per company misclassifies diversified companies, and "clean" is not shown

- **What the persona sees.**
  - Siemens Energy and GE Vernova count fully as "Wind", although most of their business is grid and gas turbines.
  - Enphase counts as "Batteries" (0.7 GWh), and its solar microinverters add nothing.
  - Iberdrola's large grid business counts as "Builders and owners".
  - Role texts are uneven: AES says "alongside gas and coal plants"; RWE (lignite), Enel (gas, coal) and NextEra
    (gas at FPL) say nothing about fossil plants.
- **Why it matters.** An eco-conscious investor's first question about a utility is "how much of it is still
  fossil". The target mix inherits the misclassification.
- **Where.** `data/companies.csv` (rows NEE, ENR, ENEL, ENPH, RWE, GEV).
- **Suggestion.**
  - Quick: make role texts consistent and name fossil capacity where the report has it.
  - Bigger: add a sourced `fossil_gw` metric (or a clean share of capacity) from the same documents already cited
    (the RWE capacity release, the Enel results, the NEE 10-K). Show it on company pages as "clean share of owned
    capacity".

### I-11 (medium): no impact-per-euro figure on company pages and none in the list

- **What the persona sees.** A company page shows GW and market value, but not "€1,000 here = X W owned, Y W in the
  pipeline". The companies list has price, 1-year change and a projection label, but no capacity column, no sort
  and no "in my portfolio" mark.
- **Why it matters.** Comparing impact per euro across companies is the most decision-relevant thing a
  watts-first investor wants. It is informational and needs no new data.
- **Where.** `src/routes/companies/[ticker]/+page.svelte:109-116` and `src/routes/companies/+page.svelte:79-110`.
- **Suggestion.**
  - Add a domain function `wattsPer1000(snapshot, perEur)` and show it as a fact on company pages, with owned and
    shipped kept apart (see I-3).
  - Add an optional sort on the watchlist by group and by that figure.

### I-12 (low): the scatter plots analyst upside against absolute pipeline GW

- **What the persona sees.** The page's main chart is "project pipeline against analyst expectations".
  - Its top-right corner (big pipeline, high upside) is where a reader looks for "the best".
  - Absolute GW favours size.
  - Storage and grid companies sit at x = 0, because 0 means "does not apply".
  - With real data, makers mostly drop off the chart (pipeline null).
- **Why it matters.** It makes analyst upside the headline of the companies page, which is the least
  impact-related axis.
- **Where.** `src/routes/companies/+page.svelte:17-21`.
- **Suggestion.**
  - Leave out companies whose pipeline is 0 (does not apply), or mark them.
  - Consider an impact view (owned GW and pipeline GW per $bn of market value) as the default, with analyst upside
    as an option.

### I-13 (low): companies without capacity figures say "Source: ." and give no reason

- **What the persona sees.** The Iberdrola and Siemens Energy pages show "No sourced capacity figures for this
  company yet. Source: ." See [av-desktop-company-ENR](investor/av-desktop-company-ENR.jpg). CLAUDE.md has the
  reasons (iberdrola.com blocks automated downloads; no GW figures for Siemens Gamesa), but the user never sees them.
- **Where.** `src/routes/companies/[ticker]/+page.svelte:118` and `SourceNote.svelte:24` (renders "Source:" with
  no ids).
- **Suggestion.**
  - Do not render `SourceNote` when there are no ids.
  - Allow a "why no data" note per company, e.g. an empty-value row in `company-capacity.csv` with a `note`, and
    show it. Touches the **(open)** missing-figures item.

### I-14 (low): the per-person benchmark flatters

- **What the persona sees.** "You, against the 2030 target per person: 1679% of 1.36 kW" (mock) or 222% (real
  structure), with a full bar.
- **Why it matters.** A €43k investor "has done 16x their share", partly on makers' yearly shipments. That can feel
  like an impact claim the method does not support.
- **Where.** `src/lib/components/portfolio/LookThroughPanel.svelte:34-45`.
- **Suggestion.** Compare owned capacity only. Say "your stake in installed capacity" rather than "you". Cap the
  bar at the target with the text "above an equal share".

### I-15 (low): projection labels are of little use to this persona

- **What the persona sees.** The "Analyst and 2030 projections" column takes a third of the portfolio's first
  screen. It answers "what share of my money do analysts expect to rise", which is not an impact question and
  invites chasing labels. The labels are neutral, coloured navy and grey, and defined next to their first use.
  That part is well done.
- **Suggestion.** Move the column below the look-through and regions, or fold it into the holdings rows only.

## Quick wins (small, no new data)

1. I-1: separate "in list, no market value" from "not in list"; keep those holdings in the transition, the mix and
   the regions; add the correct badge and a summary line.
2. I-2: say plainly which exchanges are not covered, instead of "arrives within a day".
3. I-4: a per-holding watts line, with the reason for 0 W.
4. I-5: a "Look-through and ranking" methods section, linked from the portfolio and the ranking.
5. I-7: weight regions by `company-countries.csv` where it exists, and caption the method.
6. I-8: replace "Consensus: Buy" with plain counts.
7. I-9: no pre-filled targets, or label them "Starting values, not a recommendation".
8. I-13: hide the empty "Source: ." and show why a figure is missing.
9. I-6: add ISIN and alias columns to `companies.csv` and match ISIN first.

## Bigger ideas for the owner

All of these stay informational, use free data only, and are small.

1. **Split owned capacity from shipments everywhere (I-3, open).** Use two headline figures and rank on owned
   capacity only (or within a group). This decides whether the ranking is credible. Without it, the ranking quietly
   rewards a handful of module makers.
2. **"Where my companies build" on the globe.** A client-side overlay from the persona's holdings and
   `company-countries.csv`: "your look-through MW in Germany: owned 0.9, shipped 2.1". It stays in the browser, so
   privacy is unchanged. It joins the two halves of the site and is the most distinctive feature Leyden could
   have.
3. **Impact per euro as a first-class company metric (I-11).** Show W owned and W pipeline per €1,000 on each
   company page and as a sortable watchlist column, next to a sourced clean or fossil share of capacity (I-10).
   This answers "which company does the most with my money" without saying "buy".
4. **A "what changed" page or feed.** Each data release (new annual report rows, new fund holdings, prices
   refreshed) gets a dated line, plus "since your last visit, your look-through changed by X because …" computed
   in the browser. This is the honest weekly hook: capacity changes yearly, and the site can say when it does.
5. **Market value outside Alpha Vantage's exchanges (I-2, open).** Use sourced shares outstanding from the same
   reports times a price, or ADR symbols. Without this, Leyden cannot serve European stock pickers with a real
   provider.

## Would this persona come back weekly?

Not today. They would come once for the look-through and the company country splits, which they cannot find
elsewhere. They would come back after annual-report season if the site told them what changed. With I-1 to I-5
fixed and ideas 2 to 4, a monthly or quarterly habit is realistic. Weekly use would need idea 4: a short "what
changed and why" view.

## Questions the site cannot answer yet

- Which of my holdings adds the most watts per euro, and which adds nothing, and why?
- How much of each utility is still fossil (RWE lignite, Enel gas, NextEra gas)?
- How much do I own in Germany, the US or Taiwan, by real figures rather than an equal split?
- How much of my ETF is looked through, and what is in the rest?
- Is a company's pipeline growing or shrinking year on year? (Only one dated figure is stored, with no history.)
- Does my Brookfield figure mean Brookfield's own share? (It is consolidated, about 3x.)
- Are my European listings covered at all by the data provider?

## Open items touched

- **Makers' shipments counted as built:** I-3, I-11, I-14, bigger idea 1. My view: keep the two apart, and never
  add or rank them together.
- **UCITS and broad ETFs not looked through:** I-6. The importer already maps the UCITS twin to ICLN without
  notice; decide whether that proxy is acceptable and, if so, say so.
- **Alpha Vantage as provider:** I-1, I-2, bigger idea 5. Its exchange coverage misses most European favourites.
- **Company figures not found:** I-13 (show the reason). Iberdrola, Siemens Energy, LGES; BYD and Trina as lower
  bounds.
- **Brookfield consolidated:** coverage table and questions. My view: show "consolidated, about 3x own share" next
  to the figure in the portfolio, not only on the company page.
