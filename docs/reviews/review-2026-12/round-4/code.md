# Code review, round 4: bugs, security, privacy and code quality

Date: 2026-12-10. Reviewer: senior engineer, whole codebase (`src/`, `scripts/`, `drizzle/`, `tests/`, `Dockerfile`,
compose files) at `a88401b` on `claude/nifty-curie-bo2bki`. Review only: nothing in the repository was changed apart
from this report and its screenshots.

Scratch proofs are in `/tmp/claude-0/s/883531609453/scratchpad/code/`:
- `signin.sh`: signs in through curl on a `NODE_ENV=test` server.
- `vt/b4.test.ts` with `vt/vitest.scratch.mjs`: proves B4-1, B4-3 and B4-4 against the real `data/`.
- `mix.cjs`, `dbdown.cjs` with `proxy.cjs`, `dup.cjs`, `dup2.cjs`, `lan.cjs`, `sweep.cjs`: Playwright proofs.

## Verdict

**No high findings. Two medium bugs, five low ones, and three quality items.**

- The two medium bugs are new:
  - **B4-1.** The target mix reads a fund as mostly "no area". Every area then shows "under your own target".
  - **B4-2.** If the database goes down while a page is open, the user is told they are signed out.
- Auth, CSRF, the privacy allow-list and the Alpha Vantage refresher held up under probing.
- The round-3 fixes still work.

| ID | Severity | Where | Summary | Kind |
| --- | --- | --- | --- | --- |
| B4-1 | medium | `src/lib/domain/lookthrough.ts:206-224`, `src/lib/domain/targetmix.ts:51-54`; `/portfolio` with a fund, both viewports | A fund's area mix covers only the holdings Leyden lists (ICLN 30%, TAN 16%). Its shares are divided by the whole amount, so every area reads "under" and the "below your own target" amounts add up to the part that has no area. With no price for the fund, its area mix and regions vanish altogether | clear fix |
| B4-2 | medium | `src/hooks.server.ts:39`, `src/routes/api/portfolio/+server.ts:14`, `src/routes/account/+page.server.ts:52-55`; `/portfolio` and `/account` signed in | If the database becomes unreachable after the page has loaded, `/api/portfolio` and the account actions answer 401 "Sign in first." The page then says "You are signed out; changes are not saved. Sign in again" | clear fix |
| B4-3 | low | `src/lib/portfolio.ts:83`, `src/routes/portfolio/+page.svelte:101`, `HoldingsEditor.svelte:149`; `/portfolio` | A saved portfolio that holds one ticker twice crashes `/portfolio` with `each_key_duplicate`. Both parsers accept such a portfolio, and `npm run seed:dev` creates one (`dev_seed_01`) | clear fix |
| B4-4 | low | `src/lib/server/market/alphavantage.ts:307-309,323` | The Alpha Vantage market value is rounded to $0.1 bn before it is used to compute the stake. A $1.249 bn company counts as $1.2 bn (+4% watts). Below $0.05 bn it becomes "no market value" | clear fix |
| B4-5 | low | `src/lib/server/auth/cookie.ts:18`, `src/hooks.server.ts:22-28` | A production server reached over plain `http://` on a non-localhost host sets `__Host-`/`Secure` cookies that browsers drop. Sign-in can never work, and the server gives no warning | clear fix |
| B4-6 | low | `src/hooks.server.ts`, `vite.config.ts` | No security headers. There is no CSP (which would also enforce "no third-party requests"), no `frame-ancestors`/`X-Frame-Options`, no `nosniff`, and no site-wide `Referrer-Policy` | clear fix |
| B4-7 | low | `.dockerignore` | `.env`, `.env.*`, `.cache/` and `.claude/` are not ignored. `COPY . .` puts the Alpha Vantage key and the database password into the build stage's layer | clear fix |
| C4-1 | medium | `src/routes/api/portfolio/+server.ts` (no test), repository root (no CI) | The privacy-critical `/api/portfolio` handler has no unit test. Its only coverage is account specs that skip without `TEST_DATABASE_URL`, and there is no CI to run them. B4-2 slipped through this gap | clear fix |
| C4-2 | low | `PaceSection.svelte:18-51`, `ScenarioChart.svelte:37,72-73,108`, `LookThroughPanel.svelte:85`, `companies/[ticker]/+page.svelte:97-98`, `src/app.html:6` | Number formatting is still done in components (`toFixed`, a plain space before the unit), against "all display formatting in `format.ts`, NBSP between number and unit". `app.html` hard-codes "11.2 TW by 2030" | clear fix |
| C4-3 | low | `package.json` `engines` | `"node": ">=22"`, but the data scripts run `.ts` files directly, which needs Node 22.18 or later (type stripping on by default) | clear fix |

None of these settles an **(open)** item in CLAUDE.md.

## Checks run

- **`npm test`**: 42 files, **623 tests, all pass** (round 3: 616).
- **`npm run lint`**: ESLint 0 problems. svelte-check: 977 files, 0 errors, 0 warnings.
- **Playwright**: not run. `playwright.config.ts` starts with `npm run build`, which this brief rules out. Instead,
  `sweep.cjs` loaded 14 URLs on desktop and Pixel 7, on the mock server and the Alpha Vantage server, and listened for
  page errors, console errors and warnings, and HTTP errors ≥ 400. All 56 combinations were clean.
- **Servers** (all stopped by PID). Databases `code4_rev` (dropped at the end):
  - 4840: `NODE_ENV=test`, mock provider.
  - 4841: test, Alpha Vantage with a copy of `tests/fixtures/alphavantage-cache.json`. **Made-up figures.**
  - 4842: test, no database, Alpha Vantage with the same fixture plus a made-up ICLN price series (BEP's, copied).
  - 4843: test, database reached through a small TCP proxy (`proxy.cjs`), so the database could be "unplugged" mid-session.
  - 4844: `NODE_ENV=production`, `ORIGIN=http://leyden.lan:4844`. Chromium mapped `leyden.lan` to 127.0.0.1.
- **`npm run seed:dev`** was run against `code4_rev`.

## Round-3 findings and earlier fixes

- **B3-1 (legacy cookie):** fixed. On the production server, a valid session sent as `leyden_session` is ignored. The
  same secret as `__Host-leyden_session` signs in.
- **B3-2 (Undo and currency):** fixed. The key includes the currency (`portfolio-edits.svelte.ts:43`), and there is a test.
- **C3-1 and C3-2:** fixed. One `basisTags` in `capacity.ts`, used by holding lines and company pages. `nHoldings` and
  `percents` are used where the local copies were.
- No regressions found.

## B4-1 (medium): the target mix treats most of a fund as "no area"

**What I saw.**
- `fundLookThrough` (`capacity.ts:156`) builds a fund's area mix from the holdings Leyden lists only, so the mix
  "sums to the share looked through". From `data/fund-holdings.csv`, that is 29.9% for ICLN and 15.7% for TAN.
- `lookThrough` adds `amount × mix[a]` to `byArea` (`lookthrough.ts:212`), but adds the whole amount to `transition`.
- `compareMix` divides each area by `transition` (`targetmix.ts:51,54`).

So for a fund holding, the five shares add up to about 30%, not 100%. With the user's own targets, every area reads
"under". The "below your own target" amounts add up to the 70% that has no area. Read literally, the panel tells the
user to put €7,012 more into the five areas.

A second problem: when the provider has no price for the fund (`s` is null), the fund branch skips the mix and the
regions entirely (`lookthrough.ts:222-224`). The page then shows "Now 0%" in all five areas, and the regions show
"Not split by country" only. Both the fund's holdings and its country weights come from `data/` and do not need a
price. Companies without a price do keep their area and regions (`lookthrough.ts:226-233`).

**Steps.**
1. Alpha Vantage server with a made-up ICLN price (4842).
2. Set `leyden-portfolio` = ICLN €10,000 with targets of 20% each. Open `/portfolio`.
3. Result: Solar "Now 10% · 10 percentage points under, €969 below your own target", Wind 5%/€1,481, Storage
   4%/€1,643, Grid 0%/€2,000, Builders 11%/€919. Screenshot: `code/b4-fund-mix-priced-desktop.jpg`.
4. On 4841, with the fixture as shipped (no ICLN price): all five areas read "Now 0% · 20 percentage points under,
   €2,000 below your own target". Screenshot: `code/b4-fund-mix-desktop.jpg`.
5. Unit proof (`vt/b4.test.ts`): the current shares add up to 29.9%, the `toMatch` amounts add up to €7,012, and every
   status is `'under'`.

**Why it matters.** The most common holding of a small eco investor is a clean-energy ETF. For them, the mix panel is
wrong in every row, and it reads as a nudge to buy more in every area. CLAUDE.md wants the target mix to stay neutral.
The mock provider hides the problem: its fund mixes add up to 1.

Usability's U4-2 ("gaps that do not add up") is a different cause: starting values that become targets.

**Fix.**
- Keep the rule in `lib/domain`: let `lookThrough` return an `unclassified` amount (fund amount × (1 − Σ mix)), as it
  already does with `unsplit` for regions.
- Have `compareMix` compare against `transition − unclassified`, and show one "Not classified by area" row, as the
  regions panel shows "Not split by country".
- Give `sourcedCapacity`'s fund mix and regions to `lookThrough` even when there is no snapshot. For example, take
  `fund` from the page data rather than from the snapshot, or let the snapshot-less branch read `dataset.funds`.
- Add a unit test with ICLN from `data/`: shares of the classified part add up to 100%, and no "under" appears when
  the user's targets match.

## B4-2 (medium): a database outage mid-session reads as "signed out"

**What I saw.**
- When the session lookup fails, the hook sets `locals.user = null` and `accountUnreachable = true`
  (`hooks.server.ts:33-39`).
- `/api/portfolio` checks only `user` and answers **401 "Sign in first."** (`+server.ts:14`). The client maps 401 to
  `'signed-out'` (`portfolio-sync.ts:17`).
- `/portfolio` then shows "You are signed out; changes are not saved. Sign in again on the Account page."
  `BrowserCopyOffer` says "Your session ended". The account actions (`signedIn()`, `account/+page.server.ts:52`) also
  answer 401 "Sign in first."
- CLAUDE.md says that with the database down, a signed-in user keeps the cookie and the pages say the account can't be
  reached. That holds for a page *load*, not for a save from a page already open.

**Steps.**
1. Server 4843, whose database goes through `proxy.cjs`. Sign in as bob (`signin.sh`) and save a portfolio: 200.
2. Kill the proxy.
3. `PUT /api/portfolio` → `401 {"error":"Sign in first."}`. `GET` → 401. `POST /account?/handle` →
   `{"type":"failure","status":401,…"Sign in first."}`. The server logs `[auth] session lookup failed … ECONNREFUSED`.
4. In Chromium (`dbdown.cjs`): load `/portfolio` ("Changes are saved to your account."), kill the proxy, and edit an
   amount. The status line becomes "You are signed out; changes are not saved. Sign in again on the Account page."
   Screenshot: `code/b4-db-down-signed-out.jpg`.

**Why it matters.** The message is false and sends the user to sign in, which cannot work while the database is down.
The pending change is in fact kept (`account-backend.ts` `send()`) and sent with the next change once the database is
back, but the user is told otherwise.

**Fix.**
- In `guard()` (`/api/portfolio`) and `signedIn()` (account actions), answer 503 when `locals.accountUnreachable` is
  set, before the 401 check. The client already maps 503 to `'unavailable'`, whose text is right: "Could not reach
  your account …".
- Add a route unit test for it (see C4-1).

## B4-3 (low): one ticker held twice crashes the portfolio page

**What I saw.**
- `parsePortfolio` and `salvagePortfolio` accept a holdings list with the same ticker twice (`portfolio.ts:83`).
- `/api/portfolio` stores it.
- The portfolio page keys rows by ticker (`+page.svelte:101`; `HoldingsEditor.svelte:149` `{#each rows as h, i (h.key)}`).
  Svelte throws `each_key_duplicate`, and the page becomes the site's "Something went wrong" error page.
- The UI's own paths merge duplicates (`addHolding`, the broker import), so a user cannot create one through the UI.
  But `scripts/seed-dev.ts:37-40` draws tickers at random, and `dev_seed_01` gets `600905, NKT, NKT`.

**Steps.**
1. `localStorage['leyden-portfolio'] = {"v":2,"currency":"EUR","holdings":[{"ticker":"NEE","amount":1000},{"ticker":"NEE","amount":500}],"targets":null}`,
   then open `/portfolio`. The console shows `https://svelte.dev/e/each_key_duplicate`, and the page reads "Error 500
   Something went wrong" (`dup.cjs`).
2. Signed in as `dev-seed-01@seed.invalid` on 4840, `/portfolio` on Pixel 7 shows the same error page
   (`dup2.cjs`, screenshot `code/b4-duplicate-ticker-phone.jpg`).

**Why it matters.**
- The page is unusable until the copy is removed: from `/account` for the account, by hand for localStorage.
- A future format change, an older client or a hand-edited backup can produce this.
- The parser's contract ("a valid Portfolio") should rule it out.

**Fix.**
- Merge repeated tickers in `parseHolding`'s caller, adding the amounts with the cap as `addHolding` does, in both
  parsers. Or reject them in the strict parser and merge them in the salvage parser.
- Key the rows by index plus ticker, as a second guard.
- Make the seed script draw without replacement.

## B4-4 (low): the market value is rounded before the stake is computed

**What I saw.** `AlphaVantageProvider.usdBn` rounds to one decimal of a billion
(`Math.round(… / 1e8) / 10`, `alphavantage.ts:309`). `snapshot()` stores the rounded value as `marketCapUsdBn`
(`:323`), and look-through divides by it.

**Steps.** `vt/b4.test.ts`: an overview with `MarketCapitalization` 1,249,000,000 USD gives `marketCapUsdBn` 1.2.
Every watt of a JinkoSolar- or Canadian Solar-sized holding is then 4.1% too high. A cap under $0.05 bn becomes 0,
then `null`, so the holding reads "no market value from the market data provider".

**Why it matters.** It is small, but it is a hidden error in the ranking measure and in each holding line. The
rounding is a display choice applied in the data layer. The mock provider's values are display-rounded too, so tests
do not notice.

**Fix.** Store the unrounded value (`convert(amount, currency, 'USD', perEur) / 1e9`), and round only in
`format.ts usdBn()` at display time.

## B4-5 (low): over plain HTTP, sign-in fails silently in production

**What I saw.**
- In production both cookies get the `__Host-` prefix and `Secure` (`cookie.ts:9-19`). Browsers drop such cookies on
  `http://` origins other than localhost.
- The only warning (`localOriginServedElsewhere`) covers a loopback ORIGIN reached under another host.

**Steps.**
1. Server 4844: `NODE_ENV=production`, `ORIGIN=http://leyden.lan:4844`. Chromium maps `leyden.lan` to 127.0.0.1.
2. Submit the sign-in form (`lan.cjs`).
3. The response carries `set-cookie: __Host-leyden_signin=…; Secure; …`. `context.cookies()` afterwards is `[]`.
4. With SMTP set, the emailed link would then be refused as "another browser", whatever the user does.

**Why it matters.** A self-hoster who runs `docker compose up` on a LAN box and sets `ORIGIN=http://192.168.1.10:3000`
gets a sign-in that never works and a misleading refusal. CLAUDE.md says to serve production over HTTPS, but nothing
at run time says so.

**Fix.** At start (`init` in `hooks.server.ts`), when production and `ORIGIN` is `http:` and its host is not loopback,
log one clear line. For example: "ORIGIN is http://…: browsers drop the Secure sign-in cookies; serve over HTTPS or
sign-in will fail". Optionally also refuse to send links, with the existing "Sign-in is not configured" message.

## B4-6 (low): no security headers

**What I saw.** `curl -I /` returns only `content-type`, `etag` and `x-sveltekit-page`:
- no `Content-Security-Policy`;
- no `X-Frame-Options` or `frame-ancestors`;
- no `X-Content-Type-Options`;
- no site-wide `Referrer-Policy` (only `/auth/verify` sets `same-origin`).

There is no `csp` option in `vite.config.ts`, and no headers are set in `hooks.server.ts`.

**Why it matters.**
- Signed-out portfolios live in `localStorage`, so any injected script could read them. Svelte escapes output and
  there is no `{@html}`, so this is defence in depth, not an open hole.
- A CSP with `default-src 'self'; connect-src 'self'; frame-ancestors 'none'` would also *enforce* the promise that
  the app makes no third-party requests, the privacy rule in CLAUDE.md.
- `SameSite=Lax` already blocks most cross-site framing of a signed-in page. A sibling subdomain is same-site, though.

**Fix.**
- Turn on SvelteKit's CSP in `sveltekit({ adapter, csp: { mode: 'auto', directives: { 'default-src': ['self'], 'img-src': ['self', 'data:'], 'style-src': ['self', 'unsafe-inline'], 'frame-ancestors': ['none'], 'base-uri': ['self'], 'form-action': ['self'] } } })`.
  `style-src` needs `unsafe-inline` for Svelte's `style:` directives.
- Set `X-Content-Type-Options: nosniff` and `Referrer-Policy: same-origin` in `handle`.
- Add one e2e check that no request leaves the origin.

## B4-7 (low): the Docker build context includes `.env`

**What I saw.** `.dockerignore` lists only `node_modules`, `build`, `.svelte-kit`, `test-results`, `playwright-report`,
`.git` and `docs`.

CLAUDE.md tells maintainers to put `ALPHAVANTAGE_API_KEY` and `POSTGRES_PASSWORD` in `.env`. `Dockerfile:5`
(`COPY . .`) then copies `.env` into the build stage. The same goes for `.env.*`, `.cache/market.json` and
`.claude/settings.local.json`.

The final stage copies only `build`, `node_modules` and `drizzle`, so the runtime image is clean. The secrets stay in
the builder layer, though, in the local build cache. They are exposed by `docker build --target build`, or by a
registry cache export with `mode=max`.

**Why it matters.** This is a cheap leak path for the one paid-tier secret and the database password.

**Fix.** Add `.env`, `.env.*`, `.cache`, `.claude` and `.rb-*` to `.dockerignore` (mirroring `.gitignore`).

## C4-1 (medium): the account API has no unit test and nothing runs the account specs

**What I saw.**
- Route actions have `server.test.ts` files: `account`, `auth/signout`, `ranking`. The JSON endpoint that stores
  private portfolios (`/api/portfolio`) has none.
- Its rules are covered only by `tests/accounts.spec.ts`, which skips without `TEST_DATABASE_URL` (`:125`): same
  origin, owner only, 64 KiB, the content type, the `x-portfolio-base` header, and the 401/409/413/415 codes.
- The repository has no CI configuration (no `.github/`), so the specs run only when someone starts them by hand with
  a database. The database-down server in `playwright.config.ts` points at a closed port from the start, so no test
  can cover an outage *after* sign-in. That is exactly B4-2.

**Why it pays off.** The endpoint is the main privacy boundary for signed-in users. A `vi.mock`-based test like
`account/server.test.ts` costs about 60 lines. It would pin the guard order: not set up → 503, unreachable → 503,
cross-origin → 403, signed out → 401, wrong type → 415, too large → 413, bad base → 400, conflict → 409.

**Fix.**
- Add `src/routes/api/portfolio/server.test.ts`.
- Add a small CI workflow: lint, `npm test`, and Playwright with a `postgres` service and `TEST_DATABASE_URL`.
  GitHub Actions is free for public repositories. Ask the owner if the repository is private.

## C4-2 (low): formatting and a figure outside their homes

**What I saw.**
- `PaceSection.svelte:18,21-22,31-32,41,51` and `ScenarioChart.svelte:37,72-73,108` format rates and TW with
  `toFixed` and a plain space. Examples: `x.toFixed(1) + ' ' + target.unit`, and `{target.value} {target.unit}`.
- `LookThroughPanel.svelte:85` prints `(population / 1e9).toFixed(1)` billion.
- The mock plan rows on company pages use `num(…) + ' GW'` (`companies/[ticker]/+page.svelte:97-98`).
- CLAUDE.md says all display formatting lives in `format.ts`, with an NBSP between number and unit. `format.ts` does
  so (`NBSP`, `capacity()`, `power()`), but these lines bypass it, so "11.2 TW" can break between number and unit on a
  phone.
- `src/app.html:6` hard-codes "11.2 TW by 2030" in the meta description, outside `data/world.csv`.

**Why it pays off.** The Pace section is the site's headline. One `pct(rate)` and one `tw(v, digits)` in `format.ts`
replace about ten hand-written formats, and they pick up the NBSP and the minus sign that Design's D4-14 asks for in
one place.

**Fix.**
- Add `rate(v)` ("16.8%") and use `capacity()` for TW in these components.
- Set the meta description in `+layout.svelte`'s `<svelte:head>` from `world.target`, or drop the figure from it.

## C4-3 (low): the Node version floor is too low for the scripts

**What I saw.**
- `package.json` says `"engines": { "node": ">=22" }`.
- `fetch-data`, `fetch-funds` and `seed:dev` run `.ts` files with plain `node`. That works only where type stripping
  is on by default (Node 22.18 and later). On 22.0–22.17 they fail with a syntax error.
- `NODE_USE_ENV_PROXY` is newer than 22.0 too: check the exact minor version before pinning.
- The Docker image (`node:22-alpine`) is current, so only developers are affected.

**Fix.** Raise `engines` to the lowest version that runs the scripts (at least `>=22.18`), and say so in the README.

## Checked and fine

- **CSRF.** On 4840, a POST with `Origin: http://evil.example` answers 403 at `/auth/signout` (with or without a form
  content type) and at `/account?/visibility`. `PUT /api/portfolio` without Origin → 403; with `text/plain` → 415.
- **Auth flow.**
  - Tokens and session ids are hashed. The nonce is bound per browser. GET on `/auth/verify` only shows the page.
  - `safeNext` checks again after normalising. Sign-in ends the previous session.
  - The per-email limiter releases on failure. The `+tag` is folded.
  - Email addresses with commas cannot reach another inbox: the regex allows one `@`.
- **Privacy.**
  - `/api/ranking` and the ranking page go through `toPublicEntry`, and `ranking.test.ts` checks for leaks.
  - Add-form inputs have no `name`, so a submit before hydration sends nothing in the URL.
  - Logs carry only error class and code (`errorlog.ts`). The Alpha Vantage key is never in a log line.
- **Alpha Vantage refresher.**
  - Budget per UTC day, spread over the day.
  - `LimitReached` stops for the day. Failed jobs back off from 1 hour, doubling up to 24 hours.
  - Cache writes are atomic. A missing key reads the cache only.
  - ETF overviews come back empty, cost 2 calls a week and are harmless, since funds are looked through by holdings.
  - Latent: the `London: '.LON'` suffix would read prices in pence. No company uses it.
- **SSR and hydration.** The 56-page sweep was clean.
- **Startup race (noise only).** Two servers started at once on a fresh database: one logged
  `[db] migrations could not be applied yet … 23505`, then recovered on the next request. Compose runs one app.
- **Migration 0002.** It was removed in `22a6e4e` ("never deployed"). A developer database that applied it keeps an
  unused `legacy_cookie` column with a default. Harmless.
- **Dependencies.** Seven runtime packages, no chart or UI library. Fine.

## Possible memory items for the main session

- (From this review) A scratch vitest outside the repository must import with absolute paths
  (`/home/user/leyden/src/lib/...`): `#lib/*` resolves only from files inside the package. Config: spread
  `/home/user/leyden/vite.config.ts` and set `test.dir` to the scratch folder and `test.root` to the repo.
- (From this review) To test a database outage mid-session, point `DATABASE_URL` at a small Node TCP proxy to
  port 5432 and kill the proxy after signing in.
