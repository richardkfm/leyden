# Clean code review, round 3 (final), December 2026

Reviewer: clean code. Scope: `git diff 4db997f..HEAD` ("Record the pipeline mix as open" up to `fe53128`), 85 files
in `src/ scripts/ tests/ CLAUDE.md eslint.config.js`, +2,037/-1,011, read against `CLAUDE.md` at HEAD and
`docs/reviews/review-2026-12/round-2/clean-code.md`. Review only: nothing in the repository was changed.

## Verdict

**Clean: no high or medium findings.** C2-1 (high), C2-2 and C2-3 (medium) are fixed. Of the eight low round-2
findings, five are fixed and three are partly fixed; the leftovers are small. The round-3 work adds and then removes
the consolidated exclusion. That work left no dead plumbing: `figureBases` and the `basis` option feed the holding-line
tags, and the ranking no longer passes bases. Two new low findings.

### Checks run

- `npm test`: **616 tests in 42 files pass** (round 2: 565 in 38). New test files:
  - `home-url.test.ts`
  - `portfolio-edits.svelte.test.ts`
  - `server/auth/cookie.test.ts`
  - `routes/ranking/server.test.ts`
- `npm run lint`: **passes** (ESLint with 0 problems; svelte-check: 977 files, 0 errors, 0 warnings). This holds even
  with the reviewers' `.rb-*/` copies present in the checkout.
- `waitForTimeout`: none left in `tests/`.
- Playwright: not run, as the brief asks.

### Sizes (total lines, CSS in brackets)

| File | Round 2 | Now |
| --- | ---: | ---: |
| `routes/+page.svelte` | 534 (275) | 532 (274); script 123 |
| `portfolio/+page.svelte` | 390 (74) | **279** (72) |
| `portfolio/HoldingsEditor.svelte` | 483 (207) | **298** (130) |
| `portfolio/AddHoldingForm.svelte` | (new) | 156 (41) |
| `portfolio/ImportBox.svelte` | (new) | 105 (41) |
| `lib/portfolio-edits.svelte.ts` | (new) | 156 |
| `account/+page.svelte` | 300 (64) | **251** (61) |
| `BrowserCopyOffer.svelte` (new) / `AccountNotice.svelte` | 0 / 106 | 126 / 41 |
| `companies/[ticker]/+page.svelte` | 363 (132) | 423 (140) |

## 1. Round-2 findings

| ID | Status | Evidence |
| --- | --- | --- |
| C2-1 Donut centre label | **Fixed** | `Donut.svelte:26` computes `shares` once. The arcs, the summary and the centre label (`:45`) all use it. The test is now `toHaveText(/^Wind · \d{1,2}%$/)` (`review-fixes.spec.ts:163`). |
| C2-2 browser-copy save twice | **Fixed** | One `BrowserCopyOffer.svelte`, used by `AccountNotice` (`/portfolio`) and directly by `/account` (`declinable={false}`). One save path: `accountBackend().useBrowserCopy()` now returns `'saved' \| SyncError`. The account page builds its backend with `ignoreDeclined: true`. The account page's own `readBrowserCopy`/`saveLocal` are gone, and the `deleted`/`signedOut` load fields went with them. |
| C2-3 large pages | **Fixed** | All list edits, the import, Undo and the currency switch moved to `createPortfolioEdits` (`portfolio-edits.svelte.ts`), with unit tests. `HoldingsEditor` was split into `AddHoldingForm` and `ImportBox`. Its props went from 17 to 8, and it passes one `edits` object. URL handling moved to `lib/home-url.ts` (tested). The home page did not shrink (its script is still 123 lines; the bulk is 274 lines of CSS), but the logic left it. |
| C2-4 re-export shims | **Fixed** | No `export … from` is left in `lib/domain`. The only re-export is `linkOrigin` in `auth/index.ts`, which predates this round. Imports now name the owning module (`areas.ts`, `horizon.ts`). |
| C2-5 count helper and "not in list" wording | **Partly** | "Not in list" now comes from one constant: `NOT_IN_LIST_TEXT`/`NOT_IN_LIST_NAME` (`lookthrough.ts:14-15`). The plural helper still has two local copies: see C3-2. |
| C2-6 constants restated as text | **Partly** | "(20% each)" now reads `STARTING_TARGETS.sol` (`TargetMixPanel.svelte:55`). The log floor now reads `LOG_FLOOR` (`sources/+page.svelte:81`). Two items are unchanged: "the 2nd and 98th percentile" is still literal (`sources/+page.svelte:82`), and the worked example's US share is still worked out in the page (`:141`). |
| C2-7 specs pinned to CSV values, fixed waits | **Mostly fixed** | `tests/data.ts` reads the expected figures from `data/` (`companyFigure`, `countryFigure`, `worldFigure`, `plain`). `waitForTimeout` was replaced by `frames(page, n)` (`tests/ready.ts`); the two remaining uses are deliberate "nothing changes" checks. Still open: `pages-polish.spec.ts` and `review-fixes.spec.ts` are named after review rounds and not regrouped by page, even though `pages-polish` grew by 81 lines this round. |
| C2-8 source lookup and `sourceHref(undefined)` | **Fixed** | `sourceById` and `sourceNumber` are in `lib/sources.ts`, and `sourceHref(n: number)` takes a number only. No `s.id === id` lookups are left outside `sources.ts`. The home map note is skipped when Natural Earth is missing (`+page.svelte:150`). |
| C2-9 scatter readout | **Fixed** | `Scatter.svelte:58` uses `capacity()` and `usdBn()`. |
| C2-10 lint and build copies | **Fixed** | `eslint.config.js` turns `.gitignore` into ignores, plus `.claude/`, `docs/` and `.rb-*/`. Lint passes in this checkout. |
| C2-11 three nice-number routines | **Fixed** | There is now one `niceCeil(v, steps)` in `chart.ts`, and `NICE_STEPS` is shared by `niceTicks` and `ticksUpTo`. The ranking passes its own finer `AXIS_STEPS`, named and explained (`domain/ranking.ts:60`). |

## 2. New findings

### C3-1 (low) The basis-tag rule and its type are written twice

**Where:**

- `src/lib/domain/lookthrough.ts:265-271`: `holdingLine` keeps an `explained` flag, so only the first
  consolidated tag says "includes partners' shares".
- `src/routes/companies/[ticker]/+page.svelte:41`: `firstConsolidated` re-implements the same rule with its own
  find over `CAP_ROWS`. It is applied at `:153`.
- `lookthrough.ts:59` declares `Bases = Partial<Record<CapacityMetric, Basis>>`.
- `capacity.ts:71` `figureBases` spells out that same type again in its return type.

**Problem.** Rule 1 says a rule should live in `lib/domain` once. The "explain at the first consolidated tag" rule
is in one domain function and one page. If the wording or the rule changes, for example to explain at every tag, the
two places can drift.

**Fix:**

- Add `basisTags(bases: Bases | undefined, shown: CapacityMetric[]): Partial<Record<CapacityMetric, string>>` to
  `capacity.ts`. It returns the tag text per metric and explains at the first consolidated one among `shown`.
- `holdingLine` passes the metrics it shows (W > 0). The company page passes the `CAP_ROWS` metrics whose value is
  non-zero.
- Move `Bases` to `capacity.ts`, and let `figureBases` return `Record<string, Bases>`.

### C3-2 (low) Small formatting left in components

**Where:**

- `src/lib/components/BrowserCopyOffer.svelte:29`: a local `count` that duplicates `format.ts` `nHoldings`
  (carried over from `AccountNotice` when it was split out).
- `src/routes/account/+page.svelte:161`: the same plural written inline.
- `src/routes/ranking/+page.svelte:60` (new this round):
  `data.viewer.noMarketValue < 0.005 ? 'Under 1%' : share(…)`. A share rule now sits in the page, next to the
  list-aware `percents()` that `RegionBars` adopted in this round for the same "never read 0%" problem.

**Fix:**

- Use `nHoldings` in both places.
- Either add `shareAtLeast(v)` ("under 1%" below 0.005) to `format.ts` and use it here, or use `percents([v])[0]`.

## Checked and fine

- **Consolidated exclusion and its removal.** No dead plumbing is left.
  - `leftOut`, `builtLeftOut`, the `consolidated` zero reason and the ranking's bases are all gone (`c9f0384`).
  - `figureBases` → `portfolio/+page.server.ts:36` → `lookThrough({ basis })` → `HoldingLook.basis` →
    `holdingLine` is one live path. Mock figures get `{}`.
  - `server/ranking.ts` calls `lookThrough` without bases, which is correct now that figures count as reported. A unit
    test checks that the watts are the same with or without bases (`lookthrough.test.ts:135`).
  - The company page reads `data.figures`, which is `{}` under mock capacity, so mock values carry no tags.
  - `data.ts` rejects an unknown `basis`. `data.test.ts:151` checks that each tagged row's note supports its basis.
- **Architecture rules.**
  - The new logic sits in pure or tested modules: `home-url.ts`, `portfolio-edits.svelte.ts` and `cookie.ts`.
  - The mock provider now goes through `companyCapacity` (`ee3a253`), so mock and real figures follow one group rule.
  - The ranking's new `noMarketValue` is a share computed server-side by `rankingLookThrough`, and only for the
    viewer's own entry.
  - No figure is hard-coded in a component.
- **Unused exports.** The only new ones are `NICE_STEPS`, `BASES`, `isLensKey`, `HomeQuery` and `PendingImport`.
  These are used only in their own file and are harmless. No unused functions or components.
- **Types.** No new `any`, casts or `!` beyond those in round 2. `useBrowserCopy` now returns a union instead of a
  boolean, and `HoldingsEditor` props are typed through `PortfolioEdits`.
- **Comments.** About 150 comment lines were added. They explain focus handling, hydration, the `__Host-` prefix,
  atomic writes and the reasons behind rules. None restate the code.
- **Tests.**
  - New unit tests cover `parseHomeQuery`/`homeQuery`, every portfolio edit including Undo after another tab's
    change, the cookie names and the legacy fallback, the ranking viewer share, `writeAll`, `niceCeil` steps, and the
    portfolio format version.
  - The e2e figures are read from `data/`.
  - Some e2e tests assert removed copy with `not.toContainText(...)`, as regression guards. They are harmless.
- **Sizes.** The portfolio page, `HoldingsEditor` and the account page are all under 300 lines.
  `companies/[ticker]/+page.svelte` grew to 423 lines with the fund-holdings fold, the `countries` snippet and the
  basis tags. It is acceptable now, but if it grows again, the `countries` snippet (about 45 lines) is the natural
  `CountriesActive.svelte`.
- **`CLAUDE.md` matches the code.** Checked against the code:
  - the tree entries for `home-url.ts`, `portfolio-edits.svelte.ts`, `BrowserCopyOffer`, `portfolio/` and
    `tests/data.ts`;
  - the `basis` column and the hand-editing rule;
  - "Figures count as reported";
  - the ranking's share without a market value;
  - the cookie names, the path `/` and the `legacy_cookie` removal note;
  - `writeAll`;
  - the ESLint ignores;
  - format version `v: 2`.

  The `(open)` items are not contradicted by the code.

## Remaining (all low)

- C2-5: the rest of the plural helper copies, covered by C3-2.
- C2-6: the percentile text and the US share in the worked example.
- C2-7: the specs are still named after review rounds.
- C3-1: the basis-tag rule in two places.
- C3-2: the local plural and "Under 1%" formatting.
