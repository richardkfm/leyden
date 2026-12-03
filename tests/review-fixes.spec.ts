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
