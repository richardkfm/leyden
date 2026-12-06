# Code review, round 3 (final): bugs, security, privacy

Date: 2026-12-06. Diff reviewed: `git diff 4db997f..HEAD` (from "Record the pipeline mix as open" to HEAD `fe53128`), with a focus on `src`, `scripts`, `drizzle`, `eslint.config.js` and `data`. Review only: nothing in the repository was changed.

Scratch proofs are in `/tmp/claude-0/s/807964934701/scratchpad/bugs3/`:
- `signin.sh`: signs in through curl on the test server.
- `up.mjs` and `mig01/`: upgrade from migration 0001 to 0002.
- `next.mts`: `safeNext` cases.
- `undo.test.ts` with `vitest.scratch.mjs`: proves B3-2.
- `dv.mjs`: decodes the `/ranking/__data.json` responses.

## Verdict

**Clean. There are no high or medium findings.** All six round-2 findings are fixed. Two new low findings are edge cases with narrow preconditions.

| ID | Severity | Where | Summary |
| --- | --- | --- | --- |
| B3-1 | low | `src/hooks.server.ts:31-36`, `src/lib/server/auth/index.ts:152-163`, `drizzle/0002_session_cookie_prefix.sql` | A session from before the upgrade can still be planted under the old cookie name until it expires (up to 30 days). Moving it to the new name never clears `legacy_cookie` |
| B3-2 | low | `src/lib/portfolio-edits.svelte.ts:41,51-56,121` | The Undo guard compares holdings only, not currency. After the last holding is removed, a currency switch in another tab still allows Undo, which restores the amounts in the wrong currency |

## Checks run

- **`npm test`**: 42 files, 616 tests, all pass.
- **`npm run lint`**: ESLint and svelte-check are clean (977 files, 0 errors, 0 warnings). The run happened while the `.rb-*` copies were present, so the new ignore list works.
- **Servers** from `.rb-bugs`, all on database `bugs3_rev`:
  - Port 4730: `NODE_ENV=test`.
  - Port 4731: `NODE_ENV=production`, `ORIGIN=http://localhost:4731`.
  - Port 4732: `NODE_ENV=test`, Alpha Vantage provider with the fixture cache.
  - All three are stopped, the database is dropped and `.rb-bugs` is removed. Playwright was not run.

## 1. Round-2 findings

| ID | Status | Evidence |
| --- | --- | --- |
| B2-1 Undo overwrites a newer change | **fixed** (edge case: B3-2) | `portfolio-edits.svelte.ts` stores the key of the list the change produced. Undo applies only while the list still matches, and otherwise says `UNDO_GONE`. The unit test "offers no Undo once the list was changed in another tab" passes |
| B2-2 25/20/20/15/20 cannot be set | **fixed** | `portfolio.ts` maps the old defaults to "not set" only for copies without `v` (legacy). New saves carry `v: 2`. The server stores the whole parsed object in `jsonb`, so `v` survives a round trip. A copy with an unknown `v` is refused (strict) or read without the legacy rule (salvage) |
| B2-3 `safeNext` can return `//host` | **fixed** | The normalised path is checked again. `next.mts`: all four round-2 cases, plus `/./\evil` and `/%2e%2e/auth`, give `null`. Every non-null output is idempotent. Encoded slashes (`/%2f%2fevil`) stay encoded, and browsers do not treat them as a host |
| B2-4 `fetch-data` writes a mixed set | **fixed** | Both scripts collect their outputs and call `writeAll` once at the end. `writeAll` writes each file to `*.tmp`, then renames them. Only a crash between two renames could still leave a mix, which is negligible |
| B2-5 users not told where the link works | **fixed** | The email says "only in the browser where you asked for it" and explains "Open in browser". The sent page and the `limited-recent` message say the same. The refusal page now has its own titles |
| B2-6 no `__Host-` prefix | **fixed** (residual: B3-1) | See below |

### B2-6: how the fix was checked (curl against the production server on 4731)

- **Sign-in nonce.** `POST /auth/request` sets `__Host-leyden_signin=…; Max-Age=900; Path=/; HttpOnly; Secure; SameSite=Lax`. A planted `leyden_signin` under the old name is ignored (`currentSignInNonce` reads only the prefixed name; unit test).
- **New session under the prefixed name.** A session issued since the upgrade (`legacy_cookie=false`) is accepted as `__Host-leyden_session`.
- **New session under the old name.** The same secret sent as `leyden_session` is refused, and the server clears both names: `__Host-leyden_session=; Max-Age=0` and `leyden_session=; Max-Age=0`.
- **Legacy session under the old name.** With `legacy_cookie=true`, the secret is accepted as `leyden_session`. The response sets `__Host-leyden_session=<same secret>; Max-Age=2592000; Path=/; HttpOnly; Secure; SameSite=Lax` and deletes `leyden_session`.
- **Dev and test unaffected.** On the test server (4730), sign-in sets plain `leyden_session=…` without `Secure`. `sessionSecret` never applies the legacy condition there, so rows marked legacy are still accepted.
- **Migration 0002.**
  - Upgrade path checked: a database at 0001 with one session, then the full migration folder. The old row gets `legacy_cookie = t`, a row inserted afterwards gets `f`, and a second run applies nothing.
  - On a fresh database, all three migrations apply.
  - The snapshot chain is intact: 0002 `prevId` = 0001 `id`, and the 0002 snapshot carries the column with `notNull` and `default: false`.

## 2. New findings

### B3-1 (low, defence in depth): legacy sessions stay plantable under the old name until they expire

**Where.**
- `src/hooks.server.ts:31-36`: the hook moves a legacy secret to the `__Host-` name.
- `src/lib/server/auth/index.ts:152-163`: `sessionUser(secret, legacy)` checks only that `legacy_cookie` is true.
- `drizzle/0002_session_cookie_prefix.sql`: marks every existing session as legacy.

**What happens.** Moving a session to the new name never sets `legacy_cookie = false`. Every session that existed at the upgrade therefore stays acceptable under the unprefixed `leyden_session` name for the rest of its life. Sessions do not slide, so that is up to 30 days after the upgrade.

On 4731, the same legacy secret was sent twice under the old name. It was accepted both times, and the row still read `legacy_cookie = t`.

**Threat.** This is B2-6's scenario, with three preconditions:
1. The attacker controls a sibling subdomain.
2. The attacker held a session before the upgrade.
3. The victim is signed out.

Under those conditions the attacker can still toss `leyden_session=<their pre-upgrade secret>; Domain=parent`, and the victim is signed in to the attacker's account. A session issued since the upgrade cannot be planted, as intended, and the nonce cookie is fully protected.

**Fix.** Pick one:
- End the legacy sessions in the migration (`DELETE FROM sessions;`). Each user signs in once more, and the window closes at once. This is the simplest and safest option.
- Keep the 30-day window and say so in a comment.

Also, as cheap hygiene, clear the flag when the hook moves the cookie (`UPDATE sessions SET legacy_cookie = false WHERE id_hash = …`), so sessions in normal use stop being accepted under the old name. On its own this does not close the window: an attacker can simply keep a pre-upgrade secret unused.

### B3-2 (low): the Undo guard ignores the currency

**Where.** `src/lib/portfolio-edits.svelte.ts`:
- Line 41: `key = JSON.stringify(holdings)`.
- Lines 51-56: `restore()`.
- Line 121: the `undo` getter.

**Scenario.**
1. Tab A removes its last holding, NextEra at €1,000. The list is now `[]`, and Undo is offered.
2. Tab B switches the (empty) portfolio to USD. Converting an empty list gives `[]` again, so the key still matches.
3. Tab A shows "Removed NextEra Energy (€1,000). Undo", with `canUndo: true`.
4. Pressing Undo writes `{ currency: 'USD', holdings: [{ NEE, 1000 }] }`. The amount silently becomes $1,000 instead of €1,000.

A non-empty list is safe, because conversion changes its amounts and so its key.

**Evidence.** `bugs3/undo.test.ts`:

```
undo line {"text":"Removed NextEra Energy (€1,000).","canUndo":true}
after undo {"v":2,"currency":"USD","holdings":[{"ticker":"NEE","amount":1000}],"targets":null}
```

**Fix.** Include the currency in the key: `key = () => JSON.stringify([store.portfolio.currency, store.portfolio.holdings])`. Store it in `change()` the same way. Or convert `before` when the currency differs. Add a test with a currency switch elsewhere between the removal and Undo.

## 3. Checked and not reported

- **Basis column.**
  - The loader rejects any basis outside `consolidated | pro_rata | lower_bound`, and empty becomes `null`.
  - The data holds 8 consolidated, 4 pro rata, 2 lower bound and 28 untagged figures. No note contradicts its tag. ENEL's "consolidated net capacity" uses "net" in the sense of net capacity, not pro rata.
- **Consolidated counts as reported.**
  - `companyCapacity`, `sourcedCapacity` and `lookThrough` have no basis filter left. "consolidated" appears in `src/` only in labels and comments.
  - Tags reach holding lines through `figureBases` only with real providers (`capacityMock ? {}`), and on company pages through `data.figures`, which is empty for mock data.
- **Ranking, owner-only share** (`noMarketValue`).
  - Bob was made public with NEE €123,456.78, IBE €5,000 and a holding outside Leyden's list labelled "Secret trust" at €777. `/ranking/__data.json` was then decoded for each viewer:
    - Anonymous: `viewer: null`.
    - Another signed-in user: `noMarketValue: null`.
    - Bob himself: 0 on the mock server, `0.9939…` on the Alpha Vantage server.
  - `/api/ranking` is `{handle, wattsPer1000Eur, mix}` only.
  - No response contained an amount, the label or an email.
- **Browser-copy offer and account backend.**
  - `useBrowserCopy` saves only while `version` is known, against that version. A newer save gives 409, then `conflict()` and the conflict message.
  - On `/account`, `ignoreDeclined` affects only the offer. `load().commit()` sets the version from the account page's own read.
  - The confirmation count follows the offer reactively when a reload changes it.
- **Mock `companyCapacity`.**
  - It follows the real rules: storage and grid makers get no pipeline, owners get no storage, and funds get `pipelineGw: null`, as with real data. `lookThrough` reads `?? 0`.
  - Plans for storage and grid makers disappear (their goal is 0). Plans are hidden with real providers anyway.
- **ESLint `.gitignore` reader.**
  - The derived patterns are `**/node_modules/`, `**/build/` and so on. `.claude/worktrees/` is kept anchored, and negations are skipped.
  - Lint passed with the `.rb-*` copies present.
- **Verify page.** Refusals are now keys mapped to text in the page, and it does not reflect user input. A missing token reads as "invalid".

## Possible memory items for the main session

- (From this review) A scratch vitest outside the repository works with a config that spreads `/home/user/leyden/vite.config.ts` and sets `test.dir` to the scratch folder. Never run vitest with `--root /`: it scans the whole file system.
