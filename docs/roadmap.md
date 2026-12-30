# Roadmap

Written 2026-12-27. Phases 1–4 are built. Direction, set by the owner: Leyden is a
personal tool, free data only, with portfolio coverage and deeper analysis first.

Work one phase at a time and stop for the owner's OK after each. The owner agreed to
the [decisions](#decisions) below on 2026-12-30.

## The main gap

With real market data, a holding counts only if Leyden knows the company's market
value. Alpha Vantage gives one for US listings, and usually not for others. 25 of
the 36 listed companies trade outside the US, so most of a European portfolio can
show 0 W. Fixing this is worth more than any new feature.

The free holdings files of three iShares funds (ICLN, ACWI, IEFA) contain a price
for all 25. Price times a sourced number of shares gives the market value.

## Phase 5: count the whole portfolio

| # | What | Done when | Size |
| --- | --- | --- | --- |
| 5.1 | **Market values outside the US** (decision 1). Add shares outstanding from annual reports to `data/`, and read prices from the three iShares files. | Every listed company with a capacity figure adds watts with the real provider, or says why not | L |
| 5.2 | **ISIN matching** in the broker import, plus the companies' legal names. Today ISINs are ignored. | A German broker file with only ISINs and legal names finds every listed company | S |
| 5.3 | **Store units, not only amounts** (decision 2). Read the quantity column and value it at the latest price. | Owned watts change when you trade or a company reports, not when a price moves | M |
| 5.4 | **UCITS and world ETFs** (decision 3). | The ETFs you hold are looked through, or say why not | M |
| 5.5 | **Missing company figures:** Iberdrola, Siemens Energy, LG Energy Solution. Iberdrola blocks automated downloads, so the owner would need to save the report by hand. | Each has a sourced figure, or a dated note on what was checked | S |
| 5.6 | **Check two basis readings** against the reports: NextEra ("net ownership") and China Three Gorges Renewables ("controlled capacity"). | The owner has confirmed both, with the page quoted | S |

5.1 and 5.2 were built on 2026-12-30; 5.3 uses the prices from 5.1. For 5.3: a depositary
receipt often stands for more or less than one share (three Ørsted receipts make one share),
so units need its ratio. `companies.csv` lists those ISINs without one.

Known traps in 5.1:

- The files' `Price` is in US dollars, even where `Market Currency` says DKK or KRW.
- Match on ticker and exchange together: 1211 is BYD in Hong Kong and a mining company in
  Saudi Arabia.
- BYD and others have shares on two exchanges. Use the total number of shares
  and one listing's price, and say so in the methods.
- The files hold one day's price, so companies on those 11 listings have no price chart.
- BlackRock's website terms (checked 2026-12-30) allow personal downloads but no
  automated copying or republishing. So the owner downloads the files into `prices/`
  and Leyden only reads them. They are never committed.
- Alpha Vantage already has prices for Xetra, Shanghai, Shenzhen and India (14 of the
  25). Those need only the share counts; the files are for the other 11.

## Phase 6: understand the portfolio

| # | What | Done when | Size |
| --- | --- | --- | --- |
| 6.1 | **Split the pipeline figure** (decision 4) into owners' projects and makers' order backlogs. | The two are never added together | S |
| 6.2 | **Exposure panel** on `/portfolio`: largest companies held directly and through funds, and currencies by listing. Computed in the browser. | It adds up to the portfolio total, and no amount leaves the browser | M |
| 6.3 | **Watts per €1,000 for each company**, on its page and as a sortable column on `/companies`. Owners and makers stay apart. | You can compare companies without adding them to a portfolio | M |
| 6.4 | **Fossil share of mixed utilities** (RWE, Enel, NextEra, AES), from the same reports. | Each shows sourced clean and fossil GW, or "No data" | M |
| 6.5 | **Hydro as its own figure** (decision 5). | Owners that report hydro show it beside wind and solar | S |

6.3 uses a company's market value, so it depends on 5.1. It describes capacity per euro,
not value for money, and carries the disclaimer.

## Later

Not in the chosen focus. The first two are now possible with free data.

- **Gap layer:** Ember publishes 2030 capacity targets for 86 countries. Compare like
  with like: Germany's 360 GW covers only wind and solar, while Leyden's "built"
  figure covers all renewables.
- **Planned layer:** Global Energy Monitor publishes solar and wind projects by country
  and status. Its solar data includes some records under a non-commercial licence; check the
  terms first.
- **Your companies on the globe:** your share of their capacity in each country.
- **What changed:** a dated list of new reports and fund files, with the effect on your watts.
- **Small leftovers** from review round 4: watchlist order, and adding a holding from a
  company page (without putting it in the URL).
- **Batteries layer:** still no free dataset by country found.

## Every year

Most companies report between February and April. Update `company-capacity.csv`,
`company-countries.csv` and the share counts then. Keep last year's rows from 2027 on,
so growth can be shown later.

## Decisions

Settled: the owner agreed to all six on 2026-12-30.

| # | Question | Decision | Why |
| --- | --- | --- | --- |
| 1 | Work out market value as shares outstanding times price where the provider has none? | **Yes** | The only free route found that reaches every listed company. The share count is up to a year old, so show its date |
| 2 | Store units? | **Yes, as an option** | Today a falling share price raises your watts, which is misleading. Keep amounts for holdings without a price. Needs saved format `v: 3` |
| 3 | Look through ETFs whose own file cannot be downloaded? | **Only through a fund on the same index, and labelled** | iShares' US fund URTH and its UCITS world ETF both track MSCI World. FTSE All-World has no such match yet, so it stays "No data" |
| 4 | Keep adding project pipelines to order backlogs? | **No, split them** | You already ruled this out for owned and shipped capacity; the reason is the same |
| 5 | Count hydro as owned capacity? | **Show it separately** | It would change every mixed owner's figure and the ranking. A separate figure gives the information and keeps the headline comparable |
| 6 | Divide by enterprise value instead of market value? | **No** | You own a share of the equity, which is what market value measures. It would also need sourced net debt for every company. The page already explains the effect of debt |

On decision 3, expect little from world ETFs: Leyden's companies make up about 1.9% of
URTH, and Tesla alone is 1.3%. The clean-energy UCITS ETF matters more. iShares' page
links a holdings file for it, but the download failed when tried on 2026-12-27.

## Sources checked on 2026-12-27

| Source | Result |
| --- | --- |
| [iShares ICLN](https://www.ishares.com/us/products/239738/ishares-global-clean-energy-etf/latest-holdings.csv), [ACWI](https://www.ishares.com/us/products/239600/ishares-msci-acwi-etf/latest-holdings.csv), [IEFA](https://www.ishares.com/us/products/244049/ishares-core-msci-eafe-etf/latest-holdings.csv), [URTH](https://www.ishares.com/us/products/239696/ishares-msci-world-etf/latest-holdings.csv) holdings | Downloaded, dated 2026-12-24, no key |
| iShares UCITS holdings files (clean energy, MSCI World) | Linked on the product pages; the download returned an error |
| [Ember 2030 targets](https://files.ember-energy.org/public-downloads/res_tracker/outputs/targets_download.xlsx) | Downloaded; site licence CC BY 4.0 |
| [Global Energy Monitor summary tables](https://docs.google.com/spreadsheets/d/1XS9kjfssMYFqQ7uELf90YvDidUIYpHoCxuTVvCZZjZA/edit) | Downloaded, compiled September 2026; licence of this table not confirmed |
