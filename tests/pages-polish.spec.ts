import { expect, test, type Locator } from '@playwright/test';
import { globeReady } from './ready.ts';

// Fixes from the December 2026 design, usability and investor reviews: home, companies, company pages, sources.

/** WCAG contrast ratio of an element's text colour against the hero's dark ground. */
async function contrastOnNight(el: Locator) {
	return el.evaluate((node) => {
		const rgb = (s: string) => s.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number);
		const lum = ([r, g, b]: number[]) => {
			const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
			return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
		};
		const fg = lum(rgb(getComputedStyle(node).color));
		const bg = lum(rgb(getComputedStyle(document.getElementById('map')!).backgroundColor));
		return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
	});
}

test.describe('home hero', () => {
	test('the companies source note and its links pass AA contrast on the dark ground (D-1)', async ({ page }) => {
		await page.goto('/?country=156');
		const note = page.getByTestId('active-here').getByTestId('source-note');
		await expect(note).toBeVisible();
		expect(await contrastOnNight(note)).toBeGreaterThanOrEqual(4.5);
		const links = note.getByRole('link');
		await expect(links).not.toHaveCount(0);
		for (const a of await links.all()) expect(await contrastOnNight(a)).toBeGreaterThanOrEqual(4.5);
		expect(await contrastOnNight(page.getByTestId('layer-source'))).toBeGreaterThanOrEqual(4.5);
	});

	test('log legends label their low end with the floor the colours use (B-10)', async ({ page }) => {
		await page.goto('/');
		await globeReady(page);
		const ends = page.getByTestId('legend').locator('.ends span');
		await expect(ends.first()).toHaveText('≤ 0.1 GW');
		await page.getByRole('button', { name: 'Added' }).click();
		await expect(ends.first()).toHaveText('≤ 0.1 GW');
		await expect(ends.last()).toHaveText(/^[\d,.]+ GW$/);
	});
});

test.describe('addresses', () => {
	test('the globe layer is kept in the URL next to the country (U-18)', async ({ page }) => {
		await page.goto('/#map');
		await globeReady(page);
		await page.getByRole('button', { name: 'Added' }).click();
		await expect(page).toHaveURL(/\/\?layer=added#map$/);
		await page.getByLabel('Choose a country').selectOption({ label: 'Germany' });
		await expect(page).toHaveURL(/\/\?country=276&layer=added#map$/);
		await page.reload();
		await globeReady(page);
		await expect(page.getByRole('button', { name: 'Added' })).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('selected-name')).toHaveText('Germany');
		await expect(page.getByTestId('legend')).toContainText('Net renewable capacity added');
		await page.getByRole('button', { name: 'Built' }).click();
		await expect(page).toHaveURL(/\/\?country=276#map$/);
		// Back from another page restores both.
		await page.getByRole('button', { name: 'Demand' }).click();
		await page.goto('/companies');
		await page.goBack();
		await globeReady(page);
		await expect(page.getByRole('button', { name: 'Demand' })).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('selected-name')).toHaveText('Germany');
	});

	test('an unknown layer is dropped from the address and Built is shown (U-18)', async ({ page }) => {
		await page.goto('/?country=276&layer=nope');
		await expect(page).toHaveURL(/\/\?country=276$/);
		await expect(page.getByRole('button', { name: 'Built' })).toHaveAttribute('aria-pressed', 'true');
	});

	test('the companies filter replaces the history entry and announces the count (U-14)', async ({ page }) => {
		await page.goto('/sources');
		await page.goto('/companies');
		const select = page.getByLabel('Country where companies are active');
		const status = page.getByRole('status').filter({ hasText: 'Showing' });
		await expect(status).toHaveText(/^Showing all \d+ companies and funds\.$/);
		await select.selectOption({ label: 'India' });
		await expect(status).toHaveText(/^Showing \d+ active in India\.$/);
		await select.selectOption({ label: 'Brazil' });
		await expect(page).toHaveURL(/country=076/);
		await expect(status).toHaveText(/^Showing \d+ active in Brazil\.$/);
		// Keyboard users keep their place in the list.
		await select.focus();
		await page.keyboard.press('ArrowDown');
		await expect(page).not.toHaveURL(/country=076/);
		await expect(select).toBeFocused();
		await page.goBack();
		await expect(page).toHaveURL(/\/sources$/);
	});
});

test.describe('number formats', () => {
	test('capacities below 1 GW read in MW, on the globe chips and company bars (D-11, U-19)', async ({ page }) => {
		await page.goto('/?country=156');
		await expect(page.getByTestId('active-here').getByRole('link', { name: 'Vestas 32 MW shipped a year' })).toHaveCount(1);
		await page.goto('/companies/VWS');
		const split = page.getByTestId('split-shipped_gw_per_year');
		await expect(split).toContainText('992 MW');
		await expect(split).not.toContainText(/0\.\d+ GW/);
	});

	test('market value says it is in US dollars next to a price in another currency (D-12)', async ({ page }) => {
		await page.goto('/companies/VWS');
		await expect(page.getByTestId('market-value')).toHaveText(/^Market value, USD\s*\$[\d,.]+ bn$/);
	});

	test('fund shares use one precision per list (D-11)', async ({ page }) => {
		await page.goto('/companies/ICLN');
		const texts = await page.getByTestId('fund-holdings').locator('li strong').allTextContents();
		expect(texts.length).toBeGreaterThan(2);
		const decimals = new Set(texts.map((t) => (t.includes('.') ? 1 : 0)));
		expect(decimals.size).toBe(1);
	});
});

// The Alpha Vantage server reads tests/fixtures/alphavantage-cache.json; see alphavantage.spec.ts.
const AV = `http://localhost:${Number(process.env.PW_PORT ?? 4173) + 3}`;

test.describe('company pages with a real provider', () => {
	test('no sourced figures: a reason, never "Source: ." (D-3, I-13)', async ({ page }) => {
		await page.goto(AV + '/companies/IBE');
		const note = page.getByTestId('capacity-source');
		await expect(note).toContainText("No sourced capacity figures for this company yet: Leyden quotes only the company's own reports");
		await expect(note).not.toContainText('Source');
		for (const text of await page.getByTestId('source-note').allTextContents()) expect(text).not.toMatch(/Sources?:\s*\./);
	});

	test('an exchange the provider does not cover is named plainly; a covered one waits for data (I-2)', async ({ page }) => {
		await page.goto(AV + '/companies/VWS');
		await expect(page.getByTestId('no-data')).toContainText('Alpha Vantage does not cover listings in Copenhagen');
		await expect(page.getByTestId('no-data')).toContainText("not counted in a portfolio's look-through");
		await expect(page.getByTestId('no-data')).not.toContainText('within a day');
		await page.goto(AV + '/companies/NEE');
		await expect(page.getByTestId('no-data')).toContainText('Alpha Vantage has not sent prices for this listing');
	});

	test('"No data" in the facts is quiet: 14px sans at 400, muted (D-7)', async ({ page }) => {
		await page.goto(AV + '/companies/IBE');
		const none = page.locator('.facts dd', { hasText: 'No data' }).first();
		await expect(none).toBeVisible();
		const style = await none.evaluate((el) => {
			const cs = getComputedStyle(el);
			return { size: cs.fontSize, weight: cs.fontWeight, family: cs.fontFamily, color: cs.color };
		});
		expect(style).toMatchObject({ size: '14px', weight: '400', color: 'rgb(90, 90, 90)' });
		expect(style.family).toContain('Libre Franklin');
	});
});

test.describe('analyst panel', () => {
	test('ratings are plain counts in one neutral hue, with no verdict (I-8)', async ({ page }) => {
		await page.goto(AV + '/companies/FSLR');
		const ratings = page.getByTestId('ratings');
		await expect(ratings.getByTestId('rating-counts')).toHaveText(/^\d+ of 28 analysts rate it buy, \d+ hold, \d+ sell\. From left: buy, hold, sell\.$/);
		await expect(ratings).not.toContainText(/consensus/i);
		await expect(ratings.locator('strong')).toHaveCount(0);
		const fills = await ratings.locator('rect').evaluateAll((rs) => rs.map((r) => r.getAttribute('fill')));
		for (const f of fills) expect(['#1C6B3C', '#A43A0C', '#B3261E']).not.toContain(f);
	});

	test('the target strip caption says what the tick is (D-16)', async ({ page }) => {
		await page.goto(AV + '/companies/FSLR');
		await expect(page.getByTestId('targets').locator('.meta')).toHaveText(/^Mean \$[\d,.]+ \(line\) · ring = price now$/);
		await page.goto('/companies/FSLR');
		await expect(page.getByTestId('targets').locator('.meta')).toContainText('(line)');
	});
});

test('the masthead home link is only as wide as the wordmark (D-13)', async ({ page }) => {
	await page.goto('/sources');
	const link = page.locator('header a.title');
	const a = (await link.boundingBox())!;
	const mark = (await link.locator('svg').boundingBox())!;
	expect(a.width).toBeLessThan(mark.width + 2);
	expect(a.height).toBeGreaterThanOrEqual(44);
	const vw = page.viewportSize()!.width;
	expect(Math.abs(a.x + a.width / 2 - vw / 2)).toBeLessThan(2);
});

test.describe('error page', () => {
	test('an unknown address gets a styled page with ways back (D-2)', async ({ page }) => {
		const res = await page.goto('/no-such-page');
		expect(res?.status()).toBe(404);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
		await expect(page.getByTestId('error-page')).toContainText('Error 404');
		const ways = page.getByRole('navigation', { name: 'Ways back' });
		await expect(ways.getByRole('link')).toHaveText(['Home', 'Companies', 'Sources and methods']);
		for (const a of await ways.getByRole('link').all()) expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44);
		// The site's header and footer stay, so the menu is there too.
		await expect(page.getByRole('navigation', { name: 'Footer' })).toBeVisible();
	});

	test('an unknown ticker names it and links to all companies (D-2)', async ({ page }) => {
		const res = await page.goto('/companies/XXXX');
		expect(res?.status()).toBe(404);
		await expect(page.getByRole('main')).toContainText('No listed company or fund with the ticker XXXX');
		await page.getByRole('navigation', { name: 'Ways back' }).getByRole('link', { name: 'All companies' }).click();
		await expect(page).toHaveURL(/\/companies$/);
	});
});
