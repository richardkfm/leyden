import { expect, test } from '@playwright/test';

test.describe('home page country parameter', () => {
	for (const bad of ['toString', '__proto__', 'valueOf', 'constructor', 'hasOwnProperty']) {
		test(`?country=${bad} falls back to the default country`, async ({ page }) => {
			const res = await page.goto(`/?country=${bad}`);
			expect(res?.status()).toBe(200);
			await expect(page.getByTestId('selected-name')).toHaveText('China');
		});
	}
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
