# Code review, round 2: bugs, security, privacy (December 2026)

Date: 2026-12-05. Diff reviewed: `git diff fdc61ad..66aece1 -- src scripts drizzle compose.yaml Dockerfile playwright.config.ts`
(126 files, +4,251/−1,239). Later commits on the branch touch `docs/` only. Review only: nothing under `src/`, `data/`,
`tests/`, `scripts/` or config was changed.

Scratch proofs are in `/tmp/claude-0/s/807964934701/scratchpad/bugs2/`:
- `undo.cjs`: B2-1, Playwright.
- `targets.mts`: B2-2.
- `next.mts`: B2-3.
- `broker.mts`, `av-starve.mts`, `budget2.mts`, `coverage.mts`, `legend.mts`, `mode.mts`: re-checks of round 1.

## Verdict

**Clean of high findings. One medium remains (B2-1), so the area is not yet fully clean.**

- All ten round-1 findings are fixed. B-6 is fixed in the code, but CLAUDE.md still describes the old behaviour.
- The sign-in binding (B-1) holds. A link opened in another browser is refused at GET and at POST, a forged nonce is refused, and a link cannot be replayed.
- Public responses still carry no private data.

**New findings: 1 medium, 5 low.**

| ID | Severity | Where | Summary |
| --- | --- | --- | --- |
| B2-1 | medium | `src/routes/portfolio/+page.svelte:126-141` | Undo restores a stale copy after the list was reloaded from another tab or device, and silently overwrites the newer change |
| B2-2 | low | `src/lib/portfolio.ts:19,65` | A target mix of 25/20/20/15/20 cannot be set: every update turns it into "not set", and the panel jumps back to 20% each |
| B2-3 | low | `src/lib/server/auth/next.ts:8-21` | `safeNext` is not idempotent: `/.//evil.example` gives `//evil.example`. Not exploitable today, because every redirect checks again |
| B2-4 | low | `scripts/fetch-data.ts:114` | `countries.csv` is written before the IRENA world, World Bank, ECB and fund calls, so a later failure leaves a mixed set of files |
| B2-5 | low | `src/lib/server/auth/mail.ts:28-34`, `src/routes/auth/request/+page.svelte` | Nothing tells the user that the link only works in the browser that asked for it; links opened from in-app mail browsers are refused |
| B2-6 | low | `src/lib/server/auth/cookie.ts:5-35` | No `__Host-` cookie prefix. On a domain where someone else controls a sibling subdomain, cookie tossing can defeat the binding or plant a session |

## Checks run

- **`npm test`**: 38 files, 565 tests, all pass.
- **`npm run lint`**: fails only because ESLint walks the reviewers' build copies `.rb-*/` (5,684 errors, all in `.rb-*/server/*.js`).
  - On the source, `npx eslint . --ignore-pattern '.rb-*/**'` is clean.
  - `npm run check` reports 0 errors and 0 warnings in 967 files.
  - This is not a code problem. For future review rounds, add `.rb-*` to the ESLint ignores, or put the copies outside the repository.
- **Servers** from `.rb-bugs`:
  - Port 4730: `NODE_ENV=test`, database `bugs2_rev`.
  - Port 4731: database on a closed port.
  - Port 4732: Alpha Vantage provider, fixture cache, no key.
  - All three servers are stopped, the database is dropped and `.rb-bugs` is removed.
- **Smoke test**:
  - Every main page, both servers: 200, or the expected 301/404.
  - All 38 company pages under the Alpha Vantage provider: 200.

## 1. Round-1 findings

| ID | Status | Evidence |
| --- | --- | --- |
| B-1 login CSRF | **fixed** | See below |
| B-2 `PORT` in compose | **fixed** | `compose.yaml:9` is now `${ORIGIN:-http://localhost:${PORT:-3000}}`. `localOriginServedElsewhere('http://localhost:3000','localhost:8080')` returns `true`, so the server logs a warning. Nit: `localhost` against `127.0.0.1` on the same port still gives no warning, although the CSRF origins differ |
| B-3 failing symbol starves budget | **fixed** | Failed jobs back off 1 h, doubling up to 24 h. `av-starve.mts` (AAA answers 502): 4 calls in 30 ticks, not 25, and BBB gets its price |
| B-4 broker name matching | **fixed** | All 9 round-1 rows now import as `OTHER`. 17 further real names were checked: Adani Power, Adani Energy Solutions, Waaree Renewable Technologies, Invesco Solar Energy UCITS ETF, NextEra Energy Partners, Enel Green Power, EDP Energias de Portugal and others. Each is either `OTHER` or the right company |
| B-5 fund coverage | **fixed** | Both pages use `fundLookedThrough`, which is keyed on the market value. With a price-only NDX1 entry, `coverage.mts` stays at 7.49% |
| B-6 25 calls for 27 symbols | **fixed in code, doc drift** | See below |
| B-7 sign-out with database down | **fixed** | `POST /auth/signout` with a session cookie, database down: 303 to `/`, `set-cookie: leyden_session=; Max-Age=0` |
| B-8 limiter counts failures, `+tag` | **fixed** | Database down: two requests both give 503 (no longer 503 then 429). The slot is released on failure (`index.ts:76`). SMTP errors now throw and answer 503. `rateLimitKey` drops `+tag` |
| B-9 stale globe tooltip | **fixed** | `Globe.svelte` keeps `pointer` and calls `hoverAt()` after each rotation step |
| B-10 log legends | **fixed** | The home page shows `≤ 0.1 GW … 2,258 GW` for Built and `≤ 0.1 GW … 440 GW` for Added |

### B-1: how the fix was checked

Curl on port 4730, each step with its own cookie jar:
- Requesting a link sets `leyden_signin=…; Max-Age=900; Path=/auth; HttpOnly; SameSite=Lax`. `Secure` is absent only because the server runs with `NODE_ENV=test`.
- Opening the link in another jar shows "This link was asked for in another browser…", with no address. POST → 403, and the token stays unused.
- A forged well-formed nonce → 403.
- The same jar sees `a•••e@example.com`. POST sets the session and clears `leyden_signin`. A replay → 400.
- Login CSRF needs the victim's browser to request the link, and SvelteKit's CSRF check blocks a cross-site POST to `/auth/request`.
- The browser copy is now saved only through an account-labelled button: `AccountNotice.svelte` and `/account`.
- Migration `0001` adds a nullable `browser_hash` column. Links issued before the upgrade are refused as "other browser" until they expire (15 min), which is harmless.

On timing: `sameBrowser` compares SHA-256 hashes with `===`, and `consumeLoginToken` matches inside SQL. Neither leaks anything an attacker can use: the input is hashed first.

### B-6: what the code does now, and what CLAUDE.md says

- The scheduler now spreads calls over the day and ranks jobs by relative lateness.
- `budget2.mts` runs 20 simulated days with the real list of 27 symbols. After the start-up phase, prices are 26 to 37 h old, which matches the code comment of "about every 30 hours".
- **Start-up phase.** On a fresh cache, the 54 never-fetched jobs bypass the spread. Day 1 goes on overviews, so prices reach **72 h** old on days 2 and 3 before settling.
- **Doc drift.** CLAUDE.md still says "weekly prices daily", and that a fresh cache "fills within minutes for prices". Update it to "about every 30 hours on a free key; up to three days while a fresh cache fills".

## 2. New findings

### B2-1 (medium): Undo overwrites a newer change from another tab or device

**Where.** `src/routes/portfolio/+page.svelte`:
- Line 126: `undo` holds a full copy of the list as it was before the last removal or import.
- Line 134: `change()` sets it.
- Lines 137-141: `restore()` writes that copy back.

Nothing clears `undo` when the store reloads the portfolio from elsewhere:
- Another tab's `storage` event.
- The account backend's `visibilitychange` reload.
- A conflict reload after a 409.

**Scenario.**
1. Tab A removes First Solar, so "Removed First Solar (€2,000). Undo" is shown.
2. Tab B (or the phone, when signed in) adds Vestas.
3. Tab A reloads and shows NEE and Vestas, and still offers Undo.
4. Pressing Undo writes back NEE and First Solar. Vestas is gone, with no message.

The store marked the reloaded version as known, so the save is based on the newest version: the local `known` check and the server's `x-portfolio-base` check both accept it.

This defeats the guarantee that the account backend documents and works hard for: "a copy that is out of date … is refused instead of overwriting newer data". The same holds after a conflict reload, whose message says "this is the newer version" while Undo is still offered.

**Evidence.** `undo.cjs` (Playwright on port 4730, one context with two pages):

```
tab A after other tab write: {"currency":"EUR","holdings":[{"ticker":"NEE","amount":1000},{"ticker":"VWS","amount":5000}],"targets":null}
undo still offered: Removed First Solar (€2,000). Undo
stored after Undo: {"currency":"EUR","holdings":[{"ticker":"NEE","amount":1000},{"ticker":"FSLR","amount":2000}],"targets":null}
```

**Fix.** Keep Undo only while the list on screen is still the one the change produced:
- Store the resulting list with the undo entry: `undo = { text, before, after: <list after the change> }`.
- In `restore()`, act only if `p.holdings === undo.after` (reference equality, since `store.update` replaces the array).
- Otherwise drop `undo` and say "Your list changed elsewhere, so Undo is no longer available."

Alternatively, have the store expose a reload counter and clear `undo` (and `pending`) whenever it changes. Add a unit or e2e test with a `storage` event between the change and Undo.

### B2-2 (low): the target mix 25/20/20/15/20 cannot be set

**Where.** `src/lib/portfolio.ts:65`. `parseTargets` returns `null` whenever the stored targets equal `OLD_DEFAULT_TARGETS` (25/20/20/15/20). It does this to recognise copies saved by earlier versions. But `parsePortfolio` runs on every `store.update()` (`portfolio-store.svelte.ts:156`), not only on old stored data.

**Scenario.** From the 20% starting values, the user presses + on Solar and then − on Grid. The result, 25/20/20/15/20, is a natural first choice, and it is immediately turned into "not set":
- The panel goes back to "Your mix by area" with 20% lines.
- The euro gaps vanish.
- The user's choice is lost.

A save through `/api/portfolio` with those targets reads back as `"targets": null` (seen on the test server).

**Evidence.** `targets.mts`:

```
step sol + -> stored {"sol":25,"win":20,"sto":20,"grid":20,"own":20} shown {"sol":25,…}
step grid - -> stored null shown {"sol":20,"win":20,"sto":20,"grid":20,"own":20}
```

**Fix.** Apply the legacy rule only when reading stored data that predates the change, never on an edit:
- Option 1: add a format marker. New saves write `targetsSet: true` or `v: 2`, and `parseTargets` maps old defaults to `null` only when the marker is absent.
- Option 2: run the legacy mapping in `localBackend.load()` and `loadPortfolio()`, not in `parsePortfolio`.

Add a test that steps to exactly 25/20/20/15/20 and keeps it.

### B2-3 (low, latent): `safeNext` can return a protocol-relative URL

**Where.** `src/lib/server/auth/next.ts:8-21`. The input checks run on the raw string, and the output is the URL-normalised `pathname`. Dot segments that sit in front of a double slash collapse into `//host`.

**Evidence.** `next.mts`:

```
"/.//evil.example"      -> "//evil.example"
"/..//evil.example"     -> "//evil.example"
"/a/..//evil.example"   -> "//evil.example"
"/%2e//evil.example"    -> "//evil.example"
```

**Today it is not exploitable.**
- `GET /auth/request?next=/.//evil.example` puts `//evil.example` into the hidden field and into the emailed link (`…&next=%2F%2Fevil.example`).
- The verify page and its POST run `safeNext` again, which returns `null`, so the redirect goes to `/account` (checked end to end: `location: /account`).
- `refererPath` parses the Referer with `new URL` first, so its path is already normalised.

Still, the function promises "a path on this site", and its output is not one. The next caller that uses its result directly, such as a client `goto(next)` or a new redirect, becomes an open redirect.

**Fix.** Check the normalised result, for example `if (url.pathname.startsWith('//')) return null;`. Or return `safeNext(result) === result ? result : null`. Add the four rows above to `next.test.ts`.

### B2-4 (low): `fetch-data` can leave a mixed set of CSVs

**Where.** `scripts/fetch-data.ts`. Line 114 writes `data/countries.csv`. After that, the script still has to fetch:
- the IRENA region table (line 121),
- World Bank (line 163),
- ECB rates (line 171),
- `fetchFunds()` (line 178).

Any of these can throw.

**Scenario.** World Bank or Frankfurter is down, or a new IRENA region table fails a check. The run exits 1, but `countries.csv` is already rewritten while `world.csv`, `fx.csv` and the fund files are old. Country Built values then do not match the world total from the same release. Commit c8a0ba2 promises that the scripts "fail instead of writing partial CSVs": each file is whole, but the set is not.

**Fix.** Collect all outputs in memory and write them only once every fetch and check has passed. Better still, write to `*.tmp` and rename at the end.

### B2-5 (low, usability of the binding): users are not told where the link works

**Where.**
- `src/lib/server/auth/mail.ts:28-34`: the email text.
- The "check your inbox" state of `/auth/request`.

**Scenario.** Mail apps that open links in their own browser keep their own cookies, so the nonce is missing and the link is refused. Examples: Gmail on iOS, Outlook mobile, many webmail clients in a mobile app. Desktop users who read mail in another browser hit the same refusal.

The refusal page explains this well. But the email says only "It works once, for 15 minutes", so users find out after a failed attempt. A link requested again from the in-app browser does work, but then the user is signed in inside the mail app's browser.

Nobody is locked out for long: a new link from the browser at hand works.

**Fix.** Add to the email: "Open it in the same browser where you asked for it (on a phone, copy it into that browser if your mail app opens its own)." Add one line on the sent page as well.

### B2-6 (low, defence in depth): cookies can be tossed from a sibling subdomain

**Where.** `src/lib/server/auth/cookie.ts`:
- `leyden_session`: `Path=/`.
- `leyden_signin`: `Path=/auth`.

Neither cookie uses the `__Host-` prefix.

**Scenario.** Leyden runs at `leyden.example.org`, and someone else controls another host under `example.org`, for example a shared hosting or university domain. That host can set `leyden_signin=<attacker's nonce>; Domain=example.org; Path=/auth` in the victim's browser. The attacker's own link then passes the binding, and B-1's login CSRF is back. Planting the attacker's `leyden_session` works the same way.

The damage is limited now, because the browser copy is never saved without an account-labelled click.

**Fix.** In production (where `Secure` is already set), name the cookies `__Host-leyden_session` and `__Host-leyden_signin`, and move the nonce cookie to `Path=/`. It is HttpOnly and expires in 15 min, so the wider path costs little. Keep the plain names in dev and test, where `Secure` is off.

## 3. Checked and not reported

- **Look-through split**:
  - Owned and shipped are kept apart in `stakeIn` and only ever summed per kind.
  - `wattsPer1000Eur`, the ranking (`server/ranking.ts`) and the per-person benchmark (`LookThroughPanel.svelte:28`) use `ownedW` only.
- **Privacy of public responses**: with a public account holding NEE €123,456.78, FSLR €5,000 and a labelled "Secret trust", `/api/ranking` returns only `{handle, wattsPer1000Eur: 321, mix}`. `/ranking` contains no amount, label or email; the only match was an SVG path in the wordmark. Per-holding watts are computed in the browser and are never sent.
- **Region maths**:
  - `regionShares` normalises any sum above 1.
  - The loader rejects parts above 1.005 × total.
  - Fund country weights are normalised to 1, so regions plus `unsplit` add up to 1 for every holding kind.
- **Account backend**:
  - Saves are serialised on one chain.
  - A failed read blocks writes until the version is checked again.
  - `useBrowserCopy` saves against the version it compared with, so a newer save gives 409.
  - `/account`'s offer uses `base` the same way.
  - The server compares `updatedAt` at millisecond precision inside one `UPDATE … WHERE`. Concurrent writers are serialised by row locks and re-checked under READ COMMITTED.
  - (Undo, B2-1, is the gap.)
- **`accountUnreachable`**:
  - Pages answer 200, and the header says "Account".
  - `/portfolio` and `/account` show the notice, and edits go to the browser copy only, as the notice says.
  - Once the database is back, the browser copy is offered, never saved on its own.
  - `/ranking` → 503.
- **Target mix**: `null` handling in `compareMix`, `stepTarget` and `TargetMixPanel` is consistent, and old saved portfolios with the old defaults read as "not set" (but see B2-2).
- **Alpha Vantage**:
  - Timeouts count as a call, and network errors do not.
  - `failed` survives day rollover.
  - A limit notice spends the day.
  - The key never appears in logs.
  - `covers()` matches `SUFFIX`, and uncovered listings give `exchange-not-covered`.
  - Without a key, no calls are made, and every page answers 200 from the cache.
- **`format.capacity`**:
  - 0.9996 GW → "1.0 GW".
  - 0.9994 GW → "999 MW".
  - −0.042 GW → "-42 MW".
  - Values under 0.5 MW → "< 1 MW". This drops the sign for tiny negatives, but no such value exists in the data.
- **Home page no-JS forms**: plain GET forms, with country and layer carried as hidden fields. The pre-hydration pick is read once and applied after mount, and unknown codes are rewritten.
- **Scripts**: `getText`/`getJson` throw on non-2xx and non-JSON; minimum row counts are checked.
- **Error page**: shows only `error.message`, escaped. The company 404 echoes the ticker from the URL as text, so there is no XSS.
- **Migration `0001`**: the journal and snapshot are consistent, and it applied cleanly on a fresh database.

## Possible memory items for the main session

- (From this review) `npm run lint` picks up the reviewers' `.rb-*` build copies in the repository root. Lint the source with `npx eslint . --ignore-pattern '.rb-*/**'`, or keep the copies outside the repository.
