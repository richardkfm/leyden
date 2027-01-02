import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const csvLines = (file: string) => readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8').trim().split('\n').slice(1);
/** Countries each company has a figure in (data/company-countries.csv); the app counts the company as active there too. */
const SPLIT_COUNTRIES = csvLines('company-countries.csv').map((line) => line.split(',').slice(0, 2));
/** Ticker, name, group and countries of each row of data/companies.csv (the first fields hold no quoted commas). */
const COMPANIES = csvLines('companies.csv').map((line) => {
	const [ticker, name] = line.split(',');
	// Countries, source_id, isin and scope are the last four fields; the role before them may hold commas.
	const listed = line.split(',').slice(-4)[0].split(' ');
	const split = SPLIT_COUNTRIES.filter(([t]) => t === ticker).map(([, iso]) => iso);
	return { ticker, name, group: line.split(',')[4], countries: [...new Set([...listed, ...split])] };
});

async function noOverflow(page: Page) {
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
	expect(overflow).toBeLessThanOrEqual(0);
}

test.describe('home page sections', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
	});

	test('pace section renders the chart, verdict and source', async ({ page }) => {
		const pace = page.locator('#pace');
		await expect(pace.getByRole('heading', { level: 2 })).toHaveText('How fast does capacity have to grow?');
		await expect(pace.getByTestId('scenario-chart')).toBeVisible();
		await expect(pace.getByTestId('verdict')).toContainText(/On track|Off track/);
		await expect(pace.getByTestId('source-note')).toContainText('IRENA [1]');
		await expect(pace.getByTestId('source-note').locator('a').first()).toHaveAttribute('href', /\/sources#src-1$/);
	});

	test('the slider changes the verdict', async ({ page }) => {
		const verdict = page.getByTestId('verdict');
		const slider = page.getByLabel(/Annual growth/);
		// A fill before hydration is lost, so retry until the page reacts.
		await expect(async () => {
			await slider.fill('25');
			await expect(page.getByTestId('rate-value')).toHaveText('25.0%', { timeout: 500 });
		}).toPass();
		await expect(verdict).toContainText('On track');
		await expect(verdict).toContainText('2029');
		await expect(slider).toHaveAttribute('aria-valuetext', /^25\.0% a year: on track, \d+\.\d\sTW in 2030$/);
		await slider.fill('10');
		await expect(verdict).toContainText('Off track');
		await expect(verdict).toContainText('short');
		await expect(slider).toHaveAttribute('aria-valuetext', /^10\.0% a year: off track, \d+\.\d\sTW in 2030, target reached in \d{4}$/);
	});

	test('scenario chart reads out yearly values from the keyboard', async ({ page }) => {
		const readout = page.getByTestId('scenario-readout');
		// Keys pressed before hydration are lost, so retry until the chart reacts.
		await expect(async () => {
			await page.getByRole('group', { name: /Scenario chart/ }).focus();
			await page.keyboard.press('ArrowLeft');
			await expect(readout).toContainText(/^2024: built \d\.\d\d\sTW$/, { timeout: 500 });
		}).toPass();
		await page.keyboard.press('End');
		await expect(readout).toContainText(/^2030: your scenario .* path to target 11\.20\sTW$/);
	});

	test('supply and demand charts render with sources', async ({ page }) => {
		const mix = page.locator('#mix');
		for (const id of ['chart-mix', 'chart-added', 'chart-race']) await expect(mix.getByTestId(id).getByTestId('source-note')).toBeVisible();
		await expect(mix.getByTestId('chart-mix').getByTestId('source-note')).toContainText('IRENA [1]');
		await expect(mix.getByTestId('chart-race').getByTestId('source-note')).toContainText('Ember [2]');
		await expect(mix.getByTestId('chart-race')).toContainText('paid report');
		await expect(mix.getByTestId('donut')).toHaveAttribute('role', 'img');
		// The battery note shows no figures.
		await expect(mix.getByTestId('chart-batteries')).not.toContainText(/\d/);
	});

	test('additions switch between GW and share', async ({ page }) => {
		const bars = page.getByTestId('added-bars');
		await expect(bars).toContainText('GW');
		await page.getByRole('button', { name: 'Share' }).click();
		await expect(bars).not.toContainText('GW');
		await expect(bars).toContainText('%');
	});

	test('country panel lists companies active there, linking to their pages', async ({ page }) => {
		const chips = page.getByTestId('active-here').locator('a.chip');
		const expected = COMPANIES.filter((c) => c.group !== 'fund' && c.countries.includes('156'));
		await expect(chips).toHaveCount(expected.length);
		await chips.first().click();
		await expect(page).toHaveURL(/\/companies\/[^/]+$/);
		await expect(page.getByTestId('disclaimer')).toBeVisible();
	});

	test('?country= selects a country on the globe', async ({ page }) => {
		await page.goto('/?country=276');
		await expect(page.getByTestId('selected-name')).toHaveText('Germany');
	});

	test('market data is the last numbered entry in the sources', async ({ page }) => {
		await page.goto('/sources');
		const last = page.locator('#sources ol > li').last();
		// The entry sits under its own "Market data" heading and names the provider.
		await expect(page.locator('#sources h2', { hasText: 'Market data' })).toHaveCount(1);
		await expect(last).toHaveAttribute('data-testid', 'src-market');
		await expect(last).toContainText('Mock data');
		const id = await last.getAttribute('id');
		expect(id).toBe(`src-${await page.locator('#sources ol > li').count()}`);
		await noOverflow(page);
	});

	test('the sources are numbered in the order the list shows them (D4-5)', async ({ page }) => {
		await page.goto('/sources');
		const ids = await page.locator('#sources ol > li').evaluateAll((els) => els.map((e) => e.id));
		expect(ids).toEqual(ids.map((_, i) => `src-${i + 1}`));
	});
});

test.describe('companies list', () => {
	test('scatter, watchlist, mock badge, disclaimer and sources', async ({ page }) => {
		await page.goto('/companies');
		await expect(page.getByTestId('scatter')).toBeVisible();
		await expect(page.getByTestId('watchlist').getByRole('link')).toHaveCount(COMPANIES.length);
		await expect(page.getByTestId('mock-banner')).toBeVisible();
		await expect(page.getByTestId('disclaimer')).toBeVisible();
		await expect(page.getByTestId('source-note').first()).toContainText('mock market data');
		await expect(page.getByTestId('source-note').first().locator('a').first()).toHaveAttribute('href', /\/sources#src-\d+$/);
		await noOverflow(page);
		for (const a of await page.getByTestId('watchlist').getByRole('link').all()) expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	});

	test('filters by country from the URL and from the select', async ({ page }) => {
		await page.goto('/companies?country=156');
		const inChina = COMPANIES.filter((c) => c.countries.includes('156'));
		await expect(page.getByTestId('watchlist').getByRole('link')).toHaveCount(inChina.length);
		await expect(page.getByTestId('filter-note')).toContainText('China');

		await page.getByLabel('Country where companies are active').selectOption({ label: 'India' });
		await expect(page).toHaveURL(/country=356/);
		await expect(page.getByTestId('watchlist').getByRole('link')).toHaveCount(COMPANIES.filter((c) => c.countries.includes('356')).length);

		await page.getByLabel('Country where companies are active').selectOption({ label: 'All countries' });
		await expect(page.getByTestId('watchlist').getByRole('link')).toHaveCount(COMPANIES.length);
	});

	test('"Show all" clears the filter and leaves keyboard focus on the select (U3-3)', async ({ page }) => {
		const select = page.getByLabel('Country where companies are active');
		// Before hydration the link is a plain page load; retry until the app handles it.
		await expect(async () => {
			await page.goto('/companies?country=056');
			await page.getByTestId('filter-note').getByRole('link', { name: 'Show all' }).focus();
			await page.keyboard.press('Enter');
			await expect(select).toBeFocused({ timeout: 1000 });
		}).toPass();
		await expect(page).toHaveURL(/\/companies$/);
		await expect(page.getByTestId('watchlist').getByRole('link')).toHaveCount(COMPANIES.length);
		await expect(select).toHaveValue('');
	});
});

test.describe('company pages', () => {
	for (const c of COMPANIES) {
		test(`${c.ticker} loads`, async ({ page }) => {
			const res = await page.goto(`/companies/${c.ticker}`);
			expect(res?.status()).toBe(200);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(c.name);
			await expect(page.getByTestId('price-chart')).toBeVisible();
			await expect(page.getByTestId('mock-banner')).toBeVisible();
			await expect(page.getByTestId('disclaimer')).toBeVisible();
			await expect(page.getByTestId(c.group === 'fund' ? 'fund-holdings' : 'ratings')).toBeVisible();
			if (c.group === 'fund') await expect(page.getByTestId('ratings')).toHaveCount(0);
			await expect(page.getByTestId('countries').getByRole('link').first()).toHaveAttribute('href', /\/\?country=\d{3}#map$/);
		});
	}

	test('range buttons change the chart, hover reads a price', async ({ page }) => {
		await page.goto('/companies/VWS');
		const line = page.getByTestId('price-line');
		const readout = page.getByTestId('price-readout');
		const before = await line.getAttribute('d');
		const since = await readout.textContent();
		await page.getByRole('button', { name: '1M' }).click();
		await expect(page.getByRole('button', { name: '1M' })).toHaveAttribute('aria-pressed', 'true');
		await expect(line).not.toHaveAttribute('d', before!);
		await expect(readout).not.toHaveText(since!);
		await page.getByRole('button', { name: '5Y' }).click();
		await expect(line).not.toHaveAttribute('d', before!);

		await expect(readout).toContainText('latest');
		const box = (await page.getByTestId('price-chart').boundingBox())!;
		await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
		await expect(readout).not.toContainText('latest');
		await noOverflow(page);
	});

	test('countries link back to the globe', async ({ page }) => {
		await page.goto('/companies/VWS');
		await page.getByTestId('countries').getByRole('link', { name: 'Germany' }).click();
		await expect(page.getByTestId('selected-name')).toHaveText('Germany');
	});

	test('a split by country shows each country as a bar that links to the globe', async ({ page }) => {
		await page.goto('/companies/ORSTED');
		const split = page.getByTestId('split-owned_gw');
		await expect(split.getByRole('link', { name: 'United States' })).toHaveAttribute('href', /\/\?country=840#map$/);
		await expect(split.getByTestId('source-note')).toContainText('Ørsted');
		await expect(split).not.toContainText('Not split by country');
		await noOverflow(page);
	});

	test('a split is drawn only for a figure the key figures show', async ({ page }) => {
		// Goldwind's report splits its own wind farms by country, but a wind maker counts by the turbines it ships.
		await page.goto('/companies/2208');
		await expect(page.getByTestId('split-owned_gw')).toHaveCount(0);
		await expect(page.locator('.facts')).not.toContainText('Wind and solar owned');
		await expect(page.getByTestId('countries').getByRole('link', { name: 'China' })).toBeVisible();
	});

	test('a long split keeps the largest countries and sums the rest', async ({ page }) => {
		await page.goto('/companies/VWS');
		const split = page.getByTestId('split-shipped_gw_per_year');
		const bars = split.getByRole('listitem');
		await expect(bars.getByRole('link')).toHaveCount(7);
		await expect(bars.last()).toContainText(/\d+ other countries/);
		const bar = await bars.getByRole('link').first().boundingBox();
		expect(bar!.height).toBeGreaterThanOrEqual(44);
		await noOverflow(page);
	});

	test('the country panel gives each company its figure there, with the source', async ({ page }) => {
		await page.goto('/?country=826#map');
		const panel = page.getByTestId('active-here');
		await expect(panel.getByRole('link', { name: /Ørsted.*GW owned/ })).toBeVisible();
		await expect(panel.getByTestId('source-note')).toContainText('Ørsted');
	});

	test('unknown ticker is a 404', async ({ page }) => {
		const res = await page.goto('/companies/NOPE');
		expect(res?.status()).toBe(404);
	});
});
