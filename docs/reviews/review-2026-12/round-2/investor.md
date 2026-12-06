# Product usefulness review, round 2: the eco-conscious stock picker

Date: 2026-12-05. Reviewer role: product usefulness. Line numbers refer to HEAD `66aece1`.

## Method

The persona and portfolio are the same as in round 1. The persona holds 13 single clean-energy stocks, one UCITS ETF
and cash, €42,933 in total, imported from the DEGIRO-style file
[../investor/persona-degiro.csv](../investor/persona-degiro.csv).

| Server | Port | Set-up | What I did |
| --- | --- | --- | --- |
| A | 4720 | mock provider, database `inv2_rev` | Imported the file, signed in through `/auth/test-link`, saved the portfolio to the account, went public with the mix shown, added the 24 `dev_seed_*` accounts and read `/ranking` |
| B | 4721 | Alpha Vantage, copy of `tests/fixtures/alphavantage-cache.json`, 0 calls | Fixture as shipped: only FSLR has a market value, ENR has a price |
| C | 4722 | Same as B, no database | My copy of the fixture with made-up market values added for NEE ($150 bn), BEP ($8 bn), RWE (€30 bn), NDX1 (€5 bn), ENPH ($5 bn) and ICLN ($1.5 bn). I used it to see a real-provider portfolio with owners in it. The values are assumptions, not site data |

I used a desktop (1360x900) and a Pixel 7. I read `domain/lookthrough.ts`, `domain/capacity.ts`, the portfolio
components, `/sources#methods-lookthrough` and `/ranking`. Screenshots are in [investor/](investor/), JPEG at
quality 70, 340 KB in total.

## Verdict

Round 2 is a large step forward for this persona. The two complaints that mattered most are fixed:

- **"What does each holding add, and why nothing?"** Each holding now has its own watts line with a reason for
  0 W, for example "0 W: the market data provider does not cover Copenhagen listings".
- **"How is this worked out?"** The methods section runs a worked example on real CSV rows: an owner, a maker, a
  fund, zero reasons, the ranking, regions and the starting mix.

Owned capacity and shipments are now kept apart everywhere. Analyst ratings are plain counts in neutral colours.
The target mix is labelled "Starting values, not a recommendation" and shows no euro gaps. Nothing I saw reads as
a buy or sell signal.

**The area has no high findings.** Two medium findings remain, both about which numbers get added up:

- I2-1: the pipeline total still adds owners' project pipelines to makers' order backlogs. This is the same kind
  of double count the owner ruled out for owned capacity and shipments.
- I2-2: now that the ranking and benchmark use owned capacity only, Brookfield's consolidated figure dominates
  them. The holding row does not say that the figure is consolidated.

The rest are small. The persona would now come back each quarter, or when annual reports come out, and would
trust what they see. Weekly use still needs a "what changed" view.

## Round-1 findings

| ID | Status | Evidence |
| --- | --- | --- |
| I-1 uncovered listings labelled "Not in Leyden's list" | **Fixed** | Server B: Vestas, Ørsted, Iberdrola, BYD and Prysmian show the badge "In Leyden's list, no market data" with "0 W: the market data provider does not cover Copenhagen (Madrid, Hong Kong, Milan) listings". The transition share stays at 81% (17% in round 1). A summary line reads "11 holdings (€30,948) have no market value…; they still count in your transition share, mix and regions" (`lookthrough.ts:198-208`, `LookThroughPanel.svelte:56-62`). Screenshot: [av-desktop-portfolio-top](investor/av-desktop-portfolio-top.jpg) |
| I-2 no market value for non-US European and Hong Kong listings | **Wording fixed; coverage open** | The Vestas page says "Alpha Vantage does not cover listings in Copenhagen… a holding in Vestas is not counted in a portfolio's look-through" ([av-desktop-company-VWS](investor/av-desktop-company-VWS.jpg)). Market values for those exchanges remain part of the **(open)** market-data item |
| I-3 owned capacity added to shipments | **Fixed (owner decision)** | Server A: "5.49 kW owned", then "16.1 kW a year shipped… never added to what is owned". The ranking (128 W per €1,000 = 5.49 kW ÷ €42.9k) and `/api/ranking` use owned capacity only. The pipeline total still mixes the two kinds: see I2-1 |
| I-4 no per-holding watts | **Fixed** | Every row has a line such as "1.33 kW owned · 973 W pipeline" or "0 W: no market value from the market data provider". All seven zero reasons are worded |
| I-5 no methods for look-through | **Fixed** | `/sources#methods-lookthrough` covers stake = amount ÷ market value, NextEra as the owner example and First Solar as the maker example (figures from the CSVs, with refs), funds by weight, zero reasons, the ranking, the benchmark, regions and starting values. It is linked from the portfolio and the ranking |
| I-6 import ignores ISINs and legal names | **Not fixed** | "CONTEMPORARY AMPEREX TECHNOLOGY CO LTD" still imports as "Not in Leyden's list". ISINs are still filtered out (`brokercsv.ts:199`). The UCITS ETF is no longer mapped to ICLN without notice: it is now "Not in Leyden's list: counted as 0 W", with nothing saying why (UCITS is **(open)**) |
| I-7 regions split equally | **Fixed** | Regions are weighted by `company-countries.csv`, with a method caption on the page and in the methods. For this persona 69% is "Not split by country": NextEra, First Solar, Brookfield, BYD and Siemens Energy have no country rows. That is honest, but it makes the panel less useful for this persona (idea 4) |
| I-8 "Consensus: **Buy**" | **Fixed** | "20 of 28 analysts rate it buy, 6 hold, 2 sell." Bars are navy, blue and pale, not green and red |
| I-9 pre-filled target mix as advice | **Fixed** | Equal 20% starting values, labelled "Starting values, not a recommendation", with only "Now 26%" per area and no euro gaps until the user sets targets. The add form has no preselected stock ("Choose…") |
| I-10 one group per company; fossil capacity not shown | **Not changed (idea)** | Siemens Energy and GE Vernova are still all "Wind". Enphase's microinverters add nothing. RWE's note says "gas excluded", but no company shows its fossil share |
| I-11 no impact per euro on company pages or in the list | **Not changed (idea)** | Company pages show GW and market value but no "per €1,000". The watchlist has no capacity column and no "in my portfolio" mark |
| I-12 scatter of analyst upside against pipeline | **Partly** | Square-root axis. Companies without a pipeline are left out, and the page says so ("Shows 1 of 36 companies: the rest…"). The page's headline chart is still analyst upside |
| I-13 "Source: ." with no reason | **Fixed, generic** | "No sourced capacity figures for this company yet: Leyden quotes only the company's own reports and has not found them in one." It gives no reason per company, such as Iberdrola blocking downloads |
| I-14 per-person benchmark flatters | **Fixed** | "Your stake in owned capacity, against the 2030 target per person". The bar is capped, the text reads "Above an equal share", and a framing line says most capacity is not owned through listed shares. See I2-2 for what now drives it |
| I-15 projection column on the first screen | **Not changed (low)** | It is still the third column at the top on desktop, and its labels sit above the watts line in each row (I2-5) |

## New findings

### I2-1 (medium): the pipeline total adds owners' project pipelines to makers' order backlogs

- **What the persona sees.**
  - Server C: "10.4 kW in their project pipelines or order backlogs". Of that, 8.65 kW is First Solar's contracted
    module backlog; NextEra and RWE add 1.7 kW of projects.
  - Server A, mock: 22.6 kW, from the same mix of backlogs and projects.
- **Why it matters.**
  - A turbine or module in a maker's backlog becomes part of some owner's project once it is installed. This is
    the double count the owner ruled out for owned capacity and shipments, and the methods sentence ("the same
    panel would otherwise count twice") applies here too.
  - The pipeline figure also has the same bias toward makers that the ranking just lost: one maker's backlog
    dwarfs a utility's pipeline.
- **Where.**
  - `src/lib/domain/lookthrough.ts:120`: `pipelineW` is summed for every group.
  - `LookThroughPanel.svelte:91`.
  - `/sources`: the maker example does not mention the backlog.
- **Fix.**
  - Split the figure into `pipelineW`, for owners' projects under construction or in development, and
    `backlogW`, for makers' order backlogs, using `builtKind(c.group)` as `stakeIn` already does for owned and
    shipped.
  - Show the two apart: "in owners' project pipelines" and "in makers' order backlogs".
  - Per holding the line already says "pipeline". Name it "order backlog" for makers.
  - Add one sentence to the maker example in the methods.

### I2-2 (medium): Brookfield's consolidated figure dominates the owned total, the benchmark and the ranking, and the holding row does not say so

- **What the persona sees.** On server C, with my assumed BEP market value of $8 bn:
  - Brookfield is 6% of the portfolio (€2,497) but gives "10.4 kW owned", which is 76% of the 13.7 kW headline.
  - It also drives the per-person figure ("1007% of 1.36 kW") and most of the ranking value.
  - The company page says "consolidated (all of each plant it controls, including its institutional partners'
    shares)", but the portfolio row says only "10.4 kW owned".
- **Why it matters.**
  - The owner decision made owned capacity the only ranked measure. The bias that favoured makers in round 1 now
    favours whichever owner reports on the most generous basis.
  - Brookfield's consolidated figure is about three times its own share **(open)**.
  - A second issue may make it larger. The economic interest in Brookfield Renewable is split between two
    listings, BEP units and BEPC shares, so dividing by the BEP units' market value alone may overstate the stake.
    The owner should check which market value Alpha Vantage gives for BEP.
- **Where.**
  - `src/routes/portfolio/+page.svelte:108` (`holdingLine`) and `lookthrough.ts:228-248`.
  - `data/company-capacity.csv:30`.
- **Quick fix (presentation only, does not settle the open item).**
  - Add a short basis tag to the holding line when the figure's note says so: "10.4 kW owned (consolidated: includes
    partners' shares)", "pro rata", "lower bound". A `basis` column in `company-capacity.csv`, or a flag derived
    from the note, would carry it.
  - In the ranking methods, say that consolidated figures count partners' shares.
  - The decision on how Brookfield should count stays with the owner.

### I2-3 (low): with a real provider, the ranking places European and Hong Kong portfolios lower by construction, and the ranking page does not say so

- **What happens.** A holding without a market value adds 0 W but stays in the "per €1,000 of the whole
  portfolio" denominator. The persona's Vestas, Ørsted, Iberdrola, BYD and Prysmian (€15k) drag their value down
  for every user on those exchanges. Methods covers this in general terms, but the ranking page says nothing.
- **Where.** `src/routes/ranking/+page.svelte:39-42`.
- **Fix.**
  - Add one sentence: "Holdings the market data provider gives no market value for count as 0 W."
  - Next to "Your value", add "(x% of your portfolio has no market value)", computed from data the owner already
    has.

### I2-4 (low): on a phone the impact figure comes after the whole holdings list

- **What the persona sees.** With 15 holdings, "5.49 kW" sits about 2,900 px down a 6,100 px page, three and a half
  screens on a Pixel 7. The one-line summary ("5.49 kW owned · 16.1 kW shipped a year · 81% in the transition")
  also comes after the list. Putting holdings first suits editing, but a returning visitor wants the number.
- **Where.** `HoldingsEditor.svelte:209`; `.summary` is shown on phones only (`:350`, `:470`).
- **Fix.** On phones, render the existing summary line above the list, under the "Holdings" heading.

### I2-5 (low): in each holding row the projection label comes before the watts

- **What the persona sees.** Each row reads: name, then the projection label in navy (e.g. "Analyst target ≥15%
  above price"), then the share, then the watts in fine print. For an impact-first page, the analyst projection is
  the most prominent fact about each holding.
- **Where.** `HoldingsEditor.svelte:188-190`.
- **Fix.** Order the row as name, watts line, share, projection label. Give the watts line the badge's weight and
  the label the fine style.

### I2-6 (low): the no-market-value warning mixes permanent and temporary gaps

- **What the persona sees.** "11 holdings (€30,948) have no market value from the market data provider". Five of
  them are on exchanges that will never be covered. The rest are waiting for data.
- **Where.** `LookThroughPanel.svelte:56-62`; `lookthrough.ts:205-208` counts both kinds together.
- **Fix.** Count `exchange-not-covered` separately: "5 (€14,973) are on exchanges the provider does not cover
  (Copenhagen, Madrid, Hong Kong, Milan); 6 are waiting for data."

### I2-7 (low): the mock provider breaks the capacity rules the real figures follow

- **What the persona sees.** In the demo:
  - Prysmian (grid) adds "61 W pipeline".
  - Ørsted, NextEra and RWE (owners) add "Wh storage a year".
  - Siemens Energy adds "4.13 kW shipped a year".

  With real figures, grid and storage pipelines are 0 by rule, owners have no storage figure, and Siemens Energy is
  "No data". The demo teaches patterns the real site never shows.
- **Where.** `src/lib/server/market/mock.ts:118-132` against `domain/capacity.ts` (`companyCapacity`).
- **Fix.** Pass the generated figures through the same group rules: 0 where a figure does not apply.

## Quick wins (small, no new data)

1. I2-1: split pipeline from order backlog, and add one sentence to the methods.
2. I2-2: add a basis tag ("consolidated", "pro rata", "lower bound") to the holding line and in the ranking methods.
3. I2-3: one sentence on the ranking page, and the no-market-value share next to "Your value".
4. I2-4: the summary line above the list on phones.
5. I2-5: watts before the projection label in each row.
6. I2-6: count uncovered exchanges separately in the warning.
7. I2-7: apply the capacity rules to mock figures.
8. I-6 (round 1, still open): match ISIN first, and add legal-name aliases (CATL).

## Ideas for the owner

1. **Brookfield basis (open).** Pro rata, or consolidated divided by about 3, before the ranking goes live with
   real data. Also decide which market value stands for an entity listed as both BEP and BEPC.
2. **UCITS twins (open).** Now that the silent ICLN proxy is gone, the importer could at least say: "UCITS ETF:
   not looked through yet. Its US twin ICLN follows the same index and is in Leyden's list."
3. **Impact per €1,000 on company pages and in the watchlist (I-11).** Show owned and shipped apart. This is the
   persona's main comparison. It is informational, but it ranks stocks, so it needs a judgement on whether it nudges.
4. **More country rows where reports state them.** Country rows from NextEra's 10-K (US and Canada), First Solar's
   10-K (sales by geography) and Brookfield's 20-F (where countries are named, not regions) would cut "Not split by
   country" from 69% for this persona.
5. **A clean share of owned capacity (I-10)** from the same documents already cited (the RWE capacity release, the
   Enel results, the NEE 10-K).
6. **"What changed since your last visit"**, computed in the browser. This is still the only weekly hook.
7. **A globe overlay of "where my companies build"** from `company-countries.csv`, kept client-side.

## Would this persona come back?

Yes, each quarter and when annual reports come out. They can now:

- check every holding;
- see why a holding adds nothing;
- read the formula;
- trust that "No data" means no data.

Remaining blockers:

- With Alpha Vantage, a third of a European portfolio sits at 0 W **(open)**.
- Brookfield's consolidated figure decides the ranking **(open)**.
- Nothing tells a returning user what changed.

## Open items touched

| Item | Where it shows up |
| --- | --- |
| Makers' shipments | Settled for owned capacity. The pipeline total still mixes the two kinds (I2-1) |
| Broad and UCITS ETFs | The UCITS ETF now shows as "Not in Leyden's list" with no reason (idea 2) |
| Alpha Vantage | Coverage gaps are worded correctly now. They still lower the ranking for European portfolios (I2-3) |
| Company figures, Brookfield consolidated | Now the largest single distortion in the owned figures (I2-2) |

The code does not contradict CLAUDE.md on any of them.

## Screenshots

- [av-desktop-portfolio-top](investor/av-desktop-portfolio-top.jpg): server C. Watts per holding, zero reasons, and
  Brookfield giving 10.4 kW owned.
- [av-desktop-company-VWS](investor/av-desktop-company-VWS.jpg): uncovered exchange wording and the country split.
- [mock-phone-lookthrough](investor/mock-phone-lookthrough.jpg): owned and shipped kept apart, and the benchmark
  framing.
- [mock-desktop-mix-regions](investor/mock-desktop-mix-regions.jpg): neutral starting values and the weighted
  regions.
- [mock-desktop-ranking](investor/mock-desktop-ranking.jpg): owned-only ranking with 21 public accounts.
