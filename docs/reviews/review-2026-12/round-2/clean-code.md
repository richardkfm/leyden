# Clean code review, round 2, December 2026

Reviewer: clean code. Scope: `git diff fdc61ad..HEAD -- src scripts tests` (83 commits, 131 files,
+4,769/−1,273), read against `CLAUDE.md` at HEAD (`66aece1`) and the round-1 report
(`../clean-code.md`). Review only: nothing in `src/`, `data/`, `tests/`, `scripts/` or config was
changed.

## Verdict

**Not clean yet: one high and two medium findings.**

- The high one is a one-line regression from the C-5 formatting merge: the home page donut shows
  "Solar · 239670%" on hover.
- The mediums are structural:
  - the browser-copy save flow is written twice;
  - the four largest pages and components grew by 80 to 135 lines each.

All 18 round-1 findings are addressed: 14 fully, 4 partly (the leftovers are small). The rules
hold:

- formulas are in `lib/domain`;
- market data reaches pages only through `MarketDataProvider` (now with `covers()`);
- public ranking data is built only from `PublicRankingEntry` / `toPublicEntry`.

`CLAUDE.md` now matches the code: the tree, rule 3, the commands, and the four Playwright servers.

### Checks run

- **`npm test`:** 565 tests in 38 files pass (round 1: 396 in 29). `scripts/**/*.test.ts` is now
  included.
- **`npm run lint`:** **fails in this checkout**, but not because of the code.
  - The cause is 5,684 errors in other reviewers' prebuilt `.rb-*/` folders, which ESLint does not
    ignore (see C2-10).
  - `npx eslint . --ignore-pattern '.rb-*/'` passes, with 0 problems.
  - `npm run check` (svelte-check) passes: 0 errors, 0 warnings.
- **Playwright:** 178 `test()` blocks in 9 specs (round 1: 129 in 8). Not run, as the brief asks.
- **Non-null assertions:** about 33 (round 1: 46). `companies/[ticker]/+page.svelte` has none now
  (round 1: 14). Still one `as unknown as` (TopoJSON) and no `any`.

### Sizes (total lines, CSS in brackets)

| File | Round 1 | Now | Change |
| --- | ---: | ---: | ---: |
| `routes/+page.svelte` | 453 (232) | 534 (275) | +81 |
| `HoldingsEditor.svelte` | 348 (149) | 483 (207) | +135 |
| `portfolio/+page.svelte` | 289 (67) | 390 (74) | +101 |
| `companies/[ticker]/+page.svelte` | 319 (116) | 363 (132) | +44 |
| `account/+page.svelte` | 211 | 300 (64) | +89 |
| `+layout.svelte` | 326 (200) | 314 (203) | −12 |
| `lib/domain/brokercsv.ts` | 367 | 380 | +13 |
| `lib/domain/lookthrough.ts` | 142 | 253 | +111 (new behaviour: owned/shipped split, per-holding reasons, regions) |

## 1. Round-1 findings

| ID | Status | Evidence |
| --- | --- | --- |
| C-1 area/region tables | **Fixed** | `area-style.ts` deleted. One `GROUP_LABELS` and one `REGION_LABELS` (`domain/areas.ts:11,20`); one `GROUP_COLORS` plus `C.slate`/`C.sand`/`PRIVATE_MIX_COLOR` (`components/palette.ts`). No hex literals left in component scripts outside the globe. A third, differently keyed copy of the region names remains in `MixSection.svelte:26` (world.csv keys); acceptable. |
| C-2 built rule on company page | **Fixed** | `builtMetric()` and `METRIC_TEXT` in `domain/capacity.ts:36,47`. `CAP_ROWS`, `caption` and the home page's chips all read them. The rule lives only in `BUILT`. |
| C-3 account page reads storage itself | **Fixed** | `account/+page.svelte:33` uses `localBackend().load()`. No `localStorage` reads outside the store and `account-backend.ts` (which keeps only the "declined" key, through an injectable `storage`). See C2-2 for a new duplication on this page. |
| C-4 partial CSVs | **Fixed** | `scripts/http.ts`: `getText`/`getJson` throw on HTTP errors and non-JSON; `atLeast()` applies minimum counts (Ember 50, IRENA 150, ICLN 30, TAN 15). The missing `Ticker,` header throws (`fetch-funds.ts:32`). `IRENA = { src, country, region }` (`fetch-data.ts:18`). The parsers are unit-tested in `scripts/fetch.test.ts`, and both scripts guard `main()` so they can be imported. |
| C-5 formatting in three places | **Fixed, with a regression** | `units.ts` merged into `format.ts`, and local `pct`/`share`/`plural`/`fixed` copies removed. The Donut's local `share(v)` divided by the total, the shared one does not, and one call site was missed: see **C2-1**. Two new `count` copies appeared: see C2-5. |
| C-6 projection labels | **Fixed** | `domain/horizon.ts` has the thresholds as constants, `upsidePct`, `horizon()`, `HORIZON_LABELS`/`SHORT`/`DEFS` and `horizonDefinition`, with tests (`horizon.test.ts`). `HorizonSplit` and `BADGES` read them. Re-export shims remain: see C2-4. |
| C-7 `buildDataset` repeats checks | **Fixed** | `figureRow()` (`data.ts:217`) is used by both company-figure loops. `buildDataset` is still about 160 lines; acceptable. |
| C-8 dead code | **Fixed** | `isExpired`, `matchCompany` and the Disclaimer `dark` prop are gone. `GROUPS`, `mockCapacity`, `MAX_STORED_AMOUNT` and `LEGACY_NOT_RECOGNISED` are no longer exported. The `?? {}` on fields that are never undefined is gone, and so is the ranking `mock` duplicate. No `@deprecated` or legacy wrappers were left behind. |
| C-9 `NODE_ENV` in two modules | **Fixed** | `isTest()` in `auth/mode.ts:8` is used by `mail.ts` and `auth/test-link`. `mode.test.ts` covers it. |
| C-10 test gaps and layout | **Partly** | Tests added:<br>• `isSameOrigin` table, 10 cases (`server/http.test.ts`)<br>• `refuse`<br>• `isUniqueViolation` (`db/index.test.ts`)<br>• `sourcedCapacity` (`market/index.test.ts`)<br>• `headlineMetric`<br>• `horizonDefinition`<br>• `describeError`'s cause path<br>The csv block moved to `csv.test.ts`. The specs were **not** regrouped by page, and the new `pages-polish.spec.ts` (27 tests, "Fixes from the December 2026 … reviews") again names a review round, not a feature: see C2-7. |
| C-11 stale comments and docs | **Fixed** | The provider JSDoc now sits on the interface (`provider.ts:7-12`). `market.ts` `capacityMock` is reworded. `env.ts:32` `SMTP_URL` says "dev and test". The `CLAUDE.md` tree, the chart stack line and the domain files all match. |
| C-12 companies-by-ticker map | **Partly** | `companyByTicker` is exported from `server/dataset.ts:15` and used by `market/index.ts`, `companies/[ticker]` and `sources`. `server/ranking.ts:12` still builds its own copy. |
| C-13 currency and date helpers | **Mostly fixed** | `shiftDays` (`domain/dates.ts`, tested) is used by `companies.ts`, `alphavantage.ts` and `mock.ts`. `convert()` is used in the broker import and Alpha Vantage (`usdBn`, a private method). Two trading-day windows remain: `lastDays` uses `round(d*7/5)`, `AlphaVantageProvider.history` uses `ceil(d*7/5)+7`, and the result is then sliced again by `lastDays`. |
| C-14 holding rules duplicated | **Mostly fixed** | `cents()` and `MAX_LABEL` are in `portfolio.ts`; the editor uses `otherLabel()`; the currency regexes share `CURRENCY_NAMES`; the import uses `addHolding`. `parseMoneyInput` (form input) still sits in `brokercsv.ts:113` rather than next to `checkAmount` in `holdings.ts`. |
| C-15 capacity formatting | **Fixed on the company page** | Facts use `capacity()`, market value uses `usdBn()`. `Scatter.svelte:45` still formats with `toFixed`: see C2-9. |
| C-16 type looseness | **Mostly fixed** | No `!` on the company page; `fundMix`/`fundRegions` are derived; `countryOf`; `lensOf()`/`LENS_KEYS`; `FundLookThrough.source: {asOf,id} \| null`. Region and area zero records are still written out by hand twice in `lookthrough.ts:137-145`. |
| C-17 home payload and source links | **Fixed** | `+page.server.ts` returns only the six fields the page uses. `sourceHref()` is in `lib/sources.ts`, used by `Ref`, `SourceNote` and the home page. Its `n: number \| undefined` parameter is loose: see C2-8. |
| C-18 small route duplications | **Fixed** | `NOT_SET_UP` (`lib/site.ts:5`), `refuse()`/`NO_STORE` (`server/http.ts`); layout links defined once (`L`, plain `const`); `parseTargets(v, strict)` (`portfolio.ts:50`). |

## 2. New findings

### C2-1 (high) Donut centre label shows the GW value as a percentage

**Where:** `src/lib/components/Donut.svelte:45`.

**Evidence.**

- Before C-5 (`40f0cc3`) the component had a local `share = (v) => Math.round((v / total) * 100) + '%'`.
- C-5 replaced it with `format.share(v)`, which expects a 0..1 fraction. The `summary` call (`:34`)
  was updated to `share(d.value / total)`, but the centre label still calls
  `share(slices[active].value)`.
- The slices carry GW (`MixSection.svelte:62`, `value: m.d.value`; `world.csv` has
  `mix_solar 2396.7`).
- Hovering or selecting "Solar" in "Installed capacity by technology" therefore reads
  **"Solar · 239670%"**.
- The e2e test (`review-fixes.spec.ts:163`) only checks `toContainText('Wind ·')`, so it passes.

**Fix.**

```svelte
`${slices[active].label} · ${share(slices[active].value / total)}`
```

Tighten the test to `toHaveText(/^Wind · \d{1,2}%$/)`. Optionally precompute the shares once
(`const shares = $derived(slices.map((d) => d.value / total))`) so neither call site can drift.

### C2-2 (medium) "Save this browser's portfolio to the account" is implemented twice

**Where:**

- `src/routes/account/+page.svelte:21-57` (`readBrowserCopy`, `saveLocal`, its own `base`
  version) and its markup `:185-201`.
- `src/lib/components/AccountNotice.svelte` together with `accountBackend().useBrowserCopy()` /
  `declineBrowserCopy()` (`lib/account-backend.ts:197-224`).

**Problem.** Both implement the same flow: read the browser copy, compare it with the account's,
offer it, confirm a replacement, then save with a version check. They do it in two different ways:

- The account page calls `loadFromAccount`/`saveToAccount` directly, outside the backend's
  serialised chain.
- Its conflict and error texts differ from the portfolio page's.
- It ignores "declined", on purpose (`:40`).
- The markup and copy are near-duplicates ("Save this browser's portfolio to account {handle}",
  "Replace", "Cancel").

Any change to how a browser copy may enter an account now has to be made in two places. This is
the privacy-sensitive path the round-1 store comment wanted in one place.

**Fix.**

1. Make `AccountNotice` (or a smaller `BrowserCopyOffer.svelte`) take the offer and a
   `save(): Promise<boolean>` callback, plus an `ignoreDeclined` flag.
2. On `/account`, build the offer with `browserCopyToOffer` as now, but render the shared
   component.
3. Move the account page's save, with its message mapping, into a small helper in
   `portfolio-sync.ts`, for example `replaceAccountPortfolio(p, base)` returning the user-facing
   text.

**Effect:** about −40 lines, one wording, one save path.

### C2-3 (medium) The largest pages and components grew again; orchestration sits in pages

**Where and problem.**

- **`src/routes/portfolio/+page.svelte` (390 lines, script about 210).**
  - It now holds the whole import workflow: `importFile`, `choose`, `pending`, `undo`/`restore`,
    `change`, about 80 lines.
  - It also holds the badge table and the sync-status text mapping.
- **`src/lib/components/portfolio/HoldingsEditor.svelte` (483 lines).**
  - It has 17 props (`rows`, `currency`, `companies`, `funds`, `importMsg`, `onadd`, `onamount`,
    `onremove`, `oncurrency`, `onimport`, `with2030`, `rate`, `undo`, `onundo`, `pending`,
    `onpending`, `summary`).
  - It covers four jobs: the currency switch, the add form, the list with inline editing, and the
    file import with its pending choice.
- **`src/routes/+page.svelte` (534 lines, script 120).** It now also manages URL state:
  - `record()`;
  - the `early` read of the server-rendered `<select>` before hydration (`:30`);
  - an `$effect` reconciling `?country=` and `?layer=`.
- **`src/routes/account/+page.svelte` (300 lines):** see C2-2.

The components are not broken, but each new behaviour has been added to the page rather than to a
module. That works against the round-1 aim and the "small and maintainable" constraint.

**Fix:**

- Move the import and undo state machine into `src/lib/portfolio-import.svelte.ts`, for example
  `createImportFlow(store, { companies, perEur })` exposing `importFile`, `choose`, `undo`,
  `restore`, `message` and `pending`. The page wires it up; the logic becomes unit-testable like
  `portfolio-store.svelte.ts`.
- Split `HoldingsEditor` into:
  - `AddHoldingForm.svelte` (add form plus its messages);
  - `ImportBox.svelte` (file input, pending choice, import message);
  - the list.

  Pass one `flow` object instead of six import and undo props.
- Move the home page's URL handling (`record`, `isLens`, the effect and the pre-hydration pick)
  into `src/lib/home-url.ts`, with plain functions `parseHomeQuery(url)` and
  `homeQuery(country, layer)`. Test it with Vitest; the e2e spec already covers the hydration
  case.

**Effect:** roughly −150 lines across the pages; each file is back under about 300.

### C2-4 (low) Re-export shims give symbols two or three import paths

**Where:**

- `src/lib/domain/companies.ts:7` re-exports `HORIZON_LABELS`, `HORIZON_SHORT`,
  `horizonDefinition` and `upsidePct` from `horizon.ts`.
- `src/lib/domain/lookthrough.ts:11-12` re-exports `AREAS`, `REGIONS`, `regionOf`, `Area`,
  `horizon` and `Horizon`.

**Problem.** The same symbol is imported from three places:

- `companies/[ticker]/+page.svelte:10,13` takes `HORIZON_LABELS` from `companies.ts`, and
  `AREAS`/`REGIONS`/`horizon` from `lookthrough.ts`;
- `portfolio/+page.svelte:15` takes them from `horizon.ts`;
- `RegionBars` takes `REGIONS` from `areas.ts`.

This is the kind of leftover the round asked to remove. It hides which module owns a rule, for
example that `horizon()` is not look-through maths.

**Fix:** delete both `export { … } from` lines and import from `horizon.ts` and `areas.ts`
directly. That is about 6 import lines to change.

### C2-5 (low) New copies of the holdings-count helper and the "not in list" wording

**Where:**

- The "holding/holdings" count is written three more times:
  - `AccountNotice.svelte:23` `count`;
  - `account/+page.svelte:60` `count`;
  - `account/+page.svelte:180`, inline.

  `format.ts:41` already has `nHoldings`.
- "Not in Leyden's list" appears four times, with two apostrophe styles:
  - `HorizonSplit.svelte:14` (’);
  - `brokercsv.ts:57` `NOT_IN_LIST`;
  - `brokercsv.ts:363`;
  - `lookthrough.ts:231`.

**Fix:**

- Use `nHoldings`.
- Use `NOT_IN_LIST[0]`'s stem, or a `NOT_IN_LIST_NAME` constant, in `HorizonSplit` and
  `holdingLine`.

### C2-6 (low) Constants restated as text next to the code that owns them

**Where:**

- `TargetMixPanel.svelte:55`: "(20% each)". `STARTING_TARGETS` exists, and `sources/+page.svelte:144`
  already interpolates it.
- `sources/+page.svelte:80-81`: "at or below 0.1 GW" and "the 2nd and 98th percentile". These are
  `LOG_FLOOR` and `q(0.02)`/`q(0.98)` in `domain/lenses.ts:33,58`.
- `sources/+page.svelte:137`: `num((ex.split.usGw / ex.split.totalGw) * 100)`. The example's
  region share is computed in the page, while the rest of the worked example runs through
  `lookThrough` "so the page cannot drift from the code" (`sources/+page.server.ts:30`).

**Fix:**

- Interpolate `STARTING_TARGETS.sol`.
- Export `CLIP_QUANTILES = [0.02, 0.98]` from `lenses.ts` and interpolate it together with
  `LOG_FLOOR`.
- Take the US share from `regionShares('win', …)['840']` in `example()`.

### C2-7 (low) E2E specs pinned to CSV values and named after review rounds

**Where:**

- Literal data figures that change with each `npm run fetch-data` or report update:
  - `tests/pages-polish.spec.ts:167` (`'992 MW'`);
  - `:308-316` (`'NextEra Energy owns 40.8 GW'`, `'40.8 kW'`, `'17.5 kW'`, `'about 1.36 kW each'`).
- `pages-polish.spec.ts` and `review-fixes.spec.ts` are named after review rounds (C-10, not
  done).
- Pre-existing fixed waits remain: `review-fixes.spec.ts:243,254` and `interaction.spec.ts:151`
  (`waitForTimeout`). The one at `:254` precedes a negative assertion, which then passes trivially
  if the tap did nothing yet.

**Fix:**

- Read expected figures from `data/` in the spec, or assert the shape
  (`/owns \d+(\.\d)? GW/`). Keep one exact-value check, in a unit test of `example()`.
- When these specs are next touched, regroup them by page.
- Replace `waitForTimeout(300)` plus `not.toContainText` with `expect(...).toContainText(/^\w+ \d+ \w+ \d{4}:/)`
  or a poll.

### C2-8 (low) Source-number lookup written seven times; `sourceHref` accepts `undefined`

**Where:**

- The pattern `sources.find((s) => s.id === id)?.n` appears in:
  - `+page.svelte:66,120`;
  - `portfolio/+page.server.ts:10-11`;
  - `sources/+page.server.ts:7`;
  - `sources/+page.svelte:11`;
  - `SourceNote.svelte:17`.
- `lib/sources.ts:5` `sourceHref(n: number | undefined)` can build `#src-undefined`. The home page
  passes `srcNum('natural-earth')` unchecked (`+page.svelte:152`), which would also print
  "Natural Earth [undefined]".

**Fix:**

- Add `sourceNumber(sources, id): number | undefined` and `sourceById(sources, id)` to
  `lib/sources.ts`.
- Type `sourceHref(n: number)` so the compiler forces the caller to handle a missing source.

### C2-9 (low) The scatter readout formats figures by hand

**Where:** `src/lib/components/Scatter.svelte:45`:
`${d.x.toFixed(1)} GW pipeline … $${d.size.toFixed(1)} bn`.

**Problem.** `format.capacity()` (MW below 1 GW) and `usdBn()` exist for exactly this, and the
company page now uses them. A 0.4 GW pipeline reads "0.4 GW" here but "400 MW" on its company page.

**Fix:**

```ts
`${capacity(d.x)} pipeline … ${usdBn(d.size)} market value`
```

### C2-10 (low) `npm run lint` lints any build copy outside `build/`

**Where:** `eslint.config.js:7`. The ignores are a hand-kept list; `.gitignore` is not read.

**Problem.** Any ignored folder that is not in the list gets linted, for example the reviewers'
`.rb-*` copies, a `coverage/` folder or a second build output. `npm run lint` then fails with
thousands of errors in generated code, as it does in this checkout (5,684 errors, all in
`.rb-*/`).

**Fix:**

```js
import { includeIgnoreFile } from '@eslint/compat';
export default [includeIgnoreFile(fileURLToPath(new URL('.gitignore', import.meta.url))), …];
```

Alternatively, add the patterns to `ignores`. `@eslint/compat` would be a new dev dependency; the
plain `ignores` entry needs none.

### C2-11 (low) Three "round up to a nice number" routines

**Where:**

- `domain/ranking.ts:58` `niceCeil`: steps 1, 1.5, 2, 2.5, 3, 4, 5, 7.5 and 10, changed this round.
- `lib/chart.ts:12` `niceTicks`: steps 1, 2, 2.5, 5 and 10.
- `lib/chart.ts:27` `ticksUpTo`: steps 1, 2, 2.5, 3 and 5.

**Problem.** Each has its own step list, so axes on different pages end on differently "nice"
values. The ranking histogram's axis maths also lives in `domain/` while every other chart's is in
`chart.ts`.

**Fix:** move `niceCeil` to `chart.ts` as `niceCeil(v, steps = …)` and let `ticksUpTo` and the
ranking share one step list. Low priority: tests pin each one.

## Checked and fine

- **Formulas.**
  - New maths is in `lib/domain` with tests:
    - `regionShares`, `fundLookedThrough`, `holdingLine` and the owned/shipped split;
    - `rankingRows`, `stepTarget`/`shownTargets`, `mergeHoldings`, `shiftDays`;
    - `browserCopyToOffer`, `safeNext`, `rateLimitKey`, `sameBrowser`, `maskEmail`.
  - Ratios left in components are chart geometry or one-line shares:
    - `RegionBars` bar widths;
    - `LookThroughPanel.ofBenchmark`;
    - `HorizonSplit` segments.
- **Hard-coded figures.** None in components apart from C2-6. The worked example's tickers
  (NEE, FSLR, VWS, ICLN) are null-guarded, and the example disappears if a row is missing.
- **Market data.** Pages ask `market.covers()` instead of checking the provider name. The Alpha
  Vantage key-less mode reads the cache only. `sourcedCapacity` takes fund source ids from the
  dataset.
- **Public responses.**
  - `/api/ranking` and `/ranking` still go through `publicRanking()` and `toPublicEntry`.
  - `rankingRows` works on `PublicRankingEntry` only.
  - `/portfolio`'s load sends only public data: regions, refs and uncovered tickers.
- **Unused exports.** None that matter.
  - A handful of exports are only used in their own file: `LOG_FLOOR`, `METRIC_ORDER`,
    `TARGET_STEP`, `ON_TARGET_PTS`, `cellCurrency`. These are harmless.
  - Test-only exports of parser internals (`parseWeekly`, `matchWith`, …) are deliberate.
- **Comments.** The added comments explain intent: backoff, hydration, privacy, why a value is
  null. None found that restate the code.
- **`CLAUDE.md`.** The tree lists `areas.ts`, `capacity.ts`, `dates.ts`, `lenses.ts`, `csv.ts`,
  `dataset.ts`, `http.ts`, `sources.ts`, `next.ts` and `scripts/http.ts`. Rule 3 names
  `covers()`. The commands cover `scripts/**/*.test.ts` and the four Playwright servers. These
  `lib/` client modules are described in prose under Accounts but are not in the tree; that is
  fine:
  - `portfolio-store.svelte.ts`
  - `account-backend.ts`
  - `portfolio.ts`
  - `own.ts`
  - `site.ts`
  - `demo.ts`
  - `handle.ts`
