# Clean code review, December 2026

Reviewer: clean code. Scope: `src/`, `scripts/`, `tests/`, configs, read against the rules in `CLAUDE.md`.
Review only: nothing in `src/`, `data/`, `tests/`, `scripts/` or config was changed.

## Summary

The code base is in good shape. `npm test` (396 tests in 29 files) and `npm run lint` (ESLint plus
svelte-check, 0 errors, 0 warnings) both pass. The architecture rules mostly hold: no figure is
hard-coded in a component, no market data is fetched outside `MarketDataProvider`, and public ranking
responses are built only through `toPublicEntry`. There is one `as unknown as` (the TopoJSON import)
and no `any`.

The main cost is **small tables and helpers written two or three times**:

- area labels three times;
- area colours three times;
- region names three times;
- the group-to-metric rule twice;
- the projection-label thresholds and wording in four places;
- formatting split between `lib/format.ts`, `lib/domain/units.ts` and local `pct`/`fmt` helpers.

Merging these removes roughly 150 lines with little risk. Four findings go beyond tidying:

- **C-2:** a company page duplicates an open decision.
- **C-3:** the account page reads the browser's portfolio differently from the portfolio page.
- **C-4:** the data scripts can write partial CSVs without an error.
- **C-10:** a security-relevant pure function has no unit test.

### Metrics

| Area | Code lines (non-test) | Unit-test lines |
| --- | ---: | ---: |
| `src/lib/domain` | 1,153 | 1,003 |
| `src/lib/server` | 1,156 | 425 |
| `src/lib/components` | 2,175 (about 40% CSS) | 21 |
| `src/routes` | 2,738 (about 45% CSS) | 0 |
| `src/lib` other (store, sync, format, data) | ~1,040 | ~860 |
| `scripts/` | 315 | 0 |
| `tests/` (Playwright) | 1,852 | n/a |
| **All of `src`** (ts, svelte, css) | **8,675** | **2,314** |

- Tests: 396 Vitest tests in 29 files; 129 Playwright `test()` blocks in 8 specs, each run on desktop and phone.
- Dependencies: 7 runtime and 21 dev. None is unused.
  - `i18n-iso-countries` is used only by `scripts/`.
  - `world-atlas` is used only by `Globe`. Both are rightly dev dependencies.
- Largest files (total lines, of which CSS):
  - `routes/+page.svelte`: 453 (232)
  - `brokercsv.ts`: 367
  - `HoldingsEditor.svelte`: 348 (149)
  - `+layout.svelte`: 326 (200)
  - `companies/[ticker]/+page.svelte`: 319 (116)
  - `data.ts`: 301
  - `alphavantage.ts`: 297
  - `portfolio/+page.svelte`: 289 (67)
- Longest functions:
  - `buildDataset` (data.ts): 165 lines
  - `parseBrokerCsv` (brokercsv.ts): 105 lines
  - `AlphaVantageProvider.refreshOne`: 37 lines
- Type escape hatches:
  - 46 non-null assertions. 14 of them are in `companies/[ticker]/+page.svelte` and 7 in `ScenarioChart.svelte`.
  - 1 `as unknown as` and 0 `any`.
- Unused global CSS classes and custom properties in `app.css`: none found. svelte-check covers
  component CSS.

## Findings, ranked by value for effort

### C-1 (medium) One table each for area labels, area colours and region names

**Where:**

- Area labels:
  - `src/lib/area-style.ts:4` `AREA_LABEL`
  - `src/lib/domain/targetmix.ts:7` `AREA_LABELS`
  - `src/lib/domain/companies.ts:24` `GROUP_LABELS`
- Area colours:
  - `src/lib/area-style.ts:12` `AREA_COLOUR`
  - `src/lib/components/palette.ts:4` `GROUP_COLORS`
  - `src/lib/components/portfolio/TargetMixPanel.svelte:21` `COLOURS`
- Region names:
  - `src/lib/components/portfolio/RegionBars.svelte:8` `NAMES`
  - `src/routes/companies/[ticker]/+page.svelte:63` `REGION_LABELS`
- Hex values that already exist in `palette.ts` `C` or as CSS variables:
  - `src/routes/portfolio/+page.svelte:82-87` (`BADGES`)
  - `src/lib/components/portfolio/HorizonSplit.svelte:10-13`
  - `src/lib/components/Scatter.svelte:49,60`

**Problem.** The same five strings and five colours are typed three times, with two spellings
(COLOUR and COLOR). A changed label or colour is easy to miss in one place. Every file uses `Area`,
which is a subset of `Group`, so one `Record<Group, …>` serves them all.

**Refactor:**

```ts
// domain/companies.ts (already there): GROUP_LABELS: Record<Group, string>
// domain/lookthrough.ts, next to REGIONS:
export const REGION_LABELS: Record<RegionKey, string> = { '156': 'China', '840': 'United States', EU: 'European Union', '356': 'India', R: 'Rest of world' };
// components/palette.ts: GROUP_COLORS (already there) + PRIVATE_MIX_COLOR, plus C.slate = '#4D7396', C.sand = '#DAD6CC'
```

- Delete `area-style.ts`, `AREA_LABELS` and the local `COLOURS` and `NAMES` tables.
- Use `C.navy` and `C.muted` in `BADGES`, and `C.grey` and `C.grid` in `Scatter`.

**Effect:** about −35 lines and one file removed. Low risk: the strings and hex values are identical
today.

### C-2 (medium) The company page re-implements the "what counts as built" rule

**Where:**

- `src/routes/companies/[ticker]/+page.svelte:23-27` (`CAP_ROWS`: `co.group === 'own' ? 'owned_gw' : 'shipped_gw_per_year'`)
- Wording for the same four metrics:
  - `[ticker]/+page.svelte:43-50` (`caption`)
  - `src/routes/+page.svelte:92` (`FIGURE_WORDS`)

**Problem.** `domain/capacity.ts` holds the rule in `BUILT` and says "That makers' rule is an open
decision … change it here". The company page repeats it. If the owner changes the rule, the page's
label and footnote metric drift from what look-through counts. The page now gives the right result
only because zeros are hidden.

**Refactor:**

- Export `builtMetric(group): CapacityMetric | null` (that is, `BUILT[group]`) from `capacity.ts`.
- Next to `CAPACITY_METRICS` in `data.ts`, add one table:

  ```ts
  export const METRIC_TEXT: Record<CapacityMetric, { label: string; short: string; caption: (when: string) => string }> = {
    owned_gw: { label: 'Clean capacity owned', short: 'owned', caption: (w) => `Clean capacity owned on ${w}, by country` }, …
  };
  ```

- `CAP_ROWS` becomes `[builtMetric(co.group), 'pipeline_gw', 'storage_gwh_per_year']` mapped through
  `METRIC_TEXT`.
- `FIGURE_WORDS` and `caption` read the same table.

**Effect:** about −10 lines, and the open rule lives in one place again. Low risk: the e2e test
"a storage maker shows no zero capacity figure" covers the visible behaviour.

### C-3 (medium) The account page reads `localStorage` itself, with a different parser

**Where:** `src/routes/account/+page.svelte:18-24` (`localPortfolio`).

**Problem.** This is the only place outside `portfolio-store.svelte.ts` that touches storage. The
store's own comment says "Pages … never touch storage themselves". The page uses the strict
`parsePortfolio`, while `/portfolio` uses the lenient `salvagePortfolio`. A browser portfolio with
one unreadable holding shows on `/portfolio`, but `/account` says "There is no portfolio in this
browser yet" and will not save it.

**Refactor:**

```ts
async function saveLocal() {
  const { portfolio: p } = await localBackend().load();   // same lenient read, same backup
  if (!p?.holdings.length) { … }
```

Alternatively, export a `readLocalPortfolio()` from the store module.

**Effect:** −6 lines; one read path for browser portfolios. Low risk. Note that `load()` also writes
the backup key, as the portfolio page already does.

### C-4 (medium) Data scripts can write partial CSVs without failing

**Where:**

- `scripts/fetch-data.ts:20` (IRENA metadata), `:61` (Ember CSV), `:155` (World Bank), `:162` (Frankfurter)
- `scripts/fetch-funds.ts:37` (iShares CSV), `:42` (`findIndex` → −1)

**Problem.**

- These fetches never check `res.ok`. Only the IRENA POST and the Invesco helper do.
- An HTML error page from Ember parses as a CSV with no matching rows. `countries.csv` is then
  rewritten without any demand rows, and nothing throws.
- In `fetch-funds.ts`, a missing `Ticker,` header line makes `lines.slice(-1)` parse the last line
  and write empty ICLN holdings.
- `buildDataset` does not catch either case: fewer rows are still valid.
- `'irena-stat-2026'` is repeated 9 times, and the table names `…_2026_H2_PX.px` are hard-coded away
  from `YEAR`.

**Refactor:**

- Add `scripts/http.ts` with `getText(url, init?)` and `getJson<T>(url, init?)`, which throw
  `${url}: HTTP ${status}`. Use them in both scripts and drop the local `json` helper in
  `fetch-funds.ts`.
- Throw when the `Ticker,` header is missing.
- Add minimum-count checks, for example "Ember demand rows > 100" and "IRENA countries > 150".
- Put `const IRENA = { src: 'irena-stat-2026', country: 'Country_ELECSTAT_2026_H2_PX.px', region: … }`
  next to `YEAR`.

**Effect:** about +15/−10 lines. Turns silent data loss into an error, in line with the rule "never
invent a data figure" and its counterpart, never drop one silently.

### C-5 (medium) Formatting lives in three places

**Where:**

- `src/lib/domain/units.ts` (`formatMoney`, `formatShare`, `formatPower`, `formatEnergy`) next to
  `src/lib/format.ts` (`money`, `signedPct`, `num`, `capacity`, `day`).
- Local copies:
  - `LookThroughPanel.svelte:20` `pct`, identical to `formatShare`
  - `companies/[ticker]/+page.svelte:37` `pct`
  - `Donut.svelte:24` `share`
  - `MixSection.svelte:35`, an inline `Math.round(…*100)+'%'`
  - `ranking/+page.svelte:18` `fmt`, the same as `num`
  - `portfolio-store.svelte.ts:99` `plural`, the same as `brokercsv.ts:344` `count`
  - `domain/lenses.ts:56-70` `fixed`, which repeats `signedPct`'s handling of −0

**Problem.** `CLAUDE.md` puts formatting in `lib/format.ts`. Display code inside `lib/domain`
weakens the rule "domain = calculations". Two money formatters with different decimals have
different names in different modules.

**Refactor.** Move `units.ts` into `format.ts`, which is display only and needs no tests in
`domain/`. The result:

```ts
export function money(v: number, ccy: string, whole = false): string   // formatMoney = money(v, c, true)
export const share = (v: number, decimals = 0) => …                    // replaces formatShare, pct, Donut share
export const count = (n: number, one: string, many: string) => …       // replaces plural and count
export function signedPct(…)                                           // lenses.formatValue('% a year') = signedPct(v, d) + ' a year'
```

**Effect:** about −30 lines; one import path for formatting. Low risk: `format.test.ts` and
`units.test.ts` merge.

### C-6 (medium) Projection labels: thresholds and wording in four places; `CLAUDE.md` names a missing `horizon.ts`

**Where:**

- `src/lib/domain/lookthrough.ts:47-52` (`horizon()`, the 0.15 and 60 thresholds)
- `src/lib/domain/companies.ts:7-21` (`HORIZON_LABELS`, `HORIZON_SHORT`, `horizonDefinition`) and
  `:45` (`upsidePct`, the same ratio as `horizon()`)
- `src/lib/components/portfolio/HorizonSplit.svelte:9-14` (a third copy of each definition)
- `src/routes/portfolio/+page.svelte:82-87` (`BADGES`)

**Problem.**

- The thresholds 15% and 60% are written as numbers in one place and as text in three others.
- `lookthrough.ts`, the look-through maths, owns a labelling rule.
- `CLAUDE.md` lists `domain/horizon.ts`, which does not exist.

**Refactor:**

```ts
// domain/horizon.ts
export type Horizon = 'quick' | 'long' | 'steady';
export const QUICK_MIN_UPSIDE_PCT = 15, LONG_MIN_GAIN_PCT = 60;
export function upsidePct(s) …                 // moved from companies.ts
export function horizon(s) { const u = upsidePct(s); if (u !== null && Math.round(u * 1e4) >= QUICK_MIN_UPSIDE_PCT * 1e4) return 'quick'; … }
export const HORIZON_LABELS, HORIZON_SHORT, HORIZON_DEFS: Record<Horizon, string>; export function horizonDefinition(with2030)
```

`HorizonSplit` reads `HORIZON_DEFS`, and the labels interpolate the constants.

**Effect:** about −15 lines. The code matches `CLAUDE.md`, and a threshold change happens in one
place. Low risk: `lookthrough.test.ts` and `companies.test.ts` pin the behaviour.

### C-7 (low–medium) `buildDataset` repeats the company-figure checks

**Where:** `src/lib/data.ts:225-238` and `:241-259`.

**Problem.** `company-capacity.csv` and `company-countries.csv` run the same five checks in the same
order: listed non-fund ticker, known metric, unit, value pattern, known source. The function is 165
lines long.

**Refactor:**

```ts
const figureRow = (r, where) => { /* ticker, metric, unit, value, source checks */ return { c, metric, value: Number(r.value) }; };
```

Both loops call it. Optionally split `buildDataset` into `parseSources`, `parseCountries`,
`parseCompanies`, `parseCompanyFigures` and `parseFunds`, each taking the `ids` set.

**Effect:** about −10 lines. Low risk: `data.test.ts` covers each rejection.

### C-8 (low) Dead code and needless exports

**Where:**

- `src/lib/server/auth/token.ts:27` `isExpired`: used only by its own test.
- `src/lib/domain/brokercsv.ts:167` `matchCompany`: a wrapper used only by tests.
- `src/lib/components/Disclaimer.svelte:2,5,18-21` (the `dark` prop and its CSS): never passed.
- Exports used only inside their own file:
  - `data.ts:123` `GROUPS`
  - `mock.ts:113` `mockCapacity`
  - `portfolio.ts:19` `MAX_STORED_AMOUNT`
  - `brokercsv.ts:44` `LEGACY_NOT_RECOGNISED`
- `brokercsv.ts:354,364`: `r.converted ?? {}` and `r.noRate ?? {}` on fields that are never undefined.
- `src/routes/ranking/+page.server.ts:19,24,49`: `mock` duplicates `marketInfo.mock`, which the page
  also receives.

**Refactor.** Delete these, or drop the `export`. Point the `matchCompany` tests at `parseBrokerCsv`,
or keep it if the tests are wanted.

**Effect:** about −20 lines. No risk.

### C-9 (low) `NODE_ENV` is read in two modules

**Where:**

- `src/lib/server/auth/mail.ts:8` `nodeEnv()`, used by `routes/auth/test-link/+server.ts:4`
- `src/lib/server/auth/mode.ts:8` `isDevOrTest`

**Problem.** `CLAUDE.md` says the dev and test relaxations "hinge on dev/test explicitly
(`src/lib/server/auth/mode.ts`)". The test-only link endpoint takes its switch from the mail module
instead.

**Refactor:** add `export const isTest = (env = process.env) => env['NODE_ENV'] === 'test'` in
`mode.ts`. `isDevOrTest` uses it, and so do `mail.ts` and the test-link route.

**Effect:** −3 lines, and one place for the security-relevant switches.

### C-10 (low–medium) Test gaps and test layout

**Problems:**

- `src/lib/server/http.ts` `isSameOrigin` is the CSRF guard of `/api/portfolio`. It is pure, but has
  no unit test; there is one e2e case, for `sec-fetch-site: cross-site`.
- These are tested only indirectly or not at all:
  - `headlineMetric` (capacity.ts)
  - `horizonDefinition`
  - `isUniqueViolation` (db/index.ts)
  - `describeError`'s cause path
  - `sourcedCapacity` (market/index.ts: fund source ids against company source ids)
- The `csv` block in `src/lib/data.test.ts:11-19` repeats `domain/csv.test.ts`.
- The e2e specs are named after review rounds, not features: `review-fixes.spec.ts` (36 tests over
  every page), `phase2.spec.ts` and `design-value.spec.ts`. It is hard to find the test for a page.

**Refactor:**

- Add a table test for `isSameOrigin`:
  - GET without Origin → true
  - PUT without Origin → false
  - mismatched Origin → false
  - `sec-fetch-site: none` → true
  - `same-site` → false
- Add a 3-case test for `sourcedCapacity`.
- Move the csv block into `csv.test.ts`.
- When the specs are next touched, regroup them by page (`home`, `companies`, `portfolio`,
  `account`, `ranking`, `a11y-layout`).

**Effect:** about +30 test lines. It protects the one guard where a regression would be a security
bug.

### C-11 (low) Stale or misplaced comments and docs

**Where:**

- `src/lib/server/market/provider.ts:4-9`: two JSDoc blocks are stacked. The `MarketDataProvider`
  description is attached to `CapacityPart`.
- `src/lib/market.ts:68`: "(true for every provider so far)" is false, since Alpha Vantage sets
  `capacityMock = false`.
- `src/env.ts:31`: the `SMTP_URL` description says links are printed to the log without SMTP. That
  happens only in dev or test.
- `CLAUDE.md` drift:
  - It lists `domain/horizon.ts`, which is missing (see C-6).
  - It says `d3-scale`/`d3-shape` are used for maths. Neither is a dependency; `lib/chart.ts` does
    that work.
  - It omits `domain/units.ts`, `lenses.ts`, `holdings.ts`, `csv.ts` and `capacity.ts` from the tree.

**Refactor:** move the provider JSDoc onto the interface and correct the two sentences. The owner
or main session should update the `CLAUDE.md` tree.

**Effect:** comments only.

### C-12 (low) The companies-by-ticker map is built in four places

**Where:**

- `src/lib/server/market/index.ts:10`
- `src/lib/server/ranking.ts:12`
- `src/routes/companies/[ticker]/+page.server.ts:45` (rebuilt on every request)
- `src/routes/portfolio/+page.svelte:62` (in the browser, where it is needed)

**Refactor:** `buildDataset` already builds `byTicker`. Return it as `Dataset.companyByTicker`, or
export `companyByTicker` from `server/dataset.ts`, and use it on the server.

**Effect:** −3 lines. No risk.

### C-13 (low) Currency conversion and date shifting re-implemented outside their helpers

**Where:**

- Currency conversion:
  - `src/lib/server/market/alphavantage.ts:283-284`, with a truthy `rate` variable that holds a number
  - `src/lib/domain/brokercsv.ts:300-306`
- Date shifting:
  - Trading-days-to-calendar window in `domain/companies.ts:63-68` (`lastDays`) and
    `alphavantage.ts:269-272`.
  - `Date.parse(d + 'T00:00:00Z') … toISOString().slice(0, 10)` four times: `companies.ts:66`,
    `alphavantage.ts:271,279`, `mock.ts:81`.

**Refactor:**

- In `lookthrough.ts`, add `tryConvert(amount, from, to, perEur): number | null`, with `convert`
  throwing on null, and use it in both places.
- Add `shiftDays(iso: string, days: number): string` in `format.ts` or a small `dates.ts`.
- Let the provider's `history()` return the cached weeks, since `lastDays` slices them anyway.

**Effect:** about −10 lines. Low risk.

### C-14 (low) Holding rules duplicated between the CSV import and the editor

**Where:**

- `src/lib/domain/brokercsv.ts:318-326` merges and caps rows itself. That repeats `holdings.ts:31-38`
  (`addHolding`).
- Cents rounding `Math.round(x * 100) / 100` appears four times: `holdings.ts:19,52` and
  `brokercsv.ts:309,322`.
- Label length limits are 40 in `brokercsv.ts:334`, 60 in `HoldingsEditor.svelte:77` and 60 in
  `portfolio.ts:30`.
- The fallback `'Other holding'` appears twice: `brokercsv.ts:49` and `HoldingsEditor.svelte:77`.
- The `CURRENCY` regex is written twice, differing only by ¥ and the `g` flag: `brokercsv.ts:55,60`.
- `parseMoneyInput`, which parses form input, sits in `brokercsv.ts:106` rather than next to
  `checkAmount`.

**Refactor:**

- Add `cents()` and `MAX_LABEL = 60` to `portfolio.ts`.
- `HoldingsEditor` passes the raw label, and `otherLabel()` supplies the fallback.
- Build both currency regexes from one source string.
- Move `parseMoneyInput` to `holdings.ts`.
- Optional: split `parseBrokerCsv` (105 lines) into `detectColumns(rows, num)` and a per-row reader.

**Effect:** about −10 lines. Low risk: `brokercsv.test.ts` has 281 lines of cases.

### C-15 (low) The company page formats capacity in two ways

**Where:** `src/routes/companies/[ticker]/+page.svelte:112` (`num(v, 1)` for the facts list) and
`:108` (`$${num(…, 1)} bn` inline).

**Problem.** `format.capacity()` exists so that "a small figure never reads as 0". The split bars on
the same page use it, but the facts list does not. No current figure is below 0.05, so nothing shows
wrongly yet.

**Refactor:** use `capacity(v)` for the facts, and add `usdBn(v)` to `format.ts` if wanted.

**Effect:** 1–2 lines; consistent output.

### C-16 (low) Type looseness

**Where:**

- `src/routes/companies/[ticker]/+page.svelte` has 14 non-null assertions:
  - `fund!.mix[a]!` inside template closures
  - `countryName(iso)!` at `:40`, which returns a country object, not a name
  - `RANGES.find(…)!`
- `LENSES.find(…)!` in `routes/+page.svelte:42` and `data.ts:174`. `data.ts:125` repeats the lens
  keys as `METRICS`.
- `FundLookThrough.sourceId?` forces `fund.sourceId!` in `market/index.ts:17`.
- `lookthrough.ts:83-89` writes the zeroed region and area records out by hand, three times.

**Refactor:**

- Read the fund mix and regions in the page's `$derived` (`const fundMix = $derived(fund ? AREAS.flatMap(…) : [])`).
- Rename `countryName` to `countryOf`.
- Add `lensOf(key)` and `LENS_KEYS` in `lenses.ts`.
- Type `FundLookThrough` as `{ …; source: { asOf, id } | null }`.
- Add a `zeros(keys)` helper.

**Effect:** about −10 lines and about −20 `!`.

### C-17 (low) The home page loads the whole dataset; source links are built three times

**Where:**

- `src/routes/+page.server.ts:3-6` returns `...dataset`. That includes `capacity`, `funds` and `fx`,
  about 10 KB of the 111 KB of serialised JSON, which the page never reads.
- `${resolve('/sources')}#src-${n}` is built in `Ref.svelte:11`, `SourceNote.svelte:18` and
  `routes/+page.svelte:105`.

**Refactor:**

- Return `{ sources, countries, world, history, companies, countryFigures }`.
- Export `sourceHref(n)` from a small client-safe module, for example `lib/sources.ts` together with
  `marketSourceNumber`.

**Effect:** −10 KB per home-page load; −2 lines.

### C-18 (low) Small duplications in routes

**Where:**

- `'Accounts are not set up on this server.'` appears 8 times across `api/portfolio`, `api/ranking`,
  `auth/request` and `auth/verify`. The `no-store` JSON error responses are built separately in
  `api/ranking/+server.ts` and `api/portfolio/+server.ts`.
- `src/routes/+layout.svelte:13-48` lists the header and footer links twice. `footer` is a
  `$derived` with no reactive input.
- `src/lib/portfolio.ts:49-56` and `:79-81` each parse targets with their own loop.

**Refactor:**

- Export `NOT_SET_UP` and `refuse(status, msg)` from `server/http.ts`.
- Define `const LINKS = { world: …, pace: … }` once and build both menus from keys, as plain `const`.
- Add `parseTargets(t, strict)`.

**Effect:** about −20 lines. No risk.

## Checked and fine

- **Calculations:** formulas live in `lib/domain`. The small sums left in components are chart
  geometry or one-line ratios, for example the `spare` subtraction in `MixSection` and the `share`
  ratio in `LookThroughPanel`.
- **Figures:** no data figure is hard-coded in a component. "2030" appears only in prose, and 11.2
  only in a comment.
- **Market data:** reaches pages only through `market` and `allSnapshots()`.
- **Public ranking:** built from `toPublicEntry`. The ranking page sends only the top ten, the
  viewer's own entry and the bin counts.
- **eslint-disable comments:** all 17 are still needed (`--report-unused-disable-directives` is
  clean).
- **Dependencies:** none can be dropped.
  - `topojson-client` and `d3-geo` are needed by the globe.
  - `nodemailer`, `postgres` and `drizzle-orm` are needed by accounts.
  - The fonts are self-hosted.
