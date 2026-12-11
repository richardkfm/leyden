# Product usefulness review, round 4: the eco-conscious stock picker

Date: 2026-12-10. Reviewer role: product usefulness. HEAD `a88401b`. Line numbers refer to that commit.

## Method

The persona is the same as in rounds 1 to 3: a private investor in Europe with an eco goal (money where wind, solar
and storage get built, and how much) and a money goal (risk, returns, costs, diversification, keeping track). They
hold 13 clean-energy stocks, one UCITS ETF and cash, €42,933 in total, imported from
`docs/reviews/review-2026-12/investor/persona-degiro.csv`.

| Server | Port | Set-up |
| --- | --- | --- |
| A | 4810 | Mock provider, database `inv4_rev`. I imported the file, signed in through `/auth/test-link`, saved the portfolio, made it public with the mix shown, added the 24 `dev_seed_*` accounts and read `/ranking` and `/api/ranking` |
| B | 4811 | Alpha Vantage, a copy of `tests/fixtures/alphavantage-cache.json`, 0 calls, no database. The fixture figures are made up. Only FSLR and BEP have a market value |
| C | 4812 | As B, but with Brookfield's market value in my copy of the fixture halved from $20 bn to $10 bn, to see what a 50% fall in the unit price does. The $10 bn is my assumption, not site data |

Desktop (1360x900) and Pixel 7. Pages read: `/`, `/portfolio`, `/companies`, `/companies/{BEP, FSLR, NEE, ENR, RWE,
2208, ICLN, TAN}`, `/sources#methods-lookthrough`, `/ranking`, `/account`. Code read: `domain/lookthrough.ts`
(`Holding`, `stakeIn`), `domain/brokercsv.ts`, `domain/capacity.ts` (`METRIC_TEXT`), `server/ranking.ts`,
`server/market/alphavantage.ts`, `data/company-capacity.csv`, `data/world.csv`.

## Verdict

**Round-3 fixes hold.** I3-1 is fixed: Goldwind's page shows its countries as chips and no owned-capacity chart. I3-2
(fund lines tagged "partly") and round-3 idea 1 ("Of which 4.16 kW from consolidated figures, which include partners'
shares") are in. Nothing reads as advice. The disclaimer is on every investment view I opened.

This round I looked at the product over time and from the money side, which earlier rounds did not. That turned up
one high and two medium findings, all about what the headline number really measures:

- The portfolio stores euro amounts, not units. A share price fall raises the persona's owned watts and their rank,
  though they did nothing (I4-1).
- Watts per euro divides capacity by the value of the shares alone. It favours companies that are cheap per watt,
  often because of debt or trouble, and nothing says so (I4-2).
- "Clean capacity owned" is wind and solar only. Hydro is left out, but the benchmark and the 11.2 TW target include
  it (I4-3).

### Plain answers

**What can the persona learn here that they cannot easily get elsewhere?** Per holding, how many watts of wind and
solar it owns, ships or plans for them, from the company's own report, with the basis (consolidated, pro rata, lower
bound) and the reason when it adds 0 W. They also see a fund looked through to the builders it holds, and where those
companies build, by country. No broker, fund factsheet or free ESG score gives this in watts with a source per
figure. The globe and the pace chart give the context: 5.16 TW built, 11.2 TW needed by 2030.

**Where it fails the eco goal.**

- With Alpha Vantage, 10 of 15 holdings (€28,451, 66%) add no watts **(open)**.
- Hydro does not count (I4-3).
- The owned figure moves with share prices (I4-1).
- Storage reads "0 Wh" when it is unknown (I4-5).
- "81% in the transition" counts all of Siemens Energy, RWE and NextEra (I-10, round 1, still open).

**Where it fails the money goal.**

- The portfolio never shows what the holdings are worth today (I4-1).
- It shows no concentration, overlap with funds, currency mix or fund costs (I4-6).
- Market values and analyst figures carry no date (I4-4).

The money goal gets price charts, analyst counts and projection labels. Those are signals about the future, not
about the persona's own risk.

**Where the two goals pull against each other.**

- The ranking and the look-through reward the most watts per euro of share value. That is the same as "cheapest per
  watt", which a value investor reads as a buy screen and which leans toward indebted or falling companies (I4-2).
- `/companies` leads with analyst upside against pipeline and a watchlist of price changes and projection labels.
  The eco figures are only on each company page (I-11 and I-12, round 1, still open).

**Is anything misleading?**

- Yes: the owned headline, the benchmark ("305% of 1.36 kW. Above an equal share.") and the rank all rise when the
  persona's stocks fall (I4-1, I4-2).
- The benchmark compares wind and solar with all renewables (I4-3).
- Stale market values are shown as current (I4-4).
- The kinds of figures are kept apart well: owned and shipped are never added, and basis tags are shown. The
  pipeline mix stays **(open)**.

**Single most valuable next feature.** Hold units, and date everything. The broker import already carries the
quantity (`Menge`). Store it, value each holding at the latest price, and show one dated line: "Since <date>: value <x>% (prices),
owned watts unchanged; <company>'s new report added <n> GW" (a template, not real figures). Everything is computed in the browser, so
nothing new leaves it. This one change:

- makes the owned watts depend only on what the persona holds and what the companies report, not on prices;
- gives the money goal a current total;
- gives the persona the honest reason to come back that rounds 1 to 3 asked for ("what changed").

It stays informational.

## Findings

| ID | Severity | Where | Summary | Kind |
| --- | --- | --- | --- | --- |
| I4-1 | high | `src/lib/domain/lookthrough.ts:21-25,143-145`, `brokercsv.ts:210`; `/portfolio`, `/ranking`, both viewports | Holdings are fixed euro amounts, so owned watts, the benchmark and the rank go up when share prices fall, and the total never follows prices | clear fix |
| I4-2 | medium | `/ranking`, `/sources#methods-lookthrough`, `lookthrough.ts:145` | Watts per euro divides capacity by share value alone: it rewards debt and falling prices, and reads like a "cheap per watt" screen. Not disclosed | owner decision (method); the disclosure is a clear fix |
| I4-3 | medium | `capacity.ts:48`, `data/company-capacity.csv` (BEP, ENEL, RWE notes), `/portfolio` benchmark, company pages | "Clean capacity owned" is wind and solar only; hydro is excluded, but the label says "clean" and the benchmark and 11.2 TW target include hydro | clear fix (labels); owner decision to count hydro |
| I4-4 | low | `/companies/[ticker]` key figures, `/portfolio`; `alphavantage.ts:142,234` | Market value and analyst figures carry no date and are served at any age | clear fix |
| I4-5 | low | `/portfolio` look-through panel (Alpha Vantage), both viewports | "0 Wh of battery storage a year" when every storage holding lacks a market value: unknown reads as none | clear fix |
| I4-6 | low | `/portfolio` | No money-side view of the portfolio: no exposure per company (direct and through funds), no currency mix, no concentration | owner decision (scope) |

## I4-1 (high): holdings are fixed euro amounts, so owned watts and the rank rise when share prices fall

- **What the persona sees.**
  - On server B, Brookfield (100 units, €2,497 at import) reads "4.16 kW owned (consolidated, includes partners'
    shares)". The headline is 4.16 kW and the benchmark "305% of 1.36 kW. Above an equal share."
    ([B](investor/av-desktop-lookthrough.jpg)).
  - On server C the only change is Brookfield's market value, halved as after a 50% price fall. The line reads
    "8.31 kW owned", the headline 8.31 kW and the benchmark "610% of 1.36 kW". The total still reads "€42,933 total
    entered" ([C](investor/av-bep-half-desktop-lookthrough.jpg),
    [row](investor/av-bep-half-desktop-row-BEP.jpg)).
  - The persona holds the same 100 units in both cases. They own the same slice of Brookfield. Leyden says they own
    twice as much.
- **Why.**
  - `Holding` is `{ ticker, amount, label? }` (`lookthrough.ts:21-25`).
  - The stake is `amount / market value` (`lookthrough.ts:145`), with `amount` fixed at the moment of entry and the
    market value from today's cache.
  - The broker import drops the quantity column: `NOT_AMOUNT_HEADER` lists `quantity`, `shares`, `anzahl`
    (`brokercsv.ts:210`). The persona's DEGIRO file has `Menge`.
  - The ranking runs the same look-through on saved portfolios with current snapshots (`server/ranking.ts:15`). A
    portfolio saved months ago ranks higher the further its stocks have fallen since.
- **Steps.** Import the persona file on server B and note Brookfield's line. Halve `overview.BEP.data.marketCap` in a
  copy of the fixture, start a second server on it, import again, compare.
- **Why it matters.**
  - The headline "How much of the power shift do you own?" should change only when the persona trades or a company
    reports. Here it swings with prices: a bad month looks like an eco win.
  - The rank rewards losses.
  - For the money goal, "€42,933 total entered" is the only total, and it is never today's value. Nothing on
    `/portfolio` says when the amounts were entered. `/account` shows "Saved 10 Dec 2026" only for the account copy.
- **Suggested fix.**
  - Keep the units: read the quantity column in the import, let manual entry take units or an amount, and store
    units (format `v: 3`; `v: 2` copies stay as amounts).
  - Value each holding at the latest price. The stake becomes units × price ÷ market value, the same formula with a
    current amount, so the owned watts no longer move with the price.
  - Until then, date the amounts ("Amounts as entered on 10 Dec 2026") and add one sentence to the methods: "Amounts
    are not updated with prices: if a share price falls, the same euros buy a bigger slice, and your watts rise."

## I4-2 (medium): watts per euro rewards debt and falling prices, and reads like a "cheap per watt" screen

- **What the persona sees.** `/ranking` heads "Most owned clean watts per €1,000 invested", highest first
  ([ranking](investor/mock-desktop-ranking.jpg)). The methods say: "Your stake in a company is the amount you
  hold divided by the company's market value" ([methods](investor/mock-desktop-methods-lookthrough.jpg)).
  Neither page says what moves the number.
- **Why.**
  - A company's watts per euro is its owned capacity divided by the value of its shares. Plants are paid for with
    debt as well as equity, but here all the capacity is put on the shares.
  - Two companies with the same plants and the same enterprise value score differently: the one with more debt
    (smaller equity) gets more watts per euro.
  - A company whose share price fell because the market fears for it scores better too.
  - So the ranking's top places go to the portfolios with the most capacity per euro of equity. That is an inverse
    price-per-watt multiple, and value investors use it as a screen.
  - The ranking states no buy signal, but the persona chasing a higher rank is nudged toward indebted or troubled
    companies. This is where the eco goal pulls against the money goal, and the page does not say so.
- **Steps.** Read `/ranking` and `/sources#methods-lookthrough`. Server C (I4-1) shows the price effect.
- **Why it matters.** The ranking is the only public, comparative figure. It should not quietly reward leverage or
  falling prices. This does not depend on I4-1: units-based holdings remove the swing in a holder's own watts, but
  watts per €1,000 still divides by the current price.
- **Suggested fix.**
  - Clear fix: one sentence on `/ranking` and in the methods. "Watts per euro is higher for companies whose shares
    are cheap compared with what they own, for example because they carry more debt or their price has fallen. It
    measures capacity per euro, not value for money."
  - Owner decision: divide by enterprise value (market value plus net debt) instead of market value. That needs a
    sourced net debt figure per company, from the same annual reports or the provider's balance sheet. It changes
    the decided formula in CLAUDE.md, so it is the owner's call. Do not add debt figures without a source.

## I4-3 (medium): "Clean capacity owned" is wind and solar only, but the benchmark and the target include hydro

- **What the persona sees.**
  - `/companies/BEP` shows "Clean capacity owned 30.7 GW (consolidated, includes partners' shares)". The note under
    it says "hydro 8.5 GW, distributed solar and storage excluded"
    ([BEP](investor/av-desktop-company-BEP.jpg)).
  - Enel's row excludes "hydro 28.3 GW, geothermal". RWE's excludes "hydro, biomass".
  - The label everywhere is "Clean capacity owned" (`capacity.ts:48`). The portfolio headline says "of clean capacity
    owned by the companies you hold".
  - The benchmark divides 11.2 TW by 8.2 billion people. The home page says "The world built 5.16 terawatts of
    renewables. It needs 11.2 by 2030". Both are IRENA's all-renewables totals, hydro included (`data/world.csv`).
  - The methods give wind and solar only in the NextEra example ("owns 40.8 GW of wind and solar"), not as a rule.
- **Why it matters.**
  - The persona's own figure and the benchmark measure different things. The benchmark side is larger, so the
    comparison is conservative, but it is not like for like.
  - In the ranking and in look-through, a hydro-heavy owner counts for less than its renewable capacity. For Enel,
    the excluded hydro (28.3 GW) is about as large as the counted wind and solar (29.2 GW).
  - A persona choosing between a hydro utility and a wind developer gets a skewed comparison, and the word "clean"
    hides it.
- **Steps.** Open `/companies/BEP`, read the note. Compare with the home headline and the benchmark line on
  `/portfolio`.
- **Suggested fix.**
  - Clear fix: call the figure what it is. "Wind and solar owned" in `METRIC_TEXT`, the portfolio headline, the
    ranking and the methods. Add one methods sentence: "Hydro, geothermal and bioenergy are left out; the 2030
    target and the per-person benchmark include them."
  - Owner decision: count hydro where the report gives it. The notes already quote it for Brookfield and Enel. This
    would change what "owned" means, so it is for the owner.

## I4-4 (low): market values and analyst figures carry no date and are served at any age

- **What the persona sees.** `/companies/FSLR` on server B: "$205.00 … latest, 27 Nov 2026" next to the price, but
  "Market value, USD $25.0 bn" and "Mean $260.00" with no date
  ([FSLR](investor/av-desktop-company-FSLR.jpg)). The fixture's overview is from 4 Dec 2026. The portfolio
  shows no market-data date at all.
- **Why.** `MAX_AGE` (`alphavantage.ts:142`) only orders the refresh queue (`:234`). Nothing stops an old entry from
  being served. On a free key, overviews refresh about every 10 days by design (CLAUDE.md). If the key lapses or a
  symbol keeps failing, months-old market values drive the look-through and the ranking with no warning.
- **Why it matters.** Every owned watt is divided by a market value. The persona cannot tell whether a figure is from
  this week or from last quarter. The analyst label compares a target and a price fetched on different days.
- **Suggested fix.**
  - Show "Market value as of 4 Dec 2026" and "Targets as of …" in the key figures.
  - Show one line under the look-through headline: "Market values from 27 Nov to 4 Dec 2026".
  - Treat entries older than a set age (for example 30 days) as "No data", with the reason given.

## I4-5 (low): "0 Wh of battery storage a year" when the storage is unknown, not zero

- **What the persona sees.** Server B, both viewports: "0 Wh of battery storage a year"
  ([phone](investor/av-phone-lookthrough.jpg)). The persona's storage holdings are Enphase ("no market data
  … yet"), BYD (Hong Kong, not covered) and CATL ("Not in Leyden's list" by its legal name, I-6). On the mock server
  the same portfolio shows 9.12 kWh.
- **Why it matters.** The persona bought those three for storage. "0 Wh" reads as "your storage companies store
  nothing". The no-market-value note under the owned figure is about watts and does not name storage.
- **Suggested fix.** When no holding with a figure for a metric has a market value, show "No data" with "3 storage
  holdings have no market value" instead of 0. When only some do, add "from 1 of 3 holdings". Use the same rule for
  the pipeline figure.

## I4-6 (low): no money-side view of the portfolio

- **What the persona sees.** `/portfolio` gives watts, the transition share, the mix by area and the regions. It does
  not show:
  - how much of the portfolio sits in one company, counting what they hold directly and through funds;
  - the currency mix: the persona holds DKK, USD, HKD and EUR listings;
  - the largest positions.
- **Why it matters.** The money goal is diversification and keeping track. Leyden already has what it needs:
  `fund-holdings.csv` gives each fund's weights, `companies.csv` gives each listing's currency. A persona holding
  ICLN and First Solar cannot see that ICLN adds 7.5% of itself in First Solar on top of the direct holding.
- **Suggested fix.** A small "Exposure" panel, computed in the browser:
  - the top companies, direct plus through funds, as a share of the portfolio;
  - the currency mix by listing.

  No amounts leave the browser, and it gives no advice. It widens the product beyond watts, so it is the owner's
  call.

## Earlier items that still hurt the persona (one line each)

- **(open)** Alpha Vantage coverage: 10 of 15 holdings (€28,451, 66%) add no watts. 5 are on exchanges it never covers.
- I-6 (round 1): CATL still imports as "CONTEMPORARY AMPEREX TECHNOLOGY CO LTD — Not in Leyden's list". "Imported 15
  holdings: 12 recognised, 3 not in Leyden's list".
- I-10 (round 1): "81% of your money is in the transition" counts all of Siemens Energy, RWE and NextEra.
- I-11 and I-12 (round 1): `/companies` still leads with analyst upside and price changes, with no eco figure in the
  watchlist.
- No regressions found. I3-1 is fixed (Goldwind shows country chips only), and the consolidated line under the
  headline works.

## Open items touched

| Item | Where it shows up | Code against CLAUDE.md |
| --- | --- | --- |
| Pipeline mix | "8.65 kW in their project pipelines or order backlogs" is First Solar's module backlog alone | Consistent |
| Broad and UCITS ETFs | The UCITS ETF is "Not in Leyden's list: counted as 0 W" | Consistent |
| Alpha Vantage | Copenhagen, Madrid, Hong Kong and Milan holdings are 0 W, with the reason given | Consistent |
| Company figures (consolidated) | Brookfield gives 100% of the owned headline on server B, named in the line under it | Consistent |

## Screenshots (investor/, 10 files)

- [av-desktop-lookthrough](investor/av-desktop-lookthrough.jpg): 4.16 kW, 305% (I4-1).
- [av-bep-half-desktop-lookthrough](investor/av-bep-half-desktop-lookthrough.jpg): the same holdings with Brookfield's market value halved: 8.31 kW, 610% (I4-1).
- [av-desktop-row-BEP](investor/av-desktop-row-BEP.jpg) and [av-bep-half-desktop-row-BEP](investor/av-bep-half-desktop-row-BEP.jpg): the holding line before and after (I4-1).
- [mock-desktop-ranking](investor/mock-desktop-ranking.jpg): the ranking text, persona rank 8 of 21 at 128 W (I4-2).
- [mock-desktop-methods-lookthrough](investor/mock-desktop-methods-lookthrough.jpg): the stake definition, no word on debt or prices (I4-2).
- [av-desktop-company-BEP](investor/av-desktop-company-BEP.jpg): "Clean capacity owned" with hydro excluded (I4-3).
- [av-desktop-company-FSLR](investor/av-desktop-company-FSLR.jpg): a dated price, an undated market value and target (I4-4).
- [av-phone-lookthrough](investor/av-phone-lookthrough.jpg): "0 Wh of battery storage a year" (I4-5).
- [av-phone-portfolio-top](investor/av-phone-portfolio-top.jpg): the phone view of the summary.
