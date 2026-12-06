# Product usefulness review, round 3: the eco-conscious stock picker

Date: 2026-12-06. Reviewer role: product usefulness. HEAD `fe53128`. Line numbers refer to that commit.

## Method

The persona and portfolio are the same as in rounds 1 and 2. They hold 13 clean-energy stocks, one UCITS ETF and
cash, €42,933 in total, imported from
`docs/reviews/review-2026-12/investor/persona-degiro.csv`.

| Server | Port | Set-up |
| --- | --- | --- |
| A | 4720 | Mock provider, database `inv3_rev`. I imported the file, signed in through `/auth/test-link`, saved the portfolio, made it public with the mix shown, added the 24 `dev_seed_*` accounts and read `/ranking` |
| B | 4721 | Alpha Vantage, a copy of `tests/fixtures/alphavantage-cache.json`, 0 calls. Only FSLR has a market value |
| C | 4722 | Alpha Vantage, 0 calls, database `inv3_rev`. This is my round-2 copy of the fixture with made-up market values for NEE ($150 bn), BEP ($8 bn), RWE (€30 bn), NDX1 (€5 bn), ENPH ($5 bn) and ICLN ($1.5 bn). I used it to see basis tags on real figures. The values are my assumptions, not site data |

I tested on a desktop (1360x900) and a Pixel 7. Pages read: `/portfolio`, `/companies`, `/companies/{BEP, RWE, NEE,
ORSTED, 1211, EDPR, 2208, FSLR}`, `/sources#methods-lookthrough`, `/ranking`, `/account` and `/api/ranking`.
Code read: `domain/capacity.ts` (`basisLabel`, `figureBases`), `domain/lookthrough.ts` (`holdingLine`),
`domain/countrysplit.ts`, `routes/portfolio/+page.server.ts` and `routes/companies/[ticker]/+page.svelte`.

## Verdict

**The area is clean: no high or medium findings.** The two medium findings from round 2 are settled. I2-1 is now an
owner **(open)** item, and the code matches what CLAUDE.md says about it. I2-2 is solved by the basis tags. All five
low findings from round 2 are fixed.

The basis tags are understandable and honest:

- On the holding line they read "10.4 kW owned (consolidated, includes partners' shares)", "1.33 kW owned (pro rata)"
  and "740 W pipeline (pro rata)". The longer wording appears only the first time a consolidated tag is shown.
- Company pages carry the same tag under the key figure. BYD shows "60.0 GWh (lower bound)".
- The methods and the ranking page both say what each tag means. They also say that a consolidated figure "can
  overstate a holder's share".
- Every `owned_gw` row in `company-capacity.csv` has a basis. Mock figures carry no tag, which is right because
  they are generated.

Nothing reads as advice. The projection labels, the rating counts, the starting mix and the ranking wording are
unchanged from round 2 and are neutral. The disclaimer appears on every investment view I opened.

The persona's experience is now coherent. On a phone the summary comes first, then each holding line: watts with
basis, share, and projection label last. Zero reasons tell exchanges that are never covered apart from data that may
still come. The ranking shows what share of the portfolio has no market value. Two low findings and some ideas remain.

## Round-2 findings

| ID | Status | Evidence |
| --- | --- | --- |
| I2-1 pipeline adds owners' projects to makers' backlogs | **Owner (open), consistent** | Server C: "10.4 kW in their project pipelines or order backlogs". First Solar's line reads "8.65 kW pipeline". This matches the first **(open)** item in CLAUDE.md. Not re-reported |
| I2-2 Brookfield's consolidated figure undisclosed on the holding line | **Fixed (owner decision: counts as reported, tagged)** | Server C, Brookfield row: "10.4 kW owned (consolidated, includes partners' shares)" ([phone row](investor/avC-phone-row-BEP.jpg)). The company page shows "30.7 GW (consolidated, includes partners' shares)" ([BEP](investor/avC-phone-company-BEP.jpg)). The ranking and methods text: "Figures count as each company reports them; a tag … says when a figure is consolidated (it includes partners' shares, so it can overstate a holder's share), pro rata or a lower bound". NEE and RWE show "(pro rata)" on owned capacity and RWE also on its pipeline. Brookfield still gives 76% of the owned total, and the persona ranks 1st with 320 W/€1k. The tag discloses this as the owner decided |
| I2-3 ranking does not say that holdings without a market value lower the value | **Fixed** | `/ranking` (server C): "Holdings the market data provider gives no market value for add 0 W but still count in the euros, so they lower a portfolio's value." Under "Your value: 320 W, rank 1 of 23…" it adds "42% of your portfolio has no market value from the market data provider." ([ranking](investor/avC-desktop-ranking.jpg)) |
| I2-4 impact figure below the list on phones | **Fixed** | Pixel 7: "13.7 kW owned · 5.32 kW shipped a year · 81% in the transition" sits under the Holdings heading, above the first row (y = 681 px; the list starts at 539 px with the heading) ([phone top](investor/avC-phone-portfolio-top.jpg)) |
| I2-5 projection label before the watts | **Fixed** | Each row now reads: name, watts line (bold), "% of portfolio", projection label last in fine print ([desktop](investor/avC-desktop-portfolio-top.jpg)) |
| I2-6 permanent and temporary market-value gaps mixed | **Fixed** | Server B: "11 holdings (€30,948) have no market value…: 5 (€14,473) are on exchanges the provider does not cover (Copenhagen, Madrid, Hong Kong, Milan), 6 may get one later." Server C: "6 holdings (€17,973)… 5 (€14,473)…, 1 may get one later." The sums match the rows |
| I2-7 mock breaks the capacity rules | **Fixed** | Mock: Prysmian is "0 W: builds no generation or storage of its own". Owners (Ørsted, NextEra, RWE, Brookfield) show no storage. Enphase shows storage only. Mock lines have no basis tag (`+page.server.ts:36`) |

Round-1 items that the round-2 report left open have not changed: I-6 (CATL imports as "Not in Leyden's list" by
its legal name, and ISINs are ignored, `brokercsv.ts:199`), I-10, I-11 and I-12. They are listed under ideas, not
re-reported.

## New findings

### I3-1 (low): Goldwind's page charts 10.0 GW of owned capacity by country, but that figure is in neither the key figures nor the look-through, and its basis is not shown

- **What the persona sees** on `/companies/2208`
  ([screenshot](investor/avC-desktop-company-2208.jpg)):
  - The key figures list only "Shipped a year 26.6 GW" and "Pipeline or backlog 39.5 GW".
  - Under "Countries active", the page shows a chart headed "Clean capacity owned on 31 Dec 2025, by country", with
    China at 9.5 GW and 433 MW not split by country. Below it: "Total 10.0 GW, as reported: grid-connected wind
    farms, attributable capacity."
  - The CSV row is `pro_rata`, but no "(pro rata)" tag appears, because the tag is drawn only in the key figures.
  - A holding in Goldwind adds shipped watts only. Its 10 GW of owned wind farms count as 0 W owned, and nothing on
    the page says so.
- **Why it matters.**
  - This is the only company where the country chart is drawn from a figure the page otherwise leaves out.
    `company-countries.csv` has an `owned_gw` split for 2208, while the group (`win`) uses `shipped_gw_per_year`.
  - A persona comparing owners per euro would wonder why a 10 GW owner adds nothing owned.
  - This was not caused by the round-3 work; the data rows date from 2026-12-04. Today it is mostly hidden, because
    Alpha Vantage does not cover Hong Kong.
- **Where.**
  - `src/lib/domain/countrysplit.ts:24-45`: `countrySplits` draws every metric that has country rows.
  - `routes/companies/[ticker]/+page.svelte:32,148-153`: the key figures and tags cover only the group's metrics.
- **Fix, either of:**
  - Draw country splits only for metrics shown in the key figures. This drops Goldwind's chart and keeps its
    countries as chips.
  - Or keep the chart and add the figure to the key figures as "Clean capacity owned 10.0 GW (pro rata)" with one
    line: "Not counted in look-through: Leyden counts a wind maker's turbines shipped." Put the basis tag in the
    split's total line as well.

### I3-2 (low): a fund's holding line never carries a basis tag, though its owned watts can come from consolidated figures

- **What happens.** `lookthrough.ts:235` sets `basis` to `undefined` for funds. ICLN holds China Three Gorges (0.79%,
  `consolidated`), NTPC Green (0.22%, `consolidated`) and EDP Renováveis (0.87%, `consolidated`). Alpha Vantage covers
  Shanghai and BSE. Once their market values are cached, most of ICLN's "owned" watts will come from consolidated
  figures, and the ICLN line will show no tag.
- **Status.** I could not show this with the fixture: with my server-C values, no consolidated holding of ICLN has a
  market value. It is a gap in "the tag shows on holding lines", not a wrong number. The methods text covers it in
  general terms.
- **Fix.** Give the fund line a tag when any looked-through holding that adds owned watts has a consolidated figure.
  For example: "120 W owned (partly consolidated)". Or add a line on the fund page saying which holdings' figures are
  consolidated.

## Ideas for the owner (not defects)

1. **Show the consolidated share in the headline.** The decision is to count consolidated figures as reported, with
   tags on lines and pages, and the code does that. In the persona's server-C portfolio, though, Brookfield gives
   10.4 of the 13.7 kW headline, "1007% of 1.36 kW", and rank 1. The holding line is the only nearby disclosure. One
   fine line under the headline, "of which 10.4 kW from consolidated figures (includes partners' shares)", would
   keep the number and make its make-up visible where the eye lands. It is the same pattern as the existing
   no-market-value line.
2. **Brookfield basis (open, unchanged).** Decide whether a pro-rata figure, or the BEP/BEPC market value question
   from round 2, should change Brookfield's weight before the ranking goes live with real data. The ranking is now
   the place where one consolidated figure decides the order.
3. **Import by ISIN and legal-name aliases (I-6, round 1).** CATL still arrives as "CONTEMPORARY AMPEREX TECHNOLOGY
   CO LTD — Not in Leyden's list". The UCITS ETF row could say why it is not looked through and name ICLN as its US
   twin (UCITS is **(open)**).
4. **Impact per €1,000 on company pages and in the watchlist (I-11),** owned and shipped apart. It is still the
   persona's main comparison. It ranks stocks, so it needs a judgement on whether it nudges.
5. **"What changed since your last visit",** computed in the browser. It is still the only reason to come back weekly.
6. **More country rows** from NextEra's, First Solar's and Brookfield's reports. For this persona 69% is still "Not
   split by country".

## Would this persona come back?

Yes, each quarter and when annual reports come out:

- Every holding line now says what it adds, on what basis, or why it adds nothing.
- The methods explain the tags.
- "No data" still means no data.

The remaining blockers are owner items:

- With Alpha Vantage, a third of a European portfolio adds no watts **(open)**.
- The pipeline total mixes owners' projects and makers' backlogs **(open)**.
- Brookfield's consolidated figure leads the owned total and the ranking. This is disclosed now, but not in the
  headline (idea 1).

## Open items touched

| Item | Where it shows up | Code against CLAUDE.md |
| --- | --- | --- |
| Pipeline mix | "…in their project pipelines or order backlogs"; First Solar's line reads "pipeline" | Consistent |
| Broad and UCITS ETFs | The UCITS ETF is "Not in Leyden's list: counted as 0 W" | Consistent |
| Alpha Vantage | Copenhagen, Madrid, Hong Kong and Milan holdings are 0 W, with the reason given | Consistent |
| Company figures (Brookfield consolidated, BYD lower bound) | Tagged on lines and company pages | Consistent |

## Screenshots (round3/investor/, 7 files, 1.1 MB)

- [avC-desktop-portfolio-top](investor/avC-desktop-portfolio-top.jpg): watts lines with basis tags and the split no-market-value note.
- [avC-phone-portfolio-top](investor/avC-phone-portfolio-top.jpg): the summary above the list, and watts before the label.
- [avC-phone-row-BEP](investor/avC-phone-row-BEP.jpg): the consolidated tag on the holding line.
- [avC-phone-lookthrough](investor/avC-phone-lookthrough.jpg): the headline 13.7 kW and 1007% with no basis note (idea 1).
- [avC-phone-company-BEP](investor/avC-phone-company-BEP.jpg): the tag on the company key figure.
- [avC-desktop-ranking](investor/avC-desktop-ranking.jpg): the basis sentence and the no-market-value share.
- [avC-desktop-company-2208](investor/avC-desktop-company-2208.jpg): I3-1.
