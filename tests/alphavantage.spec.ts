import { expect, test } from '@playwright/test';
import { capacity } from '../src/lib/format.ts';
import { companyFigure, fundListedShare, plain } from './data.ts';

// This server reads tests/fixtures/alphavantage-cache.json, made-up prices in the Alpha Vantage cache format:
// FSLR has prices, market value and analysts; BEP has prices and a market value; ENR has prices only; GEV has prices and
// an overview too old to use; the other listings have no prices. The config moves the dates to today.
// tests/fixtures/price-files holds a made-up iShares file with a price for ORSTED.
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
	await expect(facts).toContainText(plain(capacity(companyFigure('FSLR', 'shipped_gw_per_year'))));
	await expect(facts).toContainText(plain(capacity(companyFigure('FSLR', 'pipeline_gw'))));
	await expect(page.getByTestId('capacity-source')).toContainText('solar modules sold in 2025');
	await expect(page.getByTestId('capacity-source').getByRole('link', { name: /First Solar/ })).toBeVisible();
	await expect(page.getByTestId('targets')).toContainText('Mean $260');
	await expect(page.getByTestId('targets')).not.toContainText('Low');
	await expect(page.getByTestId('ratings')).toContainText('28 analysts');
	// Market value and targets carry their date, which can differ from the price's (I4-4).
	await expect(page.getByTestId('market-value-asof')).toHaveText(/^as of \d{1,2} \w+ \d{4}$/);
	await expect(page.getByTestId('targets-asof')).toHaveText(/^Ratings and targets as of \d{1,2} \w+ \d{4}; price as of \d{1,2} \w+ \d{4}\.$/);
	await expect(page.getByTestId('source-note').first()).toContainText('Weekly closing prices');
});

test('a market value too old to use is "No data" with the reason, and its holding adds no watts (I4-4)', async ({ page }) => {
	await page.goto(AV + '/companies/GEV');
	await expect(page.getByTestId('market-value')).toContainText('No data');
	await expect(page.getByTestId('market-value-asof')).toHaveText(/^market data too old: from \d{1,2} \w+ \d{4}, more than 60 days ago$/);
	await expect(page.getByTestId('analysts-too-old')).toBeVisible();
	await expect(page.getByTestId('ratings')).toHaveCount(0);
	await page.goto(AV + '/portfolio');
	const file = { name: 'b.csv', mimeType: 'text/csv', buffer: Buffer.from('Ticker;Amount\nGEV;1000\nBEP;1000\n') };
	await page.getByLabel(/Import a broker CSV/).setInputFiles(file);
	const row = page.getByRole('list', { name: 'Your holdings' }).getByRole('listitem').filter({ hasText: 'GE Vernova' });
	await expect(row.getByTestId('holding-watts')).toHaveText('0 W: market data too old: the market value is more than 60 days old');
	// Only Brookfield's market value is used, so the range is one day.
	await expect(page.getByTestId('market-value-dates')).toHaveText(/^Market values as of \d{1,2} \w+ \d{4}\.$/);
});

test('a company without sourced figures says "No data" for each', async ({ page }) => {
	await page.goto(AV + '/companies/ENR');
	await expect(page.locator('.facts')).toContainText('Market value');
	await expect(page.locator('.facts')).toContainText('No data');
	await expect(page.getByTestId('capacity-source')).toContainText('No sourced capacity figures');
	await expect(page.getByText('No analyst figures from Alpha Vantage.')).toBeVisible();
});

test('a listing without prices still shows its sourced capacity and the disclaimer', async ({ page }) => {
	await page.goto(AV + '/companies/VWS');
	await expect(page.getByTestId('no-data')).toContainText('No price data');
	await expect(page.locator('.facts')).toContainText(plain(capacity(companyFigure('VWS', 'shipped_gw_per_year'))));
	await expect(page.getByTestId('countries')).toBeVisible();
	await expect(page.getByTestId('disclaimer')).toBeVisible();
});

test("a company figure shows the basis its report states, and a consolidated one says it includes partners' shares", async ({ page }) => {
	await page.goto(AV + '/companies/RWE');
	await expect(page.getByTestId('capacity-basis').first()).toHaveText('(pro rata)');
	await page.goto(AV + '/companies/BEP');
	await expect(page.getByTestId('capacity-basis')).toHaveText("(consolidated, includes partners' shares)");
	await expect(page.locator('.facts')).toContainText(plain(capacity(companyFigure('BEP', 'owned_gw'))));
	// Only the first consolidated figure says what consolidated means.
	await page.goto(AV + '/companies/EDPR');
	await expect(page.getByTestId('capacity-basis')).toHaveText(["(consolidated, includes partners' shares)", '(consolidated)']);
	await page.goto(AV + '/companies/FSLR');
	await expect(page.getByTestId('capacity-basis')).toHaveCount(0);
});

test('a fund shows its issuer holdings with date and source', async ({ page }) => {
	await page.goto(AV + '/companies/ICLN');
	await expect(page.getByTestId('fund-holdings')).toContainText('First Solar');
	await expect(page.getByTestId('fund-holdings')).toContainText('7%');
	await expect(page.getByText('By area, holdings Leyden lists')).toBeVisible();
	await expect(page.getByTestId('fund-source')).toContainText('Holdings as of');
	await expect(page.getByTestId('fund-source').getByRole('link', { name: /BlackRock/ })).toBeVisible();
});

test('portfolio: listings without market data stay in the transition, with the reason they add no watts', async ({ page }) => {
	await page.goto(AV + '/portfolio');
	const file = { name: 'b.csv', mimeType: 'text/csv', buffer: Buffer.from('Ticker;Amount\nVWS;1000\nFSLR;1000\nENR;1000\nNEE;1000\n') };
	await page.getByLabel(/Import a broker CSV/).setInputFiles(file);
	const row = (name: string) => page.getByRole('list', { name: 'Your holdings' }).getByRole('listitem').filter({ hasText: name });
	await expect(row('Vestas').getByTestId('holding-watts')).toHaveText('0 W: the market data provider does not cover Copenhagen listings');
	await expect(row('Vestas').getByTestId('holding-badge')).toHaveText(/In Leyden's list, no market data|No market data/);
	// Its market value is shares issued times the price; Leyden has no sourced figure for what it makes.
	await expect(row('Siemens Energy').getByTestId('holding-watts')).toHaveText('0 W: no sourced capacity figure');
	await expect(row('NextEra').getByTestId('holding-watts')).toHaveText('0 W: no market data from the market data provider yet');
	await expect(row('First Solar').getByTestId('holding-watts')).toHaveText(/shipped a year/);
	await expect(page.getByTestId('transition-share')).toHaveText('100%');
	await expect(page.getByTestId('mock-note')).toHaveCount(0);
	await expect(page.getByTestId('no-market-value')).toContainText('2 holdings (€2,000) have no market value');
	await expect(page.getByTestId('no-market-value')).toContainText('1 (€1,000) is on an exchange the provider does not cover (Copenhagen), 1 may get one later');
	// First Solar is a maker: its shipments are shown apart and never counted as owned.
	await expect(page.getByTestId('owned-w')).toHaveText('0 W');
	await expect(page.getByTestId('shipped-w')).not.toHaveText('0 W a year');
	await expect(page.getByTestId('horizon').getByRole('img')).toHaveAttribute('aria-label', /Not in Leyden's list 0%/);
});

test("portfolio: a fund without market data keeps its issuer's area mix and regions, and the rest is not classified by area (B4-1)", async ({ page }) => {
	await page.goto(AV + '/portfolio');
	const file = { name: 'b.csv', mimeType: 'text/csv', buffer: Buffer.from('Ticker;Amount\nICLN;10000\n') };
	await page.getByLabel(/Import a broker CSV/).setInputFiles(file);
	const row = page.getByRole('list', { name: 'Your holdings' }).getByRole('listitem').filter({ hasText: 'iShares Global Clean Energy' });
	await expect(row.getByTestId('holding-watts')).toHaveText('0 W: no market data from the market data provider yet');
	await expect(page.getByTestId('target-unclassified')).toContainText(`${Math.round((1 - fundListedShare('ICLN')) * 100)}% of what you hold on Leyden's list is in fund holdings Leyden does not list`);
	await expect(page.getByTestId('target-sol')).not.toContainText('Now 0%');
	await expect(page.getByTestId('region-unsplit')).not.toContainText('100%');
});

test('portfolio: a pipeline or storage sum without any market value is "No data", and a partial one says how many it comes from (I4-5)', async ({ page }) => {
	await page.goto(AV + '/portfolio');
	const file = { name: 'b.csv', mimeType: 'text/csv', buffer: Buffer.from('Ticker;Amount\nFLNC;1000\nFSLR;1000\nNEE;1000\n') };
	await page.getByLabel(/Import a broker CSV/).setInputFiles(file);
	await expect(page.getByTestId('storage-wh')).toHaveText('No data');
	await expect(page.getByTestId('storage-note')).toHaveText('1 holding with a storage figure has no market value.');
	await expect(page.getByTestId('pipeline-w')).not.toHaveText('No data');
	await expect(page.getByTestId('pipeline-note')).toHaveText('From 1 of 2 holdings with a pipeline figure; the rest have no market value.');
	await page.getByRole('button', { name: /Remove NextEra/ }).click();
	await expect(page.getByTestId('pipeline-note')).toHaveCount(0);
});

test('portfolio: owned watts from consolidated figures are named under the headline and tagged on the line', async ({ page }) => {
	await page.goto(AV + '/portfolio');
	const file = { name: 'b.csv', mimeType: 'text/csv', buffer: Buffer.from('Ticker;Amount\nBEP;1000\nFSLR;1000\n') };
	await page.getByLabel(/Import a broker CSV/).setInputFiles(file);
	const row = page.getByRole('list', { name: 'Your holdings' }).getByRole('listitem').filter({ hasText: 'Brookfield' });
	await expect(row.getByTestId('holding-watts')).toContainText("owned (consolidated, includes partners' shares)");
	// All of the owned watts come from Brookfield's consolidated figure.
	await expect(page.getByTestId('owned-w')).not.toHaveText('0 W');
	const owned = (await page.getByTestId('owned-w').textContent()) ?? '';
	await expect(page.getByTestId('owned-consolidated')).toHaveText(`Of which ${owned} from consolidated figures, which include partners' shares.`);
	await page.getByRole('button', { name: /Remove Brookfield/ }).click();
	await expect(page.getByTestId('owned-consolidated')).toHaveCount(0);
});

test('a listing on an exchange the provider does not cover takes its price from a price file, and its value from the shares issued', async ({ page }) => {
	await page.goto(AV + '/companies/ORSTED');
	// USD 20.00 at 7.00 kroner a dollar.
	await expect(page.getByTestId('file-price')).toContainText('140');
	await expect(page.getByRole('group', { name: 'Price range' })).toHaveCount(0);
	await expect(page.getByTestId('source-note').first()).toContainText('There is no price history from Alpha Vantage. Source: market data from iShares holdings files');
	await expect(page.getByTestId('market-value')).not.toContainText('No data');
	await expect(page.getByTestId('market-value-shares')).toContainText(/Market value: [\d,]+.million shares issued on \d{1,2} \w+ \d{4}\[\d+\] times the share price on/);
	await expect(page.getByTestId('disclaimer')).toBeVisible();
	await page.goto(AV + '/companies');
	const row = page.getByTestId('watchlist').getByRole('link', { name: /Ørsted/ });
	await expect(row).toContainText('140');
	await expect(row).not.toContainText('in one year');
	await expect(page.getByText('Prices without a line come from iShares holdings files.')).toBeVisible();
	// The made-up file also has a 1211 traded in riyals: not BYD.
	await expect(page.getByTestId('watchlist').getByRole('link', { name: /BYD/ }).getByTestId('no-data')).toBeVisible();
});

test('portfolio: a holding imported by ISIN alone adds watts through a price file', async ({ page }) => {
	await page.goto(AV + '/portfolio');
	const file = { name: 'b.csv', mimeType: 'text/csv', buffer: Buffer.from('ISIN;Wert in EUR\nDK0060094928;1000\n') };
	await page.getByLabel(/Import a broker CSV/).setInputFiles(file);
	const row = page.getByRole('list', { name: 'Your holdings' }).getByRole('listitem').filter({ hasText: 'Ørsted' });
	await expect(row.getByTestId('holding-watts')).toContainText('owned (consolidated');
	await expect(page.getByTestId('no-market-value')).toHaveCount(0);
});
