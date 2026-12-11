import { createHash, randomBytes } from 'node:crypto';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import postgres from 'postgres';

const DB = process.env.TEST_DATABASE_URL;
const PORT = Number(process.env.PW_PORT ?? 4173);
const BASE = `http://localhost:${PORT}`;
const NO_DB = `http://localhost:${PORT + 1}`;
const DB_DOWN = `http://localhost:${PORT + 2}`;

const uid = () => randomBytes(5).toString('hex');
const randomIp = () => `10.${[1, 2, 3].map(() => Math.floor(Math.random() * 250) + 1).join('.')}`;

/** Asks for a sign-in link through the form, as a user would. */
async function requestLink(page: Page, email: string) {
	await page.goto('/account');
	await page.getByLabel('Email').fill(email);
	await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
	await expect(page.getByTestId('check-inbox')).toContainText('Check your inbox');
}

/** Reads the link the server would have emailed, from the NODE_ENV=test hook. */
async function linkFor(request: APIRequestContext, email: string): Promise<string> {
	const res = await request.get(`/auth/test-link?email=${encodeURIComponent(email)}`);
	expect(res.status()).toBe(200);
	return ((await res.json()) as { link: string }).link;
}

/** The account page has hydrated, so inputs filled now are not reset. */
async function accountReady(page: Page) {
	await expect(page.locator('[data-hydrated="true"]')).toHaveCount(1);
}

async function signIn(page: Page, email = `ana.${uid()}@example.org`) {
	await requestLink(page, email);
	await page.goto(await linkFor(page.request, email));
	await page.getByRole('button', { name: 'Sign in to Leyden' }).click();
	await expect(page).toHaveURL(/\/account$/);
	await accountReady(page);
	const handle = (await page.getByTestId('account-handle').textContent())!.trim();
	return { email, handle };
}

async function rename(page: Page, handle: string) {
	await accountReady(page);
	await page.getByLabel('Name', { exact: true }).fill(handle);
	await page.getByRole('button', { name: 'Change name' }).click();
	await expect(page.getByTestId('account-handle')).toHaveText(handle);
}

const PORTFOLIO = {
	// The format version every saved copy carries (src/lib/portfolio.ts).
	v: 2,
	currency: 'EUR',
	holdings: [
		{ ticker: 'NEE', amount: 73_219.37 },
		{ ticker: 'FSLR', amount: 41_337.91 },
		{ ticker: 'OTHER', amount: 9_871.13, label: 'Savings account' }
	],
	targets: { sol: 30, win: 20, sto: 20, grid: 10, own: 20 }
};

async function putPortfolio(page: Page, body: unknown = PORTFOLIO) {
	return page.request.put('/api/portfolio', { data: body, headers: { origin: BASE } });
}

test.describe('without a database', () => {
	test.use({ baseURL: NO_DB });

	test('accounts and ranking say they are not set up, nothing crashes', async ({ page }) => {
		await page.goto('/account');
		await expect(page.getByTestId('accounts-off')).toHaveText('Accounts are not set up on this server.');
		// Still reachable by URL, with the one-line note in place of the method and the ranking.
		await page.goto('/ranking');
		await expect(page.getByTestId('accounts-off')).toHaveText('Accounts are not set up on this server.');
		await expect(page.getByTestId('ranking-measure')).toHaveCount(0);
		await expect(page.getByTestId('ranking-prices')).toHaveCount(0);
		await expect(page.getByTestId('disclaimer')).toBeVisible();
		await page.goto('/auth/request');
		await expect(page.getByTestId('accounts-off')).toBeVisible();
		expect((await page.request.get('/api/portfolio')).status()).toBe(503);
	});

	test('the menus offer neither sign-in nor the ranking', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByRole('banner').getByRole('link', { name: 'Your portfolio' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Ranking', exact: true })).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Account', exact: true })).toHaveCount(0);
		await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Your portfolio' })).toBeVisible();
	});
});

test.describe('database down', () => {
	test.use({ baseURL: DB_DOWN });

	test('ranking says unavailable with 503, sign-in fails politely', async ({ page }) => {
		const res = await page.goto('/ranking');
		expect(res?.status()).toBe(503);
		await expect(page.getByTestId('ranking-unavailable')).toContainText('Ranking unavailable');
		await expect(page.getByTestId('disclaimer')).toBeVisible();

		const api = await page.request.get('/api/ranking');
		expect(api.status()).toBe(503);
		expect(await api.json()).toEqual({ error: 'Ranking unavailable.' });

		await page.goto('/auth/request');
		await page.getByLabel('Email').fill(`down.${uid()}@example.org`);
		await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
		await expect(page.getByRole('alert')).toContainText('Sign-in is unavailable right now');
	});

	test('signed in, the account says it cannot be reached; signing out still clears the cookie', async ({ page }) => {
		await page.context().addCookies([{ name: 'leyden_session', value: randomBytes(32).toString('base64url'), url: DB_DOWN }]);
		await page.goto('/account');
		await expect(page.getByTestId('account-unreachable')).toContainText('stay in this browser only');
		await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toHaveCount(0);
		// The header does not ask a signed-in user to sign in again.
		await expect(page.locator('header').getByRole('link', { name: 'Account', exact: true })).toBeVisible();
		await expect(page.locator('header').getByRole('link', { name: 'Sign in' })).toHaveCount(0);
		// The cookie is kept while the database is down.
		expect((await page.context().cookies()).find((c) => c.name === 'leyden_session')).toBeDefined();
		await page.goto('/portfolio');
		await expect(page.getByTestId('account-unreachable')).toContainText('stay in this browser only');
		await page.goto('/account');
		await page.getByRole('button', { name: 'Sign out of this browser' }).click();
		await page.goto('/account');
		await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();
		await expect(page.locator('header').getByRole('link', { name: 'Sign in' })).toBeVisible();
		expect((await page.context().cookies()).find((c) => c.name === 'leyden_session')).toBeUndefined();
	});
});

test.describe('accounts', () => {
	test.skip(!DB, 'Set TEST_DATABASE_URL to a Postgres database to run the account specs.');

	test.beforeEach(async ({ page }) => {
		await page.setExtraHTTPHeaders({ 'x-forwarded-for': randomIp() });
	});

	test('sign in with the emailed link, then sign out', async ({ page }) => {
		await page.goto('/');
		await page.getByRole('link', { name: 'Sign in' }).click();
		const { handle } = await signIn(page);
		expect(handle).toMatch(/^member_[a-z0-9]{6}$/);
		await expect(page.getByTestId('header-handle')).toHaveText(handle);
		// The handle is a 44px target and marks /account as the current page.
		expect((await page.getByTestId('header-handle').boundingBox())!.height).toBeGreaterThanOrEqual(44);
		await expect(page.getByTestId('header-handle')).toHaveAttribute('aria-current', 'page');
		// Section rules span the page, as the nav rule does; only the content keeps a measure.
		const navW = (await page.getByRole('navigation', { name: 'Sections' }).boundingBox())!.width;
		for (const s of await page.locator('main section').all()) expect((await s.boundingBox())!.width).toBeGreaterThan(navW - 2);
		// Each section has a kicker above its heading.
		await expect(page.locator('main section > .kicker')).toHaveCount(4);
		await expect(page.getByLabel('Name', { exact: true })).toHaveCSS('font-size', '16px');

		const cookie = (await page.context().cookies()).find((c) => c.name === 'leyden_session')!;
		expect(cookie.httpOnly).toBe(true);
		expect(cookie.sameSite).toBe('Lax');

		// A first sign-in gets a random name, and the page says it can be changed.
		await expect(page.getByTestId('random-name')).toContainText(`Leyden gave you the random name ${handle}`);

		await page.getByRole('banner').getByRole('button', { name: 'Sign out' }).click();
		await expect(page.getByRole('banner').getByRole('link', { name: 'Sign in' })).toBeVisible();
		await expect(page).toHaveURL(/\/account\?signedout$/);
		await expect(page.getByTestId('signed-out-note')).toContainText('Signed out. This browser shows its own portfolio again');
		expect((await page.context().cookies()).find((c) => c.name === 'leyden_session')).toBeUndefined();
	});

	test('signing in from a page returns to it, and signing out there stays on it', async ({ page }) => {
		const email = `back.${uid()}@example.org`;
		await page.goto('/portfolio');
		await page.getByRole('banner').getByRole('link', { name: 'Sign in' }).click();
		await expect(page).toHaveURL(/\/account$/);
		await page.getByLabel('Email').fill(email);
		await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
		await expect(page.getByTestId('check-inbox')).toBeVisible();
		const link = await linkFor(page.request, email);
		expect(new URL(link).searchParams.get('next')).toBe('/portfolio');
		await page.goto(link);
		await page.getByRole('button', { name: 'Sign in to Leyden' }).click();
		await expect(page).toHaveURL(/\/portfolio$/);
		await expect(page.getByTestId('sync-status')).toContainText('Changes are saved to your account.');

		await page.getByRole('banner').getByRole('button', { name: 'Sign out' }).click();
		await expect(page).toHaveURL(/\/portfolio\?signedout$/);
		await expect(page.getByTestId('signed-out-note')).toContainText('This browser shows its own portfolio again');
	});

	test('a next path to another site is ignored', async ({ page }) => {
		const email = `evil.${uid()}@example.org`;
		await page.goto('/auth/request?next=//evil.example/');
		await page.getByLabel('Email').fill(email);
		await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
		await expect(page.getByTestId('check-inbox')).toBeVisible();
		const link = new URL(await linkFor(page.request, email));
		expect(link.searchParams.has('next')).toBe(false);
		link.searchParams.set('next', '/\\evil.example');
		await page.goto(link.href);
		await page.getByRole('button', { name: 'Sign in to Leyden' }).click();
		await expect(page).toHaveURL(/\/account$/);
	});

	test('the reply does not reveal whether an account exists', async ({ browser }) => {
		// The account is made directly: asking for a second link within a minute would hit the cooldown.
		const email = `known.${uid()}@example.org`;
		const sql = postgres(DB!, { max: 1 });
		await sql`insert into users (email, handle) values (${email}, ${`known_${uid()}`})`;
		await sql.end();
		const other = await browser.newPage({ extraHTTPHeaders: { 'x-forwarded-for': randomIp() } });
		await requestLink(other, email);
		const known = (await other.getByTestId('check-inbox').textContent())!.replace(email, 'ADDRESS');
		const nobody = `nobody.${uid()}@example.org`;
		await requestLink(other, nobody);
		expect((await other.getByTestId('check-inbox').textContent())!.replace(nobody, 'ADDRESS')).toBe(known);
		await other.close();
	});

	test('opening the link (GET) does not sign in', async ({ page }) => {
		const email = `scan.${uid()}@example.org`;
		await requestLink(page, email);
		const link = await linkFor(page.request, email);
		// A mail scanner fetches the link without pressing the button.
		const res = await page.request.get(link);
		expect(res.status()).toBe(200);
		expect(res.headers()['set-cookie'] ?? '').not.toContain('leyden_session');
		await page.goto(link);
		expect((await page.context().cookies()).find((c) => c.name === 'leyden_session')).toBeUndefined();
		await expect(page.getByRole('banner').getByRole('link', { name: 'Sign in' })).toBeVisible();
		// The token survived both GETs.
		await page.getByRole('button', { name: 'Sign in to Leyden' }).click();
		await expect(page).toHaveURL(/\/account$/);
	});

	test('a link works only once', async ({ page }) => {
		const email = `once.${uid()}@example.org`;
		await requestLink(page, email);
		const link = await linkFor(page.request, email);
		await page.goto(link);
		await page.getByRole('button', { name: 'Sign in to Leyden' }).click();
		await expect(page).toHaveURL(/\/account$/);

		await page.getByRole('banner').getByRole('button', { name: 'Sign out' }).click();
		await page.goto(link);
		await expect(page.getByTestId('verify-refused')).toContainText('invalid, already used or expired');
		await expect(page.getByRole('button', { name: 'Sign in to Leyden' })).toHaveCount(0);
		expect((await page.context().cookies()).find((c) => c.name === 'leyden_session')).toBeUndefined();
	});

	test('a link works only in the browser that asked for it, and names the address', async ({ page, browser }) => {
		// Mallory asks for a link to her own account and sends it to a victim.
		const email = `mallory.${uid()}@example.org`;
		await requestLink(page, email);
		const nonce = (await page.context().cookies()).find((c) => c.name === 'leyden_signin')!;
		expect(nonce.httpOnly).toBe(true);
		expect(nonce.sameSite).toBe('Lax');
		expect(nonce.path).toBe('/');
		const link = await linkFor(page.request, email);

		const victim = await browser.newPage({ extraHTTPHeaders: { 'x-forwarded-for': randomIp() } });
		await victim.goto(link);
		await expect(victim.getByRole('heading', { level: 1 })).toHaveText('Open this link in the browser you asked from');
		await expect(victim.getByTestId('verify-refused')).toContainText('asked for in another browser or on another device');
		await expect(victim.getByRole('button', { name: 'Sign in to Leyden' })).toHaveCount(0);
		await expect(victim.getByText(email.slice(1))).toHaveCount(0);
		// Posting the form by hand does not work either.
		const token = new URL(link).searchParams.get('token')!;
		const forged = await victim.request.post(link, { form: { token }, headers: { origin: BASE }, maxRedirects: 0 });
		expect(forged.headers()['set-cookie'] ?? '').not.toContain('leyden_session');
		expect((await victim.context().cookies()).find((c) => c.name === 'leyden_session')).toBeUndefined();
		await victim.close();

		// The link was not used up: it still works where it was asked for, and shows the address masked.
		await page.goto(link);
		await expect(page.getByTestId('verify-email')).toHaveText(`m•••••${email.slice(email.indexOf('@') - 1)}`);
		await page.getByRole('button', { name: 'Sign in to Leyden' }).click();
		await expect(page).toHaveURL(/\/account$/);
		expect((await page.context().cookies()).find((c) => c.name === 'leyden_signin')).toBeUndefined();
	});

	test('an expired link is refused', async ({ page }) => {
		const email = `late.${uid()}@example.org`;
		await requestLink(page, email);
		const link = await linkFor(page.request, email);
		const sql = postgres(DB!, { max: 1 });
		await sql`update login_tokens set expires_at = now() - interval '1 second' where email = ${email}`;
		await sql.end();
		await page.goto(link);
		await expect(page.getByTestId('verify-refused')).toContainText('expired');
		await expect(page.getByRole('button', { name: 'Sign in to Leyden' })).toHaveCount(0);
	});

	test('only hashes are stored', async ({ page }) => {
		const email = `hash.${uid()}@example.org`;
		await requestLink(page, email);
		const token = new URL(await linkFor(page.request, email)).searchParams.get('token')!;
		const sql = postgres(DB!, { max: 1 });
		const rows = await sql`select token_hash, browser_hash from login_tokens where email = ${email}`;
		await sql.end();
		expect(rows).toHaveLength(1);
		expect(rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
		expect(rows[0].token_hash).not.toBe(token);
		const nonce = (await page.context().cookies()).find((c) => c.name === 'leyden_signin')!.value;
		expect(rows[0].browser_hash).toBe(createHash('sha256').update(nonce).digest('hex'));
	});

	test('the inbox step repeats the address; a second request within a minute says a link was just sent', async ({ page }) => {
		const email = `flood.${uid()}@example.org`;
		await requestLink(page, email);
		await expect(page.getByTestId('sent-to')).toHaveText(email);
		await expect(page.getByTestId('check-inbox')).toContainText('spam folder');
		await expect(page.getByTestId('check-inbox')).toContainText('Open the link in this browser');
		await page.goto('/account');
		// A +tag reaches the same inbox, so it shares the limit.
		const tagged = email.replace('@', '+again@');
		await page.getByLabel('Email').fill(tagged);
		await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
		await expect(page.getByRole('alert')).toContainText('A link was sent to this address less than a minute ago');
		await expect(page.getByRole('alert')).toContainText('It works only in the browser you asked from');
		// The address is kept, focused and tied to the message.
		const field = page.getByLabel('Email');
		await expect(field).toHaveValue(tagged);
		await expect(field).toBeFocused();
		await expect(field).toHaveAttribute('aria-describedby', 'signin-error');
	});

	test('an invalid address keeps what was typed', async ({ page }) => {
		await page.goto('/auth/request');
		const field = page.getByLabel('Email');
		await field.fill('a@b');
		await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
		await expect(page.getByRole('alert')).toHaveText('Enter a valid email address.');
		await expect(field).toHaveValue('a@b');
	});

	test('visibility switch, ranking shows a public user without amounts and hides a private one', async ({ page, browser }) => {
		// A public user with a saved portfolio and the mix shown.
		await signIn(page);
		const pub = `pub_${uid()}`;
		await rename(page, pub);
		await expect(page.getByRole('button', { name: 'Private' })).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('visibility-note')).toContainText('You are not in the ranking');
		await expect(page.getByLabel('Show my mix by area')).toHaveCount(0);
		expect((await putPortfolio(page)).status()).toBe(200);
		await page.getByRole('button', { name: 'Public' }).click();
		await expect(page.getByRole('button', { name: 'Public' })).toHaveAttribute('aria-pressed', 'true');
		await accountReady(page);
		// Saves on change, like the visibility buttons: there is no separate Save button.
		await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);
		await page.getByLabel('Show my mix by area').click();
		await expect(page.getByTestId('visibility-note')).toContainText(`You appear in the ranking as ${pub}, with your mix by area.`);

		// A private user with a saved portfolio.
		const other = await browser.newPage({ extraHTTPHeaders: { 'x-forwarded-for': randomIp() } });
		const { email: privEmail } = await signIn(other);
		const priv = `priv_${uid()}`;
		await rename(other, priv);
		expect((await putPortfolio(other)).status()).toBe(200);

		await page.goto('/ranking');
		await expect(page.getByTestId('ranking-table')).toContainText(pub);
		await expect(page.getByTestId('you')).toContainText('Your value:');
		await expect(page.getByTestId('mock-banner')).toBeVisible();
		await expect(page.getByTestId('disclaimer')).toBeVisible();
		await expect(page.getByTestId('source-note')).toContainText('Wind and solar watts owned per €1,000');
		await expect(page.getByTestId('ranking-table').getByRole('columnheader')).toHaveText(['#', 'Name', 'Mix', 'W per €1k']);
		const row = page.getByTestId('ranking-row').filter({ hasText: pub });
		await expect(row.getByRole('img')).toHaveAttribute('aria-label', /^Mix: Solar \d+%, Wind \d+%/);

		const html = await (await page.request.get('/ranking')).text();
		const api = await (await page.request.get('/api/ranking')).text();
		for (const body of [html, api]) {
			expect(body).toContain(pub);
			expect(body).not.toContain(priv);
			expect(body).not.toContain(privEmail);
			for (const leak of ['73219.37', '73,219', '41337.91', '41,337', '9871.13', '9,871', '124428', '124,428', 'Savings account', '"holdings"', '"amount"', '"total"', '"email"', '"currency"']) {
				expect(body).not.toContain(leak);
			}
		}
		const entry = (JSON.parse(api) as { entries: Record<string, unknown>[] }).entries.find((e) => e.handle === pub)!;
		expect(Object.keys(entry).sort()).toEqual(['handle', 'mix', 'wattsPer1000Eur']);
		expect(Number.isInteger(entry.wattsPer1000Eur)).toBe(true);

		// Going private again removes the user from the ranking.
		await page.goto('/account');
		await page.getByRole('button', { name: 'Private' }).click();
		await expect(page.getByRole('button', { name: 'Private' })).toHaveAttribute('aria-pressed', 'true');
		expect(await (await page.request.get('/api/ranking')).text()).not.toContain(pub);
		await page.goto('/ranking');
		await expect(page.getByTestId('you')).toContainText('Your portfolio is private');
		await other.close();
	});

	test('/api/portfolio is owner only and same origin only', async ({ page, browser }) => {
		await signIn(page);
		expect((await putPortfolio(page)).status()).toBe(200);
		const mine = await page.request.get('/api/portfolio');
		expect(((await mine.json()) as { portfolio: unknown }).portfolio).toEqual(PORTFOLIO);

		// Another user sees only their own (empty) portfolio.
		const other = await browser.newPage({ extraHTTPHeaders: { 'x-forwarded-for': randomIp() } });
		await signIn(other);
		const theirs = await other.request.get('/api/portfolio');
		expect(await theirs.json()).toEqual({ portfolio: null, updatedAt: null });
		await other.close();

		// Signed out.
		const anon = await browser.newPage();
		expect((await anon.request.get('/api/portfolio')).status()).toBe(401);
		expect((await anon.request.put('/api/portfolio', { data: PORTFOLIO, headers: { origin: BASE } })).status()).toBe(401);
		await anon.close();

		// Cross-origin, even with the owner's cookie.
		expect((await page.request.put('/api/portfolio', { data: PORTFOLIO, headers: { origin: 'https://evil.example' } })).status()).toBe(403);
		expect((await page.request.put('/api/portfolio', { data: PORTFOLIO })).status()).toBe(403);
		expect((await page.request.get('/api/portfolio', { headers: { origin: 'https://evil.example' } })).status()).toBe(403);
		expect((await page.request.get('/api/portfolio', { headers: { 'sec-fetch-site': 'cross-site' } })).status()).toBe(403);

		// Validation and size.
		expect((await putPortfolio(page, { currency: 'EUR', holdings: [{ ticker: 'NEE', amount: -5 }] })).status()).toBe(400);
		const huge = { ...PORTFOLIO, pad: 'x'.repeat(70 * 1024) };
		expect((await putPortfolio(page, huge)).status()).toBe(413);
		expect(((await (await page.request.get('/api/portfolio')).json()) as { portfolio: unknown }).portfolio).toEqual(PORTFOLIO);
	});

	test('signed in, the demo portfolio is not offered, so it is never saved or ranked (U4-3)', async ({ page }) => {
		await signIn(page);
		await page.goto('/portfolio');
		await expect(page.getByTestId('empty')).toHaveText('No holdings yet. Add one below or import a broker file.');
		await expect(page.getByRole('button', { name: 'Load demo portfolio' })).toHaveCount(0);
		await expect(page.getByTestId('lookthrough-empty')).not.toContainText('demo');
		expect(await (await page.request.get('/api/portfolio')).json()).toEqual({ portfolio: null, updatedAt: null });
	});

	test('saving the browser portfolio from the account page takes a button that names the account', async ({ page }) => {
		const { handle } = await signIn(page);
		await page.evaluate((p) => localStorage.setItem('leyden-portfolio', JSON.stringify(p)), PORTFOLIO);
		await page.reload();
		await expect(page.getByTestId('browser-copy')).toContainText('This browser has a portfolio with 3 holdings');
		// No "Not now" here: this is where the saved portfolio is managed, so the offer always shows.
		await expect(page.getByTestId('browser-copy').getByRole('button', { name: 'Not now' })).toHaveCount(0);
		await page.getByRole('button', { name: `Save this browser's portfolio to account ${handle}` }).click();
		const done = page.getByTestId('browser-copy-done');
		await expect(done).toHaveText(`This browser's portfolio is now saved in account ${handle}.`);
		await expect(done).toBeFocused();
		await expect(page.getByTestId('saved-status')).toContainText('3 holdings');
		await expect(page.getByTestId('browser-copy')).toHaveCount(0);
	});

	test('replacing the saved portfolio with this browser\'s asks first', async ({ page }) => {
		const { handle } = await signIn(page);
		expect((await putPortfolio(page)).status()).toBe(200);
		await page.evaluate((p) => localStorage.setItem('leyden-portfolio', JSON.stringify(p)), { ...PORTFOLIO, holdings: [{ ticker: 'VWS', amount: 777 }] });
		await page.reload();
		const use = page.getByRole('button', { name: "Use this browser's portfolio" });
		await use.focus();
		await page.keyboard.press('Enter');
		// Focus goes to the question, not to the destructive Replace.
		await expect(page.getByText(`Replace the 3 holdings saved in account ${handle} with this browser's 1 holding?`)).toBeFocused();
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect(use).toBeFocused();
		await expect(page.getByTestId('saved-status')).toContainText('3 holdings');
		await use.click();
		await page.getByRole('button', { name: 'Replace', exact: true }).click();
		await expect(page.getByTestId('saved-status')).toContainText('1 holding.');
		await expect(page.getByTestId('browser-copy-done')).toBeFocused();
	});

	test('after sign-in the browser portfolio is never saved to the account on its own', async ({ page }) => {
		// Someone else's account (a link they sent) or a new one: the browser copy must not move into it unasked.
		await page.goto('/portfolio');
		await page.evaluate((p) => localStorage.setItem('leyden-portfolio', JSON.stringify(p)), PORTFOLIO);
		const { handle } = await signIn(page);
		await page.goto('/portfolio');
		const holdings = page.getByRole('list', { name: 'Your holdings' }).getByRole('listitem');
		await expect(page.getByTestId('browser-copy')).toContainText(`Your account ${handle} has none saved yet`);
		await expect(holdings).toHaveCount(0);
		await page.getByLabel('Add a stock or fund').selectOption('FLNC');
		await page.getByLabel(/^Amount,/).fill('500');
		await page.getByRole('button', { name: 'Add', exact: true }).click();
		await expect(page.getByTestId('sync-status')).toContainText('Saved to your account.');
		const saved = (await (await page.request.get('/api/portfolio')).json()) as { portfolio: { holdings: { ticker: string }[] } };
		expect(saved.portfolio.holdings.map((h) => h.ticker)).toEqual(['FLNC']);

		// Now the account has its own portfolio: using the browser's replaces it, after a confirmation.
		await expect(page.getByTestId('browser-copy')).toContainText(`different portfolio (3 holdings) from the one saved in your account ${handle} (1 holding)`);
		await page.getByRole('button', { name: "Use this browser's portfolio" }).click();
		await expect(page.getByTestId('browser-copy')).toContainText(`Replace the 1 holding saved in account ${handle} with this browser's 3 holdings?`);
		await page.getByRole('button', { name: 'Replace', exact: true }).click();
		await expect(page.getByTestId('browser-copy-done')).toHaveText(`This browser's portfolio is now saved in account ${handle}.`);
		await expect(holdings).toHaveCount(3);
		await expect(page.getByTestId('browser-copy')).toHaveCount(0);
		expect(((await (await page.request.get('/api/portfolio')).json()) as { portfolio: unknown }).portfolio).toEqual(PORTFOLIO);
	});

	test('keeping the account\'s portfolio stops the offer until the browser copy changes', async ({ page }) => {
		await signIn(page);
		expect((await putPortfolio(page)).status()).toBe(200);
		await page.evaluate((p) => localStorage.setItem('leyden-portfolio', JSON.stringify(p)), { ...PORTFOLIO, holdings: [{ ticker: 'VWS', amount: 777 }] });
		await page.goto('/portfolio');
		await page.getByRole('button', { name: "Keep the account's" }).click();
		await expect(page.getByTestId('browser-copy')).toHaveCount(0);
		await expect(page.getByTestId('browser-copy-done')).toContainText('Nothing was saved to your account.');
		await expect(page.getByTestId('browser-copy-done')).toBeFocused();
		await page.reload();
		await expect(page.getByRole('list', { name: 'Your holdings' }).getByRole('listitem')).toHaveCount(3);
		await expect(page.getByTestId('browser-copy')).toHaveCount(0);
		// The browser's own copy is untouched.
		expect(JSON.parse((await page.evaluate(() => localStorage.getItem('leyden-portfolio')))!).holdings).toEqual([{ ticker: 'VWS', amount: 777 }]);
	});

	test('signed in, the portfolio page loads from and saves to the account, not this browser', async ({ page }) => {
		await signIn(page);
		expect((await putPortfolio(page)).status()).toBe(200);
		await page.goto('/portfolio');
		await expect(page.getByTestId('sync-status')).toContainText('Changes are saved to your account.');
		await expect(page.getByRole('list', { name: 'Your holdings' }).getByRole('listitem')).toHaveCount(3);
		await expect(page.getByText('Signed in, your portfolio is saved to your account')).toBeVisible();
		await expect(page.getByText('nothing you enter is sent')).toHaveCount(0);
		for (const path of ['/', '/portfolio']) expect((await page.request.get(path)).headers()['cache-control']).toBe('private, no-store');

		await page.getByLabel('Add a stock or fund').selectOption('FLNC');
		await page.getByLabel(/^Amount,/).fill('500');
		await page.getByRole('button', { name: 'Add', exact: true }).click();
		await expect(page.getByTestId('sync-status')).toContainText('Saved to your account.');

		const saved = (await (await page.request.get('/api/portfolio')).json()) as { portfolio: { holdings: { ticker: string }[] } };
		expect(saved.portfolio.holdings.map((h) => h.ticker)).toContain('FLNC');
		expect(await page.evaluate(() => localStorage.getItem('leyden-portfolio'))).toBeNull();
	});

	test('an older tab cannot overwrite a newer save; it reloads and says so', async ({ page }) => {
		await signIn(page);
		expect((await putPortfolio(page)).status()).toBe(200);
		const other = await page.context().newPage();
		await page.goto('/portfolio');
		await other.goto('/portfolio');
		for (const p of [page, other]) await expect(p.getByTestId('sync-status')).toContainText('Changes are saved to your account.');

		await page.getByLabel('Add a stock or fund').selectOption('FLNC');
		await page.getByLabel(/^Amount,/).fill('500');
		await page.getByRole('button', { name: 'Add', exact: true }).click();
		await expect(page.getByTestId('sync-status')).toHaveText(/^Saved to your account\./);

		await other.getByLabel('Add a stock or fund').selectOption('VWS');
		await other.getByLabel(/^Amount,/).fill('700');
		await other.getByRole('button', { name: 'Add', exact: true }).click();
		await expect(other.getByTestId('sync-status')).toContainText('changed on another tab or device');
		await expect(other.getByRole('list', { name: 'Your holdings' }).getByRole('listitem')).toHaveCount(4);

		const saved = (await (await page.request.get('/api/portfolio')).json()) as { portfolio: { holdings: { ticker: string }[] } };
		expect(saved.portfolio.holdings.map((h) => h.ticker)).toEqual(['NEE', 'FSLR', 'OTHER', 'FLNC']);
	});

	test('a saved portfolio the server cannot read is never replaced by the browser copy', async ({ page }) => {
		const { email } = await signIn(page);
		expect((await putPortfolio(page)).status()).toBe(200);
		const sql = postgres(DB!, { max: 1 });
		await sql`update portfolios set data = jsonb_set(data, '{holdings,0,amount}', '3e9') where user_id = (select id from users where email = ${email})`;
		await sql.end();
		await page.evaluate((p) => localStorage.setItem('leyden-portfolio', JSON.stringify(p)), { ...PORTFOLIO, holdings: [{ ticker: 'VWS', amount: 1 }] });

		expect((await page.request.get('/api/portfolio')).status()).toBe(409);
		await page.goto('/portfolio');
		await expect(page.getByTestId('sync-status')).toContainText('could not be read');
		await expect(page.getByRole('list', { name: 'Your holdings' }).getByRole('listitem')).toHaveCount(0);
		await page.goto('/account');
		await expect(page.getByTestId('saved-status')).toContainText('could not be read');
		await expect(page.getByTestId('browser-copy')).toHaveCount(0);
	});

	test('removing the saved portfolio asks first and says what happened', async ({ page }) => {
		await signIn(page);
		const name = `rm_${uid()}`;
		await rename(page, name);
		expect((await putPortfolio(page)).status()).toBe(200);
		await page.getByRole('button', { name: 'Public' }).click();
		await expect(page.getByRole('button', { name: 'Public' })).toHaveAttribute('aria-pressed', 'true');
		expect(await (await page.request.get('/api/ranking')).text()).toContain(name);

		// The same portfolio in this browser: nothing on offer until the saved one is removed.
		await page.evaluate((p) => localStorage.setItem('leyden-portfolio', JSON.stringify(p)), PORTFOLIO);
		await page.reload();
		await accountReady(page);
		await expect(page.getByTestId('browser-copy')).toHaveCount(0);
		await page.getByRole('button', { name: 'Remove saved portfolio' }).click();
		// The required box stops the form; nothing is removed.
		await expect(page.getByTestId('saved-status')).toContainText('3 holdings');
		await page.getByLabel('Remove the copy saved in my account').check();
		await page.getByRole('button', { name: 'Remove saved portfolio' }).click();
		await expect(page.getByTestId('forgotten')).toHaveText(
			'Saved portfolio removed. The copy in this browser, if any, is unchanged. You are no longer in the ranking; save a portfolio again to be ranked.'
		);
		await expect(page.getByTestId('forgotten')).toBeFocused();
		await expect(page.getByTestId('saved-status')).toContainText('Nothing saved');
		expect(await (await page.request.get('/api/ranking')).text()).not.toContain(name);

		// Saving this browser's copy now: the "removed" line goes, so the page never says both.
		await page.getByRole('button', { name: /^Save this browser's portfolio/ }).click();
		await expect(page.getByTestId('saved-status')).toContainText('3 holdings');
		await expect(page.getByTestId('forgotten')).toBeEmpty();
		await expect(page.getByTestId('browser-copy-done')).toContainText('now saved in account');

		// Removing it again: the offer comes back and the "now saved" line goes, so the page never says both (U3-1).
		await page.getByLabel('Remove the copy saved in my account').check();
		await page.getByRole('button', { name: 'Remove saved portfolio' }).click();
		await expect(page.getByTestId('forgotten')).toContainText('Saved portfolio removed.');
		await expect(page.getByTestId('browser-copy')).toBeVisible();
		await expect(page.getByTestId('browser-copy-done')).toBeEmpty();
	});

	test('the visibility switches keep keyboard focus', async ({ page }) => {
		await signIn(page);
		const pub = page.getByRole('button', { name: 'Public' });
		await pub.focus();
		await page.keyboard.press('Enter');
		await expect(pub).toHaveAttribute('aria-pressed', 'true');
		await expect(pub).toBeFocused();
		// Public but nothing saved yet: not in the ranking, and the note does not say otherwise.
		const note = page.getByTestId('visibility-note');
		await expect(note).toContainText('You will appear in the ranking as member_');
		await expect(note).toContainText(' once a portfolio is saved to your account. Your mix stays hidden.');
		const mix = page.getByLabel('Show my mix by area');
		await mix.focus();
		await page.keyboard.press('Space');
		await expect(page.getByTestId('visibility-note')).toContainText(', with your mix by area, once a portfolio is saved');
		await expect(mix).toBeFocused();
		const priv = page.getByRole('button', { name: 'Private' });
		await priv.focus();
		await page.keyboard.press('Enter');
		await expect(priv).toHaveAttribute('aria-pressed', 'true');
		await expect(priv).toBeFocused();
	});

	test('delete account removes the user and all data', async ({ page }) => {
		const { email } = await signIn(page);
		const name = `gone_${uid()}`;
		await rename(page, name);
		expect((await putPortfolio(page)).status()).toBe(200);
		await page.getByRole('button', { name: 'Public' }).click();
		await expect(page.getByRole('button', { name: 'Public' })).toHaveAttribute('aria-pressed', 'true');
		expect(await (await page.request.get('/api/ranking')).text()).toContain(name);

		await page.getByLabel('I understand this cannot be undone').check();
		await page.getByRole('button', { name: 'Delete my account and all data' }).click();
		await expect(page.getByTestId('deleted')).toBeVisible();
		await expect(page.getByRole('banner').getByRole('link', { name: 'Sign in' })).toBeVisible();
		expect(await (await page.request.get('/api/ranking')).text()).not.toContain(name);

		const sql = postgres(DB!, { max: 1 });
		const [{ n }] = await sql`
			select (select count(*) from users where email = ${email})
			     + (select count(*) from login_tokens where email = ${email})
			     + (select count(*) from users u join portfolios p on p.user_id = u.id where u.handle = ${name}) as n`;
		await sql.end();
		expect(Number(n)).toBe(0);
	});

	test('signing in again ends the session the browser had', async ({ page, browser }) => {
		await signIn(page);
		const old = (await page.context().cookies()).find((c) => c.name === 'leyden_session')!;
		// Signed in, /account shows no form; /auth/request still does.
		const email = `again.${uid()}@example.org`;
		await page.goto('/auth/request');
		await expect(page.getByTestId('signed-in-as')).toContainText('You are signed in as');
		await page.getByLabel('Email').fill(email);
		await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
		await expect(page.getByTestId('check-inbox')).toBeVisible();
		await page.goto(await linkFor(page.request, email));
		await page.getByRole('button', { name: 'Sign in to Leyden' }).click();
		await expect(page).toHaveURL(/\/account$/);
		const fresh = (await page.context().cookies()).find((c) => c.name === 'leyden_session')!;
		expect(fresh.value).not.toBe(old.value);

		const ctx = await browser.newContext();
		await ctx.addCookies([{ ...old }]);
		const stale = await ctx.newPage();
		await stale.goto(`${BASE}/account`);
		await expect(stale.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();
		await ctx.close();
	});

	test('sign out everywhere ends the sessions on other devices', async ({ page, browser }) => {
		const { handle } = await signIn(page);
		// A second device: a session made directly, as a second link would hit the per-address cooldown.
		const secret = randomBytes(32).toString('base64url');
		const sql = postgres(DB!, { max: 1 });
		await sql`insert into sessions (id_hash, user_id, expires_at)
			select ${createHash('sha256').update(secret).digest('hex')}, id, now() + interval '1 day' from users where handle = ${handle}`;
		const ctx = await browser.newContext();
		await ctx.addCookies([{ name: 'leyden_session', value: secret, url: BASE }]);
		const other = await ctx.newPage();
		await other.goto(`${BASE}/account`);
		await expect(other.getByTestId('account-handle')).toHaveText(handle);

		await page.getByRole('button', { name: 'Sign out everywhere' }).click();
		await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();
		await expect(page.getByTestId('signed-out-note')).toHaveText('Signed out on all your devices, including this one.');
		await other.reload();
		await expect(other.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();
		const [{ n }] = await sql`select count(*) as n from sessions s join users u on u.id = s.user_id where u.handle = ${handle}`;
		await sql.end();
		expect(Number(n)).toBe(0);
		await ctx.close();
	});

	test('handle validation', async ({ page }) => {
		await signIn(page);
		await page.getByLabel('Name', { exact: true }).evaluate((el) => el.removeAttribute('pattern'));
		await page.getByLabel('Name', { exact: true }).fill('No Spaces!');
		await page.getByRole('button', { name: 'Change name' }).click();
		await expect(page.getByRole('alert')).toContainText('3 to 24 lower-case letters');
	});

	test('a taken name keeps what was typed, the focus and the scroll position', async ({ page, browser }) => {
		const other = await browser.newPage({ extraHTTPHeaders: { 'x-forwarded-for': randomIp() } });
		await signIn(other);
		const taken = `taken_${uid()}`;
		await rename(other, taken);
		await other.close();

		await signIn(page);
		const field = page.getByLabel('Name', { exact: true });
		await field.scrollIntoViewIfNeeded();
		const y = await page.evaluate(() => scrollY);
		await field.fill(taken);
		await page.getByRole('button', { name: 'Change name' }).click();
		await expect(page.getByRole('alert')).toHaveText('That name is taken.');
		await expect(field).toHaveValue(taken);
		await expect(field).toBeFocused();
		await expect(field).toHaveAttribute('aria-describedby', 'handle-error handle-hint');
		await expect(page).toHaveURL(/\/account$/);
		expect(await page.evaluate(() => scrollY)).toBe(y);
	});
});
