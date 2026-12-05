# Code review: bugs, security, privacy (December 2026)

Date: 2026-12-05. HEAD `fdc61ad`. Review only: no file under `src/`, `data/`, `tests/` or config was changed. Scratch proofs are in
`/tmp/claude-0/s/807964934701/scratchpad/bugs/` (`av-starve.mts`, `coverage.mts`, `budget.mts`, `broker.mts`, `legend.mts`).

## Summary

- **Lint** (`npm run lint`): clean. ESLint passes, and svelte-check reports 0 errors and 0 warnings in 947 files.
- **Unit tests** (`npm test`): 396 tests pass, as given.
- **End-to-end tests** (`PW_PORT=4440 … npx playwright test`): 327 passed, 10 skipped, **1 failed**:
  `[desktop] interaction.spec.ts:131 › globe motion › with reduced motion › a link to a country opens the globe facing it, and choosing another turns to that`.
  Run alone 4 times (`--repeat-each 4`), it failed 2 of 4: it is flaky. The cause is a real bug in the globe (B-9).
- **Manual probes** ran against a built server on port 4430 with its own database (`bugs_rev`, now dropped):
  - Single-use tokens: replaying a used token gives 400.
  - Cross-origin form POSTs, including one without a content type, give 403.
  - `/api/portfolio` accepts only same-origin requests, and its validation holds (1e400, `__proto__` tickers, wrong content type).
  - Optimistic locking works: a second save based on `none` gives 409.
  - Neither `/api/ranking` nor `/ranking` contains amounts, labels or email.
  - The account page time is local after hydration.
- **What holds up**:
  - Tokens and session ids are stored as hashes, and a token is consumed in one atomic `UPDATE … WHERE used_at IS NULL`.
  - A sign-in issues a new session id and ends the old one.
  - `ORIGIN`-only sign-in links.
  - The error log carries no personal data.
  - The public ranking is built from an allow-list type, and the portfolio is validated with `parsePortfolio` on every read and write.
  - Caches are controlled with `no-store`.
  - No `{@html}` and no third-party requests.
  - The ranking cache is cleared on every write path (portfolio, handle, visibility, deletion). I found no ordering race in `ttlCache`.

**Findings: 1 high, 4 medium, 5 low.** The high one is a privacy leak: a login CSRF can move a victim's browser portfolio into a stranger's account.

| ID | Severity | Where | Summary |
| --- | --- | --- | --- |
| B-1 | high | `src/routes/auth/verify/+page.server.ts:10-13`, `+page.svelte:20-25`, `src/lib/account-backend.ts:128-129` | Login CSRF: someone else's sign-in link puts the victim into the sender's account, and their portfolio is then saved there |
| B-2 | medium | `compose.yaml:5,9`, `src/lib/server/auth/mode.ts:43-48` | `PORT=8080 docker compose up` refuses every form POST and portfolio save with 403, and logs no warning |
| B-3 | medium | `src/lib/server/market/alphavantage.ts:215-216, 244-248` | A symbol whose call keeps failing gets the whole daily budget every day, and nothing else is refreshed |
| B-4 | medium | `src/lib/domain/brokercsv.ts:159-160` | Broker import maps other listed companies onto Leyden's (NTPC → NTPC Green, Enel Chile → Enel, BYD Electronic → BYD, Siemens Energy India → Siemens Energy) |
| B-5 | medium | `src/lib/domain/lookthrough.ts:77,126`, `src/routes/companies/[ticker]/+page.svelte:39` | "Looked through: N%" counts holdings that add no watts, and the company page and the portfolio compute it differently |
| B-6 | low | `src/lib/server/market/alphavantage.ts:129-133` | 27 covered symbols do not fit in 25 calls a day: prices are up to 48 h old, not refreshed daily as documented |
| B-7 | low | `src/routes/auth/signout/+server.ts:8` | Sign-out with the database down answers 500 and leaves the session cookie in place |
| B-8 | low | `src/lib/server/auth/index.ts:43,52-57` | Failed requests (database down, SMTP error) use up the per-address limit, although CLAUDE.md says only sent links count; plus-addressing gets past it |
| B-9 | low | `src/lib/components/Globe.svelte:75-87,204` | The tooltip goes stale when the globe turns under a still pointer; this is the flaky e2e test |
| B-10 | low | `src/lib/domain/lenses.ts:47` | The legend for log layers prints the true minimum ("-0.042 GW", "0 GW"), but every value below 0.1 GW gets the lowest colour |

---

## B-1 (high): login CSRF moves a victim's portfolio into the sender's account

**Where.**
- `src/routes/auth/verify/+page.server.ts:10-13` and `src/routes/auth/verify/+page.svelte:20-25`: the confirm page.
- `src/lib/account-backend.ts:128-129`: an empty account falls back to the browser's copy.
- `src/routes/account/+page.svelte:26-42`: "save the browser portfolio".

**Scenario.**
1. Mallory requests a sign-in link for `mallory@example.com` and gets `https://<site>/auth/verify?token=T`.
2. She sends that link to Victim, for example in an email that says "Confirm your Leyden sign-in". The link is on the real domain.
3. Victim opens it. The page says only "Confirm sign-in. Press the button to finish signing in on this device." It does not say which account.
4. Victim presses the button and is now signed in as Mallory's account, which carries a random handle (`member_d8sr5s`), just like a new account would.
5. On `/portfolio` the account has no portfolio, so the page shows Victim's browser portfolio ("Your account has no portfolio yet. This is the one from this browser; your next change saves it to your account."). Victim's next edit, or the "save browser portfolio" button on `/account`, uploads it to Mallory's account.
6. Mallory signs in on her own device and reads every amount, holding and label, and every later edit.

This breaks the hard constraint that "amounts, holdings and total value are never exposed to anyone but the owner".

**Evidence.** I ran this on the test server:
- Mallory's token was used from a separate cookie jar, standing in for Victim's browser.
- `/account` showed `member_d8sr5s`.
- Victim saved with `x-portfolio-base: none` (exactly what the client sends after "from-browser"): 200.
- Mallory signed in again with a fresh link and `GET /api/portfolio` returned:
  `{"currency":"EUR","holdings":[{"ticker":"NEE","amount":250000},{"ticker":"OTHER","amount":90000,"label":"Family trust"}],…}`.

**Fix.** Do one or more of the following:
1. Bind the link to the browser that asked for it. `/auth/request` sets a short-lived, HttpOnly, SameSite=Lax cookie holding a random nonce, and the token row stores its hash. `/auth/verify` signs in at once only when that cookie matches. Otherwise it shows a warning: "This link was requested from another browser or device. Only continue if you asked for it."
2. On the confirm page, show the address being signed in to, masked, such as `m•••••y@example.com`, so a stranger's address stands out.
3. Never upload the browser copy without an explicit, account-labelled action. In the "from-browser" state, require a button such as "Save this browser's portfolio to account member_…" instead of saving on the next edit.

## B-2 (medium): changing `PORT` in compose breaks sign-in and every account action

**Where.**
- `compose.yaml:5` publishes `${PORT:-3000}:3000`.
- `compose.yaml:9` defaults `ORIGIN` to `http://localhost:3000` whatever `PORT` is.
- `src/lib/server/auth/mode.ts:43-48` compares host names only, without the port.

**Scenario.** `PORT=8080 docker compose up`, as CLAUDE.md suggests ("`PORT` to change"). The browser then sends `Origin: http://localhost:8080`, and `ORIGIN` is `http://localhost:3000`:
- SvelteKit's CSRF check rejects every form action: sign-in request, confirm, sign out, and every `/account` action.
- `isSameOrigin` rejects every `/api/portfolio` save.
- Sign-in links would point to port 3000.

`localOriginServedElsewhere` stays quiet, because both host names are loopback.

**Evidence.** I started the server as compose would (`PORT=4430 ORIGIN=http://localhost:3000 NODE_ENV=production`):
- `POST /auth/request` with `Origin: http://localhost:4430` → `403 Cross-site POST form submissions are forbidden`.
- `PUT /api/portfolio` → `403 {"error":"Cross-origin requests are not allowed."}`.
- The server log holds only `Listening on http://0.0.0.0:4430`, with no warning.

**Fix.**
- In `compose.yaml`, use `ORIGIN: "${ORIGIN:-http://localhost:${PORT:-3000}}"`.
- In `localOriginServedElsewhere`, compare `host` (host name and port) rather than `hostname`, so a port mismatch on loopback is logged too.

## B-3 (medium): one failing Alpha Vantage symbol uses the whole daily budget, every day

**Where.** `src/lib/server/market/alphavantage.ts:215-216` and `:244-248`.

**Scenario.** A call fails with something other than a limit notice. Examples:
- HTTP 5xx.
- A timeout.
- An HTML body, so `res.json()` throws.
- An `Information` notice that the regex does not treat as a limit.

`refreshOne` counts the call, logs it, and leaves the cache entry untouched. A symbol that was never fetched keeps an overdue of `Infinity` (one that was fetched stays the most overdue), so `nextJob()` picks the same job on the next tick, 15 s later. Within about 6 minutes all 25 calls are gone. The next day the same symbol is first again, so no other symbol is ever fetched or refreshed while that one keeps failing.

**Evidence.** In `av-starve.mts`, symbol AAA answers 502 and BBB answers normally. After 30 ticks: `calls made: 25 { 'TIME_SERIES_WEEKLY AAA': 25 }`, and `BBB snapshot: null`.

**Fix.** On a failure that is not a limit notice, record the attempt, for example `this.cache[kind][symbol] = { at: now, data: previous?.data ?? null, failedAt: now }`. Skip that symbol for an hour or more, with backoff, so the other symbols get their turn. Also: do not count calls that never reached the API (a network error before any response), and add a unit test for "a failing symbol does not starve the others".

## B-4 (medium): broker import counts other listed companies as Leyden's companies

**Where.** `src/lib/domain/brokercsv.ts:159-160`:
- Line 159: a listed name contained anywhere in a longer cell matches.
- Line 160: any cell of 4 or more characters that starts a listed name matches.

**Scenario.** These are real, separately listed companies. Each import silently creates a holding in the Leyden company, so the user's look-through watts and ranking value are computed from the wrong company's capacity and market value:

| Broker row | Imported as |
| --- | --- |
| `NTPC,10000` under a `Symbol` header (NTPC Ltd's NSE symbol) | `NTPCGREEN` |
| `Enel Chile SA ADR` | `ENEL` |
| `BYD Electronic International` | `1211` (BYD) |
| `Siemens Energy India Ltd` | `ENR` (Siemens Energy AG) |
| `Canadian Solar Infrastructure Fund` | `CSIQ` |
| `ADANI` | `ADANIGREEN` |
| `First` | `FSLR` |

**Evidence.** Output of `broker.mts` (real `companies.csv`):

```
NSE symbol NTPC (NTPC Ltd)         [{"ticker":"NTPCGREEN","amount":10000}]
Enel Chile ADR                     [{"ticker":"ENEL","amount":10000}]
BYD Electronic                     [{"ticker":"1211","amount":10000}]
Siemens Energy India               [{"ticker":"ENR","amount":10000}]
Canadian Solar Infra Fund          [{"ticker":"CSIQ","amount":10000}]
```

**Fix.**
- Drop the prefix rule on line 160, or limit it to cells of at least two words that are a whole-word prefix of the listed name.
- For the "contained" rule on line 159, accept the extra words only when they are legal-form or share-class suffixes: Inc, Corp, AG, SA, SE, A/S, ASA, plc, Ltd, Co, ADR, "Class A" and similar. They must not name another business: "Chile", "Electronic", "India", "Infrastructure Fund".
- Add these rows to `brokercsv.test.ts` as negative cases.

## B-5 (medium): "Looked through: N%" counts holdings that add no watts, and two pages disagree

**Where.**
- `src/lib/domain/lookthrough.ts:77` counts a holding's weight when a snapshot exists.
- `src/lib/domain/lookthrough.ts:100` adds watts only when `marketCapUsdBn` is set.
- `src/routes/companies/[ticker]/+page.svelte:39` counts every listed holding, whether or not it has market data.

**Scenario.** With `MARKET_PROVIDER=alphavantage`, Xetra, Shanghai, Shenzhen and BSE listings get weekly prices (so a snapshot exists), but usually no `OVERVIEW` (so no market value). Their weight is counted as looked through, yet they add 0 W.

The company page goes further: `/companies/ICLN` shows the sum of every listed holding's weight (about 30%), whatever the provider has. On the same instance the portfolio then shows a different coverage for the same fund.

**Evidence.** In `coverage.mts` I used the real data and the Alpha Vantage fixture, plus a cache entry for `NDX1.DEX` (Nordex, 1.45% of ICLN) with a price but no overview:
- Portfolio coverage of ICLN rose from 7.49% to 8.94%.
- `builtW` stayed at 524.3 W in both runs.

**Fix.** Define coverage as the weight of holdings that can contribute: a snapshot with `marketCapUsdBn > 0`. Compute it in one domain function used by both pages; the company page loader can pass the snapshots or a precomputed figure. If grid makers (built = 0 by rule) should still count as looked through, keep that rule, but key it on the market value rather than on the price.

## B-6 (low): 25 calls a day cannot refresh 27 symbols daily

**Where.** `src/lib/server/market/alphavantage.ts:129-133` (20 h for prices, 7 d for overviews) against the 27 symbols `symbolFor` covers.

**Scenario.** Each day needs 27 price calls plus about 4 overview calls, around 31 in all, against a budget of 25. The refresher rotates, so prices are refreshed every second day for many symbols. CLAUDE.md says "weekly prices daily".

**Evidence.** `budget.mts` simulates 30 days at one tick every 15 s with the real company list. After 30 days: prices are 24 h to 48 h old, and overviews at most 120 h old.

**Fix.** Either:
- Document "about every two days on a free key", or
- Spend the budget by priority: for example, refresh prices every 36 h by default, and every 20 h only when `ALPHAVANTAGE_DAILY_CALLS` allows it (calls ≥ symbols × 8/7).

## B-7 (low): sign-out fails with the database down and keeps the cookie

**Where.** `src/routes/auth/signout/+server.ts:8`.

**Scenario.** The database is unreachable and the user presses Sign out: `endSession` throws, the response is a 500, and `clearSessionCookie` never runs. When the database comes back, the browser is still signed in. On a shared computer, the user believes they signed out. CLAUDE.md says "the rest of the site works" while the database is down.

**Evidence.** Server with `DATABASE_URL` pointing at a closed port, `POST /auth/signout` carrying a session cookie → `HTTP/1.1 500`, with no `set-cookie`. The log shows `[server] error on /auth/signout: Error cause=Error cause.code=ECONNREFUSED`.

**Fix.** Wrap `endSession` in try/catch with `logError`, then always clear the cookie and redirect. The session row expires on its own, and "Sign out everywhere" removes it later.

## B-8 (low): the per-address limit counts links that were never sent, and plus-addresses get past it

**Where.** `src/lib/server/auth/index.ts:43`: `perEmail.take` runs before the database insert and the SMTP send.

**Scenario.**
1. Database down: the first request gives 503 "Sign-in is unavailable", and a retry within the minute gives 429 "Too many sign-in requests".
2. SMTP errors are caught and logged, but `requestLogin` still returns `'sent'`, and the attempt counts against the address.

CLAUDE.md says "only sent links count". Separately, `a+1@x`, `a+2@x` and so on are different keys that reach the same inbox, so the 10-an-hour cap only limits a flood through the per-IP limit.

**Evidence.** Server with the database down, two `POST /auth/request` for `carol@example.com` → `status 503`, then `status 429`.

**Fix.**
- Take the per-address slot only after the insert and send succeed: check with a `peek`, then `commit` on success.
- Normalise the limiter key by dropping `+tag` from the local part; keep the stored email as typed.

## B-9 (low): the globe tooltip goes stale when the globe turns under a still pointer (flaky e2e test)

**Where.** `src/lib/components/Globe.svelte`:
- Line 204: `hover` is computed only in `pointermove`.
- Lines 75-87: the rotation, from a selection change or a drag, happens later in the `requestAnimationFrame` loop.

**Scenario.** The pointer rests on the globe and the user picks another country in the list.
- With reduced motion, the globe jumps one frame later; if the pointer was moved before that frame, `hover` keeps the old country.
- With motion, the globe turns for about half a second under a pointer whose tooltip still names the country it first hovered.

This is exactly what `interaction.spec.ts:131` does: select Brazil, move the mouse, expect "Brazil". The run gets "United StatesBuilt: 466 GW" whenever the move lands before the rotation frame, which happened in 2 of 4 runs.

**Fix.** Remember the last pointer position, set in `move` and cleared in `leave`. After any rotation in `loop`, if a pointer position is set, recompute `hover` with `hit()`. The test then becomes stable without a wait.

## B-10 (low): log-layer legends print values the colour ramp does not show

**Where.** `src/lib/domain/lenses.ts:47`, `domain()` for log lenses. `scale()` (line 28) clamps values below 0.1 GW.

**Scenario.**
- **Added layer:** the legend reads "-0.042 GW … 440 GW", but every country from -0.042 to 0.1 GW gets the lowest colour, and a negative value has no place on a log scale.
- **Built layer:** the legend reads "0 GW … 2,258 GW".

**Evidence.** `legend.mts` on the real data:
- `added legend ends: [ '-0.042 GW', '440 GW' ]`.
- `built legend ends: [ '0 GW', '2,258 GW' ]`.
- `scale(0.1, …)` and `scale(0, …)` both give 0.
- The home page HTML shows `<span>0 GW</span><span>2,258 GW`.

**Fix.** For log lenses, label the low end `≤ 0.1 GW` (or `≤ ` plus the clamp value) when the minimum is below the clamp, and keep the true minimum otherwise.

---

### Checked and not reported

- **Session fixation, token reuse and timing:** hash lookups, atomic consume, new session id on sign-in.
- **Open redirects:** only fixed paths; the ticker redirect is built with `new URL(...).pathname`.
- **Header spoofing:** `ADDRESS_HEADER` is off by default and documented.
- **Ranking cache races:** none found.
- **`parsePortfolio`:** handles NaN, Infinity, huge amounts, `__proto__` and too many holdings.
- **Currency round trips:** within `MAX_STORED_AMOUNT`.
- **Amount parsing:** European and US separators, brackets for negative amounts.
- **Docker:** env is read at runtime (`dynamic_private_env`), so no `.env` value is baked into the image. The cache volume belongs to `node`.
- **Hydration of the account time:** correct in a New York browser.
- **XSS:** no `{@html}`; handles are limited to `[a-z0-9_]`.
- **Doc drift, not a code bug:** CLAUDE.md gives a base of 5.149 TW, while `world.csv` and the chart use 5.155 TW.
