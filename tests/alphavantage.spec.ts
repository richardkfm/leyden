import { expect, test } from '@playwright/test';

// This server reads tests/fixtures/alphavantage-cache.json, made-up figures in the Alpha Vantage cache format:
// FSLR has prices, market value and analysts; ENR has prices only; the other companies have no data.
const AV = `http://localhost:${Number(process.env.PW_PORT ?? 4173) + 3}`;

test('companies list shows provider data, "No data" rows and the capacity mock label', async ({ page }) => {
	await page.goto(AV + '/companies');
	await expect(page.getByTestId('mock-banner')).toContainText('Demo capacity data');
	await expect(page.getByTestId('mock-banner')).toContainText('Alpha Vantage');
	const list = page.getByTestId('watchlist');
	await expect(list.getByRole('link', { name: /First Solar/ })).toContainText('$');
	await expect(list.getByRole('link', { name: /Vestas/ }).getByTestId('no-data')).toHaveText('No data');
	await expect(page.getByTestId('source-note').first()).toContainText('market data from Alpha Vantage');
	// No 2030 projections from this provider, so that label is neither given nor defined as used.
	await expect(page.getByTestId('horizon-definition')).toContainText('The 2030 projection label is not used');
	await expect(list).not.toContainText('2030 ≥60%');
	await expect(page.getByText(/not advice/i).first()).toBeVisible();
});

test('a company with analysts shows the mean target without a range', async ({ page }) => {
	await page.goto(AV + '/companies/FSLR');
	await expect(page.getByTestId('targets')).toContainText('Mean $260');
	await expect(page.getByTestId('targets')).not.toContainText('Low');
	await expect(page.getByTestId('ratings')).toContainText('28 analysts');
	await expect(page.getByTestId('source-note').first()).toContainText('Weekly closing prices');
});

test('a company without a market value or analysts says so', async ({ page }) => {
	await page.goto(AV + '/companies/ENR');
	await expect(page.locator('.facts')).toContainText('No data');
	await expect(page.getByText('No analyst cover.')).toBeVisible();
});

test('a listing the provider does not cover shows "No data" and keeps the disclaimer', async ({ page }) => {
	await page.goto(AV + '/companies/VWS');
	await expect(page.getByTestId('no-data')).toContainText('No data');
	await expect(page.getByTestId('countries')).toBeVisible();
	await expect(page.getByTestId('disclaimer')).toBeVisible();
});
