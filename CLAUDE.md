# Leyden

Open-source web tool for globally minded small investors. It shows where
renewable capacity and battery storage are being built, how far the world is
from its 2030 goal (11.2 TW), and which listed companies and funds do the
building. Users can enter a portfolio and see their "look-through watts": their
stake in the clean capacity those companies own, and in what makers ship.

Status: Phases 1–4 built and reviewed (reports in `docs/reviews/`), awaiting the
owner's OK. Decided: owned GW and makers' GW shipped a year are separate figures
and never added; the ranking, the public entry and the per-person benchmark use
owned capacity only. Items marked **(open)** await the owner's decision; do not
settle them yourself:
- **(open)** The pipeline figure adds owners' project pipelines to makers'
  order backlogs where a maker reports one (First Solar's module backlog), the
  same mix of kinds ruled out for owned and shipped capacity.
- **(open)** UCITS fund holdings come from the services behind the issuers'
  public product pages (iShares, Invesco, Amundi, Vanguard; no key), cited as
  issuer data. Their terms need a check before a public site. Xtrackers (XLSX
  only) and L&G (no file found) are not included. Invesco gives no country
  weights for its UCITS funds.
- **(open)** Market data: Alpha Vantage free key is the first real provider
  (personal, non-commercial terms; a public site needs a licence).
- **(open)** Company figures not found in a primary document stay "No data":
  Iberdrola (iberdrola.com blocks automated downloads; only news articles
  found), Siemens Energy (no GW figures for Siemens Gamesa), LG Energy Solution
  (no ESS GWh). BYD's storage is a lower bound ("more than 60 GWh"). Fluence
  uses FY2026 (to Sep 2026), the change in cumulative storage deployed.
- **(open)** Company figures added in December 2026 that need the owner's eye:
  makers report no order backlog in GW, so their pipeline is "No data"; AES has
  no wind and solar total in its 10-K ("No data"); figures are tagged with the
  basis their report states (`basis` column); consolidated figures (Brookfield,
  Ørsted, Enel, EDP Renováveis, Adani Green, NTPC Green, China Three Gorges
  Renewables) count as reported and are tagged; sourcing pro-rata figures for
  them is open; Waaree's "about 12 GW" comes from an investor presentation;
  Trina's storage is a lower bound; GE Vernova's GW include repowered turbines;
  RWE is pro rata from its capacity release; EDP Renováveis' country table
  includes batteries, so it is not used.
- **(open)** Two basis readings are uncertain and need the owner's check
  against the reports: NextEra's "net ownership" read as pro rata, China Three
  Gorges Renewables' "controlled capacity" read as consolidated.
- **(open)** `sources.csv` links IRENA's general publications page; the specific
  2030 tripling report URL is unconfirmed.

## Hard constraints

- **Self-hostable** with one `docker compose up`. Small and maintainable: prefer
  fewer dependencies and less code over cleverness.
- **English UI**, works well on phones (design at 390 px wide first, touch
  targets at least 44 px).
- **Informational only.** No buy/sell recommendations. Every investment view
  (portfolio, companies, ranking) carries a disclaimer.
- **Privacy.** Portfolios are private by default. Amounts, holdings and total
  value are never exposed to anyone but the owner, not even in public profiles.
  Email addresses are never shown either.
- **Data sources:** IRENA, Ember (CC BY), IEA, Global Energy Monitor. Every
  chart shows its source. Every figure in the UI traces to a CSV row with a
  source.
- **Market data** (prices, analyst targets) sits behind a provider interface. A
  deterministic mock provider ships first; mock data is labelled as mock in the UI.
- **Licence:** AGPL-3.0-or-later (decided). Ask the owner before adding any paid service.

## Stack

- **SvelteKit 3** (Svelte 5, TypeScript strict, `adapter-node`), server-rendered.
- **PostgreSQL + Drizzle ORM** (drizzle-kit migrations) for accounts, sessions
  and saved portfolios (`postgres` driver). Optional: without `DATABASE_URL`
  the app runs, the menus leave out sign-in and the ranking, and `/account` and
  `/ranking` (still reachable by URL) say only that accounts are not set up.
- **Globe:** Canvas 2D with `d3-geo` (orthographic) and Natural Earth 1:110m
  borders, vendored in the repo. No WebGL, no map tiles.
- **Charts:** hand-written SVG Svelte components, scales and paths in
  `lib/chart.ts`. No chart library.
- **Styling:** plain CSS with custom properties. Fonts (Newsreader, Libre
  Franklin) are self-hosted; the app makes no third-party requests at runtime.
- **Auth (Phase 4):** email magic link written in-house (hashed single-use
  token, 15-minute expiry, HttpOnly session cookie), mail via any SMTP server
  (`nodemailer`); Mailpit via the `compose.mail.yaml` override for local use.
- **Tests:** Vitest (unit), Playwright (end-to-end, desktop and phone viewport).

## Architecture

```
data/                     reference data as CSV, the single source of figures
  sources.csv             id, publisher, title, year, licence, url
  companies.csv           the listed companies and funds; isin is the listing's own share, checked against OpenFIGI
                          (Brookfield: GLEIF) in January 2027, for matching broker files and UCITS fund holdings; scope (last
                          column) is "broad" for a fund of the whole market, else empty
  countries.csv           one row per country x metric, with source_id
  company-capacity.csv    ticker x metric (owned_gw, shipped_gw_per_year, pipeline_gw,
                          storage_gwh_per_year), as_of, source_id, basis (consolidated,
                          pro_rata, lower_bound or empty, as the report states), note;
                          filled by hand from annual reports, one source row per document
  company-countries.csv   ticker x country x metric: the company figure in each country its report
                          names; same metric and date as the total, parts never above it; a country
                          here counts as one the company is active in
  fund-holdings.csv       fund x listed company weight, from the issuer (npm run fetch-funds)
  fund-countries.csv      fund x country weight, from the issuer; no rows where the issuer publishes none (Invesco UCITS)
  ...                     world series, fx, companies
docs/prototype/           design prototype (reference only)
scripts/fetch-data        refreshes data/*.csv from the free sources
src/
  lib/domain/             pure TypeScript, no I/O, runs on server and client
    areas.ts              the five areas and five regions, their labels
    scenario.ts           growth path, required rate, verdict, year the target is reached
    capacity.ts           which figure is a group's capacity (builtMetric, builtKind, METRIC_TEXT); fund files;
                          basis tags (basisTags: one rule for holding lines and company pages, figureBases)
    companies.ts          price change, rating counts, price ranges, country filter, short names
    lookthrough.ts        stake -> owned W, shipped W a year, pipeline, storage; funds; regions
    countrysplit.ts       company figures by country (company pages, globe panel, regionShares)
    horizon.ts            projection labels (keys quick / long / steady) and their thresholds
    targetmix.ts          current mix against target mix, STARTING_TARGETS
    ranking.ts            owned watts per EUR 1,000
    brokercsv.ts          broker CSV parsing (positions with values) and the import summary; holdings.ts edits to the holdings
                          list; isin.ts ISIN check digit
    traderepublic.ts      Trade Republic's transaction export -> shares held today
    lenses.ts             globe layers; csv.ts, dates.ts (shiftDays) helpers
  lib/data.ts             CSV loader + validation (fails the build on bad rows)
  lib/server/
    dataset.ts            the loaded data and companyByTicker
    market/               MarketDataProvider interface, mock and Alpha Vantage providers
    db/                   Drizzle schema, connection, migrator (migrations in /drizzle)
    auth/                 magic link, sessions, rate limits, mail, safe `next` paths (next.ts)
    http.ts               same-origin check, JSON error answers
    account.ts            owner-only account and portfolio queries
    ranking.ts            public ranking from public accounts' saved portfolios
  lib/chart.ts            scales, ticks and SVG paths for the hand-written charts; one nice-number
                          routine (niceCeil, NICE_STEPS)
  lib/format.ts           all display formatting: money, shares, power, capacity, rates, other measures
                          (measure: TW, billion), dates; numbers and units are joined with a no-break
                          space (NBSP), negatives take the minus sign (U+2212)
  lib/sources.ts          sourceHref(n), sourceById, sourceNumber, the market data source's number
  lib/home-url.ts         the home page's ?country= and ?layer=, and the country picked before hydration
  lib/portfolio-edits.svelte.ts  every edit of the holdings list: add, edit, remove, broker import, Undo
  lib/components/         Globe, charts, SourceNote, Ref, Disclaimer, MockBanner, AccountNotice, Wordmark;
                          BrowserCopyOffer (the one offer of this browser's portfolio to a signed-in
                          user: through AccountNotice on /portfolio, directly on /account);
                          portfolio/ the portfolio page's panels (HoldingsEditor, AddHoldingForm,
                          ImportBox, LookThroughPanel, ...);
                          palette.ts holds the chart colours (CSS colours are custom properties in app.css)
  routes/                 pages and endpoints; +error.svelte is the site error page
    /                     hero globe (?country=ISO numeric, ?layer=, built by default), #pace, #mix
    /sources              sources by kind (datasets, company reports, fund holdings, market data), numbered
                          (#src-n) in that order by data.ts; methods (#methods-lookthrough) with a worked example
    /companies            scatter and watchlist, ?country= filter
    /companies/[ticker]   price chart, analyst figures or fund look-through, plan, countries; 404 if unknown;
                          a fund's holdings (top 8, the rest folded) sit in the main column, and so do the
                          countries of a company without a price chart; splits by country only for
                          the figures its key figures show (groupMetrics)
    /portfolio            the demo button (signed out only) sits in the holdings column; on phones that column comes first,
                          led by a result line and, with mock data, a one-line note (`MockBanner short`)
scripts/http.ts           fetch helpers that throw on HTTP errors
static/                   favicon.svg, apple-touch-icon.png, og.png
tests/                    Playwright specs; ready.ts: globeReady waits for hydration, frames(page, n) for
                          n animation frames; data.ts: expected figures read from data/
compose.yaml  Dockerfile
```

Rules that hold the design together:

1. **Calculations live in `lib/domain`** as pure functions with unit tests.
   Components and routes call them; they never re-implement a formula.
2. **Figures come from `/data`.** No number is hard-coded in a component. The
   loader rejects any row without a known `source_id`. Each chart renders a
   `SourceNote` built from the rows it used (a 12px footnote); a figure in running
   text gets a `Ref` mark `[n]`. Both link to `/sources#src-n`. A value that is not sourced is
   absent ("No data"); there are no illustrative values. The CSVs are filled
   from free sources by `scripts/fetch-data` (see "Data sources" below) and
   committed, so the running app needs no API key and makes no outbound calls
   for reference data.
3. **Market data only through `MarketDataProvider`** (quote, price history,
   analyst consensus and targets, company fundamentals such as market value).
   The mock provider is seeded by ticker, so the same input always gives the
   same output and tests are stable. `MARKET_PROVIDER=alphavantage` uses Alpha
   Vantage (`market/alphavantage.ts`): pages read a JSON cache on disk only; a
   background refresher spreads the daily budget (25 calls on a free key) over
   the day, the job most overdue for its refresh age first (weekly prices, then
   the overview: market value, analyst ratings, mean target); a failing symbol
   backs off from 1 hour, doubling, to 1 day. A market value and analyst figures older than 60 days
   (`MARKET_VALUE_MAX_AGE_DAYS` in `lib/market.ts`) are not served: the holding adds 0 W and says the market data is
   too old. With a free key, 25 companies and 12 funds,
   company prices refresh about every 33 hours, overviews about every 11 days and fund prices about every 4 days (funds
   have no overview and wait longer, as look-through needs only their holdings' market values); 40+ calls a day keep prices under a day old.
   `covers(company)` says whether a provider has the listing at all; Alpha
   Vantage covers US listings, Xetra, Shanghai, Shenzhen and India (BSE), others
   show "No data". It has no target range and no 2030 projections, so the
   "2030 ≥60%" label is not used with it. Capacity, pipeline, storage and fund
   holdings come from `data/` for real providers (`sourcedCapacity` in
   `market/index.ts`, rules in `domain/capacity.ts`: which figure is each
   group's capacity figure, owned or shipped, never added together; null = no
   sourced figure, 0 = does not apply; `sourcedFigures` gives the look-through a fund's issuer mix and regions when
   the provider has no data for the fund). The mock provider keeps generating them
   (`capacityMock`), through the same group rules (`companyCapacity`). Plans
   (goal against done) are not sourced yet and are hidden with real providers.
4. **Privacy by construction.**
   - Signed-out portfolios live in the browser (`localStorage`) and are never
     sent to the server; look-through is computed client-side with the domain
     code.
   - Signed-in portfolios are stored server-side and readable only by their
     owner's session.
   - Saved portfolios carry the format version `v: 2` (`portfolio.ts`); the old
     default target mix (25/20/20/15/20) is read as "not set" only in copies
     without it.
   - Public profiles and the ranking are built from a dedicated allow-list type:
     handle, watts per EUR 1,000 and, if the user opts in, the mix by area in
     percent. Nothing else leaves the server. A test asserts that public
     responses contain no amounts, holdings, totals or email.
   - No analytics, no third-party scripts, no portfolio data in logs or URLs. A Content-Security-Policy
     (`csp` in `vite.config.ts`: same origin only, no framing) enforces it; `hooks.server.ts` adds `nosniff`
     and `Referrer-Policy: same-origin`.
5. **Disclaimer and mock labels are components**, not copy pasted per page, and
   Playwright checks that every investment view renders them.

### Calculation logic (from the prototype script)

- **Scenario:** capacity(y) = base x (1 + g)^(y - 2025), base 5.155 TW at end of
  2025 (`data/world.csv`), target 11.2 TW in 2030, needed rate about 16.8% a year. Verdict: on
  track if capacity(2030) >= 11.2; also the year the target is reached.
- **Look-through watts:** stake = amount / company market value. Two headline
  figures, never added: owned W = stake x owned capacity (owners), and W shipped
  a year = stake x yearly shipments (makers); likewise pipeline and battery
  storage, each shown on its own; a pipeline or storage sum whose holdings with a
  figure all lack a market value is "No data", not 0, and a partial one says how
  many holdings it comes from (`metricSum`). Each holding shows what it adds or why it adds
  0 W. Figures count as reported, in owned W, the benchmark, the ranking and the
  regions; a figure whose report states a basis carries its tag on holding lines
  and company pages (consolidated, which includes partners' shares and is
  explained where its tag first appears; pro rata; lower bound); a fund's line
  says "partly" when only some of its holdings' figures have that basis. Under
  the owned headline one line gives the part from consolidated figures, direct
  or through funds (`ownedConsolidatedW`; hidden when 0). A listed
  holding without a market value adds no watts but still counts in the
  transition share, the mix and the regions. Funds are looked through to
  their holdings by weight; only holdings with a market value count
  (`fundLookedThrough`), and the fund's own price is not needed. A broad fund
  (`Company.broad`: MSCI World, All-World) counts as in the transition only with
  its part in listed companies, about 2%; the rest counts in the total alone. Regions are weighted by the company's split by country
  of the same metric (`company-countries.csv`); the rest shows as "Not split by
  country", never spread evenly. A fund uses its issuer's country weights; a broad
  fund, or one without them, uses its listed companies' splits. Benchmark (owned only): 11.2 TW / 8.2 billion
  people, about 1.36 kW each.
- **Projection labels** (internal keys quick / long / steady): "Analyst target
  ≥15% above price" = mean 12-month analyst target at least 15% above the price;
  otherwise "2030 projection ≥60%" = projected gain to 2030 of 60% or more;
  otherwise "Neither". Phones may use "Target ≥15%", "2030 ≥60%", "Neither".
  Neutral wording and colours, so no label reads as a buy signal. Labels describe
  projections, not advice, say so, and are defined next to their first use.
- **Target mix:** five areas (solar, wind, batteries and storage, grid, builders
  and owners). Targets are null until the user sets them; until then equal 20%
  `STARTING_TARGETS` show, labelled "Starting values, not a recommendation", with
  no gap or euro amounts. With the user's own targets that add up to 100%
  (`showsGaps`) it shows current share against target and the euro amount by
  area (never by stock) to match; until they add up, only the current shares. A fund's
  weight outside the holdings Leyden lists has no area: it shows as "Not classified
  by area" and is left out of the shares (`unclassified` in `lookThrough`).
- **Ranking:** owned watts per EUR 1,000 of the whole portfolio entered, so
  wealth is not visible; makers' shipments do not count. Holdings without a
  market value add 0 W but count in the euros, so they lower watts per EUR
  1,000; `/ranking` says so, and shows a ranked viewer the share of their own
  portfolio without a market value (owner only, a share, never an amount).
- The prototype treats euros as dollars. Production lets the user enter and
  view amounts in EUR or USD and converts with ECB reference rates. Company
  figures in other currencies are converted the same way.

- **Broker import:** read in the browser only. A file of positions needs values. Trade Republic's transaction export is
  the one transaction list read: buys, sells, cancellations, splits and transfers add up to the shares held, valued at
  the market price (real providers only, only when the ISIN is the listed one, and not if older than the last trade or
  split) or else the last price in the file; the summary says which, and names holdings to check and those left out (a
  security sold before the file shows it bought). Other transaction lists are refused where recognised (problem
  `transactions`: booking words next to a date, or order columns), since their sales and dividends would read as holdings. Only ticker and amount are kept, not
  the share count. Decided: no Parqet API. Next, not built: "Sync now" for brokers with an official read-only API
  (Interactive Brokers, Trading 212), only when pressed, without storing keys.

### Data sources (free, checked 2026-12-03)

| View / need | Source | Access |
| --- | --- | --- |
| Built, Added | IRENA IRENASTAT, table `Country_ELECSTAT_2026_H2` (capacity in MW by country, technology, year to 2025) | PxWeb JSON API at `pxweb.irena.org/api/v1/en/IRENASTAT`, no key |
| Demand | Ember, yearly electricity data by country (CC BY 4.0) | public CSV download, no key (`files.ember-energy.org`); REST API needs a free key |
| Planned | Global Energy Monitor solar and wind trackers (CC BY 4.0) | no API; spreadsheet download, aggregated by script |
| Batteries | no free country-level dataset found yet: layer shows "No data" | open |
| Gap (national 2030 targets) | no free dataset found yet: layer shows "No data" | open |
| EUR/USD and other rates | ECB reference rates | `api.frankfurter.dev`, or the ECB daily XML; no key |
| Population | World Bank `SP.POP.TOTL` | `api.worldbank.org/v2`, no key |

A view without a sourced dataset stays switched off or shows "No data" rather
than invented numbers.

### Design reference

**Type scale** (custom properties in `src/app.css`): 12, 14, 16, 20, 28 px, a
page-title clamp (32–44 px) and 48 px for the one key figure (the masthead
wordmark, 40–56 px, is the logo and sits outside the scale); weights 400 and
600 only; serif for headings and key figures, sans for everything else; labels
in sentence case. Shared `.btn`, `.seg`, `.chip`, `.field`, `.kicker`, `.lede`,
`.meta`, `.fine` (footnote) and `.projection` (the one style of a projection label) classes live there too. The footer is dark
(`--night`) and carries the site menu. The header nav lists pages only, on one row on phones; the home page
links its own sections (#pace, #mix) under the lede.

**Logo:** the lowercase wordmark "leyden" in Gloock (SIL Open Font Licence) at
-0.03em tracking, outlined to an SVG path in `lib/components/Wordmark.svelte`,
so no extra font ships. It takes its colour from `currentColor` and its size
from `font-size`. No symbol. `static/` holds the favicon ("le" on `--night`),
the 180 px Apple touch icon and the 1200x630 social image (`og.png`), all drawn
from the same outlines: redo them if the wordmark changes.

`docs/prototype/leyden-prototype.dc.html` is a clickable prototype with mock
data in a custom template syntax
(viewable at https://claude.ai/artifact/98sj3Zw2DqnfYAKu9m5AeD). Use it for
layout, look, behaviour and the calculation logic in its script. **Do not copy
its code.** Look: dark hero (`#0E1621`) with the globe, then an editorial light
page (`#FBFAF7`, ink `#121212`, navy `#12324F`, rust `#A43A0C`), Newsreader for
headlines, Libre Franklin for text.

## Roadmap

- **Phase 1:** scaffold; dark hero with a rotating, draggable globe and
  switchable views (Built, Added, Planned, Batteries, Demand, Gap);
  selected-country panel. Country data from a CSV in `/data` with a source
  column.
- **Phase 2:** scenario chart, supply/demand charts, company pages.
- **Phase 3:** portfolio (manual entry and broker CSV import, target mix, projection
  labels, look-through watts).
- **Phase 4:** accounts with email magic link, public/private switch, ranking by
  watts per EUR 1,000.

Work one phase at a time. Stop at the end of each phase for the owner's OK.

## How to work

- **Commit in small steps** with clear messages. One concern per commit.
- **Use subagents in parallel** to test and improve each piece of work:
  - **Tester:** unit tests and Playwright end-to-end tests, including a phone
    viewport.
  - **Reviewer:** reads each diff for bugs, security problems and privacy leaks.
  - **Design check:** screenshots each screen (desktop and phone) and lists
    differences from the prototype.
  - **Data check:** every figure shown has a source and a matching CSV entry.
  Fix what they find and re-run them until they come back clean.
- **Ask before** choosing a licence or adding any paid service. Ask also when a
  decision would weaken a hard constraint above.
- Never invent a data figure. If a sourced value cannot be found, leave it out
  and say so.
- No code comments that restate the code; explain only what is not obvious.

## Accounts (Phase 4)

- Sign-in: `POST /auth/request` (form) emails `/auth/verify?token=…` and sets
  the nonce cookie `leyden_signin` (HttpOnly, SameSite=Lax, path `/`, 15
  minutes), whose hash is stored in `login_tokens.browser_hash`. GET only shows
  a confirm button with the masked address (mail scanners prefetch links); the
  POST signs in only when the nonce cookie matches, consumes the token and sets
  the `leyden_session` cookie. On another device the link is refused, not
  consumed, and the user is told to ask again there; the sign-in email, the
  check-your-inbox page and the one-minute message say the link works only in
  the browser that asked for it. A safe `next` path is carried through sign-in
  (`auth/next.ts`). Tokens and session ids are stored as
  SHA-256 hashes only. Rate limits, in memory: 30 requests per client address
  per 15 minutes; per email one link a minute and at most 10 an hour (only links
  stored and sent count, so nobody can lock an address out for long). Sign-out
  is `POST /auth/signout` and returns to the page it was on (`?signedout` on
  `/account` and `/portfolio`), also with the database down; signing in again
  ends the browser's previous session, and "Sign out everywhere" on `/account`
  deletes all of the user's sessions.
- Cookies (`auth/cookie.ts`): in production `__Host-leyden_session` and
  `__Host-leyden_signin` (Secure, path `/`); dev and test use the plain names
  without Secure. In production a cookie under a plain name is ignored.
- Database down: `/ranking` shows "Ranking unavailable" (503), `/api/ranking`
  answers 503, sign-in shows a friendly error; a signed-in user keeps the
  cookie, `locals.accountUnreachable` is set, the header says "Account" and
  `/account` and `/portfolio` say the account can't be reached; the rest of the
  site works.
- `hooks.server.ts` puts `{ id, handle }` in `event.locals.user`; pages only get
  the handle. Migrations in `drizzle/` run at server start (and are retried on
  the next request if the database was not up yet).
- Signed in, the account's portfolio is always shown and the browser copy is
  never saved on its own: `BrowserCopyOffer` (through `AccountNotice` on
  `/portfolio`, directly on `/account`) offers to save it, use it (with
  confirmation) or, on `/portfolio` only, keep the account's; a declined copy
  is remembered in localStorage (`leyden-portfolio-declined`). `AccountNotice`
  also shows the `?deleted` and `?signedout=all` notes on `/account`.
  "Remove saved portfolio" asks for confirmation.
- `/account`: handle, Private/Public, show mix, save the browser portfolio,
  sign out everywhere, delete account. `/api/portfolio` (GET/PUT): owner only, same origin, JSON up
  to 64 KiB, validated by `parsePortfolio`; `src/lib/portfolio-sync.ts` is the
  browser client. `/api/ranking`: public JSON of `PublicRankingEntry` only. The ranking
  is cached in memory for 60 s and cleared whenever a portfolio, handle or
  visibility changes through the app (direct database edits show within a minute).
- Changing the schema: edit `src/lib/server/db/schema.ts`, then
  `npx drizzle-kit generate --name <what>` and commit the new file in `drizzle/`.
- Route actions have unit tests next to their routes (`src/routes/**/server.test.ts`, with `vi.mock`).

Environment (declared in `src/env.ts`, read from `$app/env/private`):

| Variable | Needed for |
| --- | --- |
| `DATABASE_URL` | accounts, saved portfolios, ranking. Unset: those features are off |
| `ORIGIN` | public URL, e.g. `https://leyden.example.org`. Sign-in links are always built from it (adapter-node also uses it for CSRF checks). Only the Vite dev server and `NODE_ENV=test` fall back to the request's own origin; any other server without `ORIGIN` refuses to send links. Compose defaults it to `http://localhost:${PORT}` so a local `docker compose up` works; the server logs a warning once when ORIGIN is a loopback address but a request arrives under another host name or port, and at start when a production ORIGIN is plain `http://` on another host (its Secure cookies are dropped, so sign-in fails) |
| `SMTP_URL` | sending sign-in emails, e.g. `smtps://user:pass@host:465`. Unset in dev (`npm run dev`) or with `NODE_ENV=test`: the link is printed to the server log instead. Unset anywhere else: no email is sent, an error is logged and the user is told sign-in is unavailable |
| `MAIL_FROM` | sender address |
| `MARKET_PROVIDER` | `mock` (default) or `alphavantage` |
| `ALPHAVANTAGE_API_KEY` | key for `alphavantage`; set by the instance's maintainer in `.env`, never in the UI. Free key at alphavantage.co. Without it the provider reads the cache only and logs one error at start |
| `ALPHAVANTAGE_DAILY_CALLS` | calls a day (default 25, the free limit; 0 reads the cache only, used by the e2e server) |
| `MARKET_CACHE_FILE` | market data cache, default `.cache/market.json`; the `marketcache` volume in compose. A fresh cache fills within about three days for prices and two weeks for overviews on a free key |
| `ADDRESS_HEADER`, `XFF_DEPTH` | behind a reverse proxy: `X-Forwarded-For` and the number of proxies, so rate limits see the client's address instead of the proxy's (adapter-node options; commented out in `compose.yaml`). Set them only when the app is reachable through the proxy alone |
| `POSTGRES_PASSWORD` | compose only; defaults to `leyden`. Set it (e.g. in `.env`, URL-safe characters) before the first start on a real server |

The session cookie is `Secure` except in dev or with `NODE_ENV=test`, so serve
production over HTTPS; browsers accept it on `http://localhost` too. These
relaxations hinge on dev/test explicitly (`src/lib/server/auth/mode.ts`), never
on "not production"; `npm start` and the Docker image set `NODE_ENV=production`.

## Commands

- `npm run dev`: dev server. `npm run build && npm start`: production server on port 3000.
- `npm run lint`: ESLint and svelte-check (fails on warnings), `scripts/` included.
  ESLint ignores what `.gitignore` lists, plus `.claude/`, `docs/` and `.rb-*/`.
- `npm test`: Vitest unit tests (`src/**/*.test.ts`, `scripts/**/*.test.ts`).
- `npx playwright test`: end-to-end tests in `tests/`, desktop and phone (Pixel 7).
  Uses the preinstalled browser; `@playwright/test` is pinned to match it.
  Starts four servers: one on `PW_PORT` (default 4173) with `NODE_ENV=test` and
  `DATABASE_URL=$TEST_DATABASE_URL`, one on `PW_PORT + 1` without a database,
  one on `PW_PORT + 2` whose database is unreachable (closed port), and one on
  `PW_PORT + 3` with the Alpha Vantage provider, without a key, reading a copy of `tests/fixtures/alphavantage-cache.json` whose fetch times are moved to today (made-up figures, no calls; GE Vernova's overview is meant to be too old).
  Without `TEST_DATABASE_URL` the account specs are skipped. A throwaway database:
  `docker run -d --rm --name leyden-test-db -p 55432:5432 -e POSTGRES_PASSWORD=leyden postgres:17-alpine`,
  then `TEST_DATABASE_URL=postgres://postgres:leyden@localhost:55432/postgres npx playwright test`.
  With `NODE_ENV=test` the server answers `GET /auth/test-link?email=` with the
  last sign-in link (404 otherwise); the specs use it instead of reading mail.
- CI (`.github/workflows/ci.yml`, GitHub Actions) runs lint, `npm test` and the Playwright suite with a
  `postgres:17-alpine` service as `TEST_DATABASE_URL`, on pushes to `main` and on pull requests.
- `npm run seed:dev`: dev only. Adds 24 `dev_seed_*` accounts (needs `DATABASE_URL`,
  refuses `NODE_ENV=production`); `npm run seed:dev -- --remove` deletes them.
- `npm run fetch-data`: refreshes `data/*.csv` from IRENA, Ember, ECB, World Bank and the fund issuers. Review the diff before committing. Both fetch scripts stop on an HTTP error or too few rows rather than write a partial CSV, and write all their files together (`writeAll` in `scripts/http.ts`) only after every source succeeded.
- `npm run fetch-funds`: refreshes only the fund holdings and country files (the `FUNDS` table in `scripts/fetch-funds.ts`, matched by ISIN, each fund checked to add up to about 100%; a company's second share line, such as CATL's Hong Kong shares, is listed in `SHARE_LINES`; TAN by ticker). It prints each matched holding for review. To add a UCITS fund: a row in `companies.csv` (Xetra ticker, ISIN, `broad` if it follows the whole market), one in `sources.csv`, one in `FUNDS`.
- `data/company-capacity.csv` is edited by hand: quote the figure from the company's own report, add the document to `sources.csv`, and say in `note` what the figure includes; set `basis` where the report states one (the note must say so too). `data/company-countries.csv` likewise, only where the report names countries (regions such as "EMEA" are not split).
- `docker compose up`: builds and serves the app on port 3000 (`PORT` to change)
  with Postgres (named volume `pgdata`). No mail server: to sign in locally run
  `docker compose -f compose.yaml -f compose.mail.yaml up` and open the email in
  Mailpit at http://localhost:8025 (bound to 127.0.0.1; `MAILPIT_PORT` to
  change), or set `SMTP_URL`. Outside localhost set `ORIGIN`.

SvelteKit 3 notes: config lives in `vite.config.ts` (no `svelte.config.js`);
`$lib` is gone, import with `#lib/...` and the file extension (`#lib/data.ts`).
