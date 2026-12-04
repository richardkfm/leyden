import { expect, test } from '@playwright/test';

// This server reads tests/fixtures/alphavantage-cache.json, made-up prices in the Alpha Vantage cache format:
// FSLR has prices, market value and analysts; ENR has prices only; the other listings have no prices.
// Capacity and fund holdings come from the committed, sourced CSVs in data/.
const AV = `http://localhost:${Number(process.env.PW_PORT ?? 4173) + 3}`;

test('companies list shows provider data and "No data" rows, without a mock banner', async ({ page }) => {
	await page.goto(AV + '/companies');
	await expect(page.getByTestId('mock-banner')).toHaveCount(0);
	const list = page.getByTestId('watchlist');
	await expect(list.getByRole('link', { name: /First Solar/ })).toContainText('$');
	await expect(list.getByRole('link', { name: /Vestas/ }).getByTestId('no-data')).toHaveText('No data');
	await expect(page.getByTestId('source-note').first()).toContainText('market data from Alpha Vantage');
	await expect(page.getByTestId('source-note').first()).toContainText('First Solar');
	// No 2030 projections from this provider, so that label is neither given nor defined as used.
	await expect(page.getByTestId('horizon-definition')).toContainText('The 2030 projection label is not used');
	await expect(list).not.toContainText('2030 ≥60%');
	await expect(page.getByTestId('disclaimer')).toBeVisible();
});

test('a company shows sourced capacity with its report, and the mean target without a range', async ({ page }) => {
	await page.goto(AV + '/companies/FSLR');
	const facts = page.locator('.facts');
	await expect(facts).toContainText('Shipped a year');
	await expect(facts).toContainText('17.5 GW');
	await expect(facts).toContainText('50.1 GW');
	await expect(page.getByTestId('capacity-source')).toContainText('solar modules sold in 2025');
	await expect(page.getByTestId('capacity-source').getByRole('link', { name: /First Solar/ })).toBeVisible();
	await expect(page.getByTestId('targets')).toContainText('Mean $260');
	await expect(page.getByTestId('targets')).not.toContainText('Low');
	await expect(page.getByTestId('ratings')).toContainText('28 analysts');
	await expect(page.getByTestId('source-note').first()).toContainText('Weekly closing prices');
});

test('a company without sourced figures says "No data" for each', async ({ page }) => {
	await page.goto(AV + '/companies/ENR');
	await expect(page.locator('.facts')).toContainText('Market value');
	await expect(page.locator('.facts')).toContainText('No data');
	await expect(page.getByTestId('capacity-source')).toContainText('No sourced capacity figures');
	await expect(page.getByText('No analyst cover.')).toBeVisible();
});

test('a listing without prices still shows its sourced capacity and the disclaimer', async ({ page }) => {
	await page.goto(AV + '/companies/VWS');
	await expect(page.getByTestId('no-data')).toContainText('No price data');
	await expect(page.locator('.facts')).toContainText('14.5 GW');
	await expect(page.getByTestId('countries')).toBeVisible();
	await expect(page.getByTestId('disclaimer')).toBeVisible();
});

test('a fund shows its issuer holdings with date and source', async ({ page }) => {
	await page.goto(AV + '/companies/ICLN');
	await expect(page.getByTestId('fund-holdings')).toContainText('First Solar');
	await expect(page.getByTestId('fund-holdings')).toContainText('7%');
	await expect(page.getByText('By area, holdings Leyden lists')).toBeVisible();
	await expect(page.getByTestId('fund-source')).toContainText('Holdings as of');
	await expect(page.getByTestId('fund-source').getByRole('link', { name: /BlackRock/ })).toBeVisible();
});
