import { expect, test, type Page } from '@playwright/test';

test.describe('home page country parameter', () => {
	for (const bad of ['toString', '__proto__', 'valueOf', 'constructor', 'hasOwnProperty']) {
		test(`?country=${bad} falls back to the default country`, async ({ page }) => {
			const res = await page.goto(`/?country=${bad}`);
			expect(res?.status()).toBe(200);
			await expect(page.getByTestId('selected-name')).toHaveText('China');
		});
	}
});

test.describe('portfolio storage', () => {
	const holdings = (page: Page) => page.getByRole('list', { name: 'Your holdings' }).getByRole('listitem');

	test('a second tab follows the first instead of overwriting it', async ({ page, context }) => {
		await page.goto('/portfolio');
		const other = await context.newPage();
		await other.goto('/portfolio');
		await expect(other.getByTestId('empty')).toBeVisible();
		await page.getByRole('button', { name: 'Load demo portfolio' }).click();
		await expect(holdings(page)).toHaveCount(7);
		await expect(holdings(other)).toHaveCount(7);
		await other.getByRole('button', { name: /^Remove / }).first().click();
		await expect(holdings(page)).toHaveCount(6);
		const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('leyden-portfolio')!).holdings.length);
		expect(stored).toBe(6);
	});

	test('one bad holding in storage drops only that holding and keeps a backup', async ({ page }) => {
		const raw = JSON.stringify({ currency: 'EUR', holdings: [{ ticker: 'NEE', amount: 100 }, { ticker: 'VWS', amount: 'x' }] });
		await page.addInitScript((r) => {
			if (!sessionStorage.getItem('seeded')) {
				localStorage.setItem('leyden-portfolio', r);
				sessionStorage.setItem('seeded', '1');
			}
		}, raw);
		await page.goto('/portfolio');
		await expect(page.getByTestId('store-notice')).toHaveText('1 holding could not be read and was left out.');
		await expect(holdings(page)).toHaveCount(1);
		expect(await page.evaluate(() => localStorage.getItem('leyden-portfolio-backup'))).toBe(raw);
	});
});

test('a hash link keeps the chosen country, and the choice is kept in the URL', async ({ page }) => {
	await page.goto('/?country=276#map');
	await expect(page.getByTestId('selected-name')).toHaveText('Germany');
	await page.getByLabel('Choose a country').selectOption({ label: 'France' });
	await expect(page.getByTestId('selected-name')).toHaveText('France');
	await expect(page).toHaveURL(/[?&]country=250/);
	await page.locator('h1 sup a').first().click();
	await expect(page).toHaveURL(/#src-\d+$/);
	await expect(page.getByTestId('selected-name')).toHaveText('France');
	await page.goto('/companies');
	await page.goBack();
	await expect(page.getByTestId('selected-name')).toHaveText('France');
});
