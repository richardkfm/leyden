import { readFileSync } from 'node:fs';
import { expect, test, type Page, type Request } from '@playwright/test';

const USD_PER_EUR = Number(/^USD,([\d.]+),/m.exec(readFileSync(new URL('../data/fx.csv', import.meta.url), 'utf8'))![1]);
const DEMO_TOTAL_EUR = 15300;

const rows = (page: Page) => page.getByRole('list', { name: 'Your holdings' }).getByRole('listitem');
const total = (page: Page) => page.getByTestId('total');
const csv = (name: string, text: string) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
const importInput = (page: Page) => page.getByLabel(/Import a broker CSV/);

async function loadDemo(page: Page) {
	await page.getByRole('button', { name: 'Load demo portfolio' }).click();
	await expect(rows(page)).toHaveCount(7);
}

test.beforeEach(async ({ page }) => {
	await page.goto('/portfolio');
});

test('first visit starts empty with mock label, disclaimer and a demo button', async ({ page }) => {
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('How much of the power shift do you own?');
	await expect(page.getByTestId('lookthrough').getByTestId('mock-banner')).toContainText(
		'Demo market data: prices, analyst targets and company capacity are generated, not real. Look-through results are illustrative until a real data provider is configured.'
	);
	await expect(page.getByTestId('disclaimer')).toBeVisible();
	await expect(page.getByTestId('empty')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Load demo portfolio' })).toBeVisible();
	await expect(total(page)).toHaveText('€0');
	await expect(page.getByTestId('built-w')).toHaveText('0 W');
	await expect(page.getByTestId('benchmark-note')).toContainText(/11\.2 TW\[\d+\] shared by 8\.\d billion people\[\d+\] is about 1\.\d\d kW each/);
});

test('demo portfolio fills the look-through panels', async ({ page }) => {
	await loadDemo(page);
	await expect(total(page)).toHaveText('€15,300');
	await expect(page.getByTestId('transition-share')).toHaveText('61%');
	await expect(page.getByTestId('built-w')).toHaveText(/^\d[\d.]* (W|kW|MW)$/);
	await expect(page.getByTestId('pipeline-w')).toHaveText(/^\d[\d.]* (W|kW|MW)$/);
	await expect(page.getByTestId('storage-wh')).toHaveText(/^\d[\d.]* (Wh|kWh|MWh)$/);
	await expect(page.getByTestId('benchmark-pct')).toHaveText(/^\d+% of 1\.\d\d kW$/);
	await expect(page.getByTestId('horizon').getByRole('img')).toHaveAttribute('aria-label', /Not in Leyden’s list 39%/);
	await expect(page.getByTestId('regions').getByRole('listitem')).toHaveCount(5);
	await expect(rows(page).last()).toContainText('World equity ETF');
	await expect(rows(page).last()).toContainText(/Not in Leyden's list: counted as 0 W|Not in list: 0 W/);
});

test('add, edit and remove holdings', async ({ page }) => {
	await page.getByLabel('Add a stock or fund').selectOption('FLNC');
	await page.getByLabel('Amount, €').fill('500');
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(rows(page)).toHaveCount(1);
	await expect(rows(page).first()).toContainText('Fluence Energy');
	await expect(total(page)).toHaveText('€500');

	// Adding the same company again adds to it.
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(rows(page)).toHaveCount(1);
	await expect(total(page)).toHaveText('€1,000');

	await page.getByLabel('Add a stock or fund').selectOption('OTHER');
	await page.getByLabel('Name (optional)').fill('Savings account');
	await page.getByLabel('Amount, €').fill('1000');
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(rows(page)).toHaveCount(2);
	await expect(page.getByTestId('transition-share')).toHaveText('50%');

	const amount = page.getByLabel('Amount in euros for Fluence Energy');
	await amount.fill('3000');
	await amount.press('Enter');
	await amount.blur();
	await expect(total(page)).toHaveText('€4,000');

	await page.getByRole('button', { name: 'Remove Savings account' }).click();
	await expect(rows(page)).toHaveCount(1);
	await expect(total(page)).toHaveText('€3,000');

	await page.getByLabel('Amount, €').fill('0');
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(page.getByRole('alert')).toHaveText('The smallest amount is €0.01. Nothing was added.');
});

test('a row warning in the old currency is cleared by a currency switch', async ({ page }) => {
	await loadDemo(page);
	const field = page.getByLabel('Amount in euros for NextEra Energy');
	await field.fill('2000000000');
	await field.press('Enter');
	await expect(page.getByText('Amounts are capped at €1,000,000,000 per holding.')).toBeVisible();
	await page.getByRole('group', { name: 'Currency' }).getByRole('button', { name: 'USD' }).click();
	await expect(page.getByText(/Amounts are capped at/)).toHaveCount(0);
});

test('currency switch converts amounts with the ECB rate', async ({ page }) => {
	await loadDemo(page);
	await page.getByRole('group', { name: 'Currency' }).getByRole('button', { name: 'USD' }).click();
	await expect(page.getByRole('button', { name: 'USD' })).toHaveAttribute('aria-pressed', 'true');
	const usd = Math.round(DEMO_TOTAL_EUR * USD_PER_EUR).toLocaleString('en-US');
	await expect(total(page)).toHaveText('$' + usd);
	await expect(page.getByLabel('Amount in dollars for NextEra Energy')).toHaveValue(String(Math.round(2000 * USD_PER_EUR * 100) / 100));
	await expect(page.getByLabel('Amount, $')).toBeVisible();

	await page.getByRole('button', { name: 'EUR' }).click();
	await expect(total(page)).toHaveText('€15,300');
});

test('broker CSV import: a good file', async ({ page }) => {
	await importInput(page).setInputFiles(csv('broker.csv', 'Ticker;Amount\nVWS;1.500,00\n"NextEra Energy";2.000\n'));
	await expect(page.getByTestId('import-msg')).toHaveText('Imported 2 holdings: 2 recognised.');
	await expect(rows(page)).toHaveCount(2);
	await expect(total(page)).toHaveText('€3,500');
	await expect(page.getByTestId('transition-share')).toHaveText('100%');
});

test('broker CSV import: unknown names become holdings outside the transition', async ({ page }) => {
	await importInput(page).setInputFiles(csv('broker.csv', 'Name,Value\n"Apple Inc","$1,000.00"\nVestas Wind Systems,"1,000.00"\nTotal,"2,000.00"\n'));
	await expect(page.getByTestId('import-msg')).toHaveText(
		"Imported 2 holdings: 1 recognised, 1 not in Leyden's list and counted as 0 W. Converted at ECB reference rates: 1 row from USD. Left out: 1 total line."
	);
	await expect(rows(page).first()).toContainText('Apple Inc');
	await expect(rows(page).first()).not.toContainText('not recognised');
	await expect(rows(page).first()).toContainText(/Not in Leyden's list: counted as 0 W|Not in list: 0 W/);
	await expect(page.getByTestId('not-in-list-note')).toContainText("Only the companies and funds in Leyden's list are looked through.");
	// $1,000 at 1.0827 USD per euro is €923.62, so Vestas' €1,000 is 52% of the whole.
	await expect(page.getByTestId('transition-share')).toHaveText('52%');
});

test('broker CSV import: a garbage file changes nothing', async ({ page }) => {
	await loadDemo(page);
	await importInput(page).setInputFiles({ name: 'photo.csv', mimeType: 'text/csv', buffer: Buffer.from([0, 1, 2, 255, 254, 10, 104, 105]) });
	await expect(page.getByTestId('import-msg')).toContainText('No rows with a name and an amount above zero were found. Nothing was changed.');
	await expect(rows(page)).toHaveCount(7);
});

test('target steppers move in steps of 5 and check the sum', async ({ page }) => {
	const sum = page.getByTestId('target-sum');
	await expect(sum).toHaveText('Targets add up to 100%');
	await page.getByRole('button', { name: 'Raise Solar target' }).click();
	await expect(page.getByTestId('target-sol')).toContainText('30%');
	await expect(sum).toHaveText('Targets add up to 105%. Adjust to 100%');
	await page.getByRole('button', { name: 'Lower Wind target' }).click();
	await expect(page.getByTestId('target-win')).toContainText('15%');
	await expect(sum).toHaveText('Targets add up to 100%');

	await loadDemo(page);
	// Amounts are by area, never by stock.
	await expect(page.getByTestId('target-grid')).toContainText(/pts under, €[\d,]+ below your own target/);
	await expect(page.getByTestId('targetmix')).not.toContainText(/ short|more than target/);
	await expect(page.getByTestId('by-area')).toBeVisible();
});

test('portfolio and targets survive a reload', async ({ page }) => {
	await loadDemo(page);
	await page.getByRole('button', { name: 'Remove Vestas' }).click();
	await page.getByRole('button', { name: 'USD' }).click();
	await page.getByRole('button', { name: 'Raise Grid target' }).click();
	await expect(rows(page)).toHaveCount(6);
	await page.reload();
	await expect(rows(page)).toHaveCount(6);
	await expect(page.getByRole('button', { name: 'USD' })).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByTestId('target-grid')).toContainText('20%');
	await expect(page.getByRole('button', { name: 'Remove Vestas' })).toHaveCount(0);
});

test('no request carries portfolio data', async ({ page }) => {
	const requests: Request[] = [];
	page.on('request', (r) => requests.push(r));

	await loadDemo(page);
	await page.getByLabel('Amount in euros for NextEra Energy').fill('4321');
	await page.getByLabel('Amount in euros for NextEra Energy').blur();
	await page.getByLabel('Add a stock or fund').selectOption('FLNC');
	await page.getByLabel('Amount, €').fill('777');
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'USD' }).click();
	await page.getByRole('button', { name: 'Raise Solar target' }).click();
	await importInput(page).setInputFiles(csv('broker.csv', 'SecretCo;9876\nVWS;1234'));
	await expect(rows(page)).toHaveCount(2);
	await page.reload();
	await expect(rows(page)).toHaveCount(2);

	const secrets = ['4321', '777', '9876', '1234', 'SecretCo', 'NEE', 'VWS', 'FLNC', 'ICLN', 'leyden-portfolio'];
	expect(requests.length).toBeGreaterThan(0);
	for (const r of requests) {
		const body = r.postData() ?? '';
		expect(r.method(), r.url()).toBe('GET');
		expect(body).toBe('');
		for (const s of secrets) expect(decodeURIComponent(new URL(r.url()).pathname + new URL(r.url()).search), r.url()).not.toContain(s);
		const headers = await r.allHeaders();
		for (const s of ['4321', '9876', 'SecretCo']) expect(JSON.stringify(headers)).not.toContain(s);
	}
});

test('no horizontal overflow at 390 px', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await loadDemo(page);
	await page.getByLabel('Add a stock or fund').selectOption('OTHER');
	const width = await page.evaluate(() => document.documentElement.scrollWidth);
	expect(width).toBeLessThanOrEqual(390);
});

test('the add message in the old currency is cleared by a currency switch', async ({ page }) => {
	await page.getByLabel('Add a stock or fund').selectOption('FLNC');
	await page.getByLabel('Amount, €').fill('999999999999');
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(page.getByTestId('add-msg')).toContainText('capped at €1,000,000,000');
	await page.getByRole('group', { name: 'Currency' }).getByRole('button', { name: 'USD' }).click();
	await expect(page.getByTestId('add-msg')).toHaveCount(0);
});
