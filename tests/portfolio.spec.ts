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
	// An empty state in place of the zero figures, and no empty projections bar.
	await expect(page.getByTestId('lookthrough-empty')).toContainText('Add a holding or load the demo portfolio');
	await expect(page.getByTestId('owned-w')).toHaveCount(0);
	await expect(total(page)).toHaveCount(0);
	await expect(page.getByTestId('horizon')).toHaveCount(0);
	await loadDemo(page);
	await expect(page.getByTestId('benchmark-note')).toContainText(/11\.2\sTW\[\d+\] shared by 8\.\d\sbillion people\[\d+\] is about 1\.\d\d\skW each/);
});

test('demo portfolio fills the look-through panels', async ({ page }) => {
	await loadDemo(page);
	await expect(total(page)).toHaveText('€15,300');
	await expect(page.getByTestId('transition-share')).toHaveText('61%');
	await expect(page.getByTestId('owned-w')).toHaveText(/^\d[\d.]*\s(W|kW|MW)$/);
	// Amounts are fixed, so the headline moves against prices; the panel says so (I4-1).
	await expect(page.getByTestId('amounts-as-entered')).toContainText('do not follow share prices');
	// The day of the market values used, and that they are mock (I4-4).
	await expect(page.getByTestId('market-value-dates')).toHaveText(/^Market values as of \d{1,2} \w+ \d{4}, mock data\.$/);
	await expect(page.getByTestId('shipped-w')).toHaveText(/^\d[\d.]*\s(W|kW|MW) a year$/);
	await expect(page.getByTestId('pipeline-w')).toHaveText(/^\d[\d.]*\s(W|kW|MW)$/);
	await expect(page.getByTestId('storage-wh')).toHaveText(/^\d[\d.]*\s(Wh|kWh|MWh)$/);
	await expect(page.getByTestId('benchmark-pct')).toHaveText(/^\d+% of 1\.\d\d\skW$/);
	await expect(page.getByTestId('horizon').getByRole('img')).toHaveAttribute('aria-label', /Not in Leyden's list 39%/);
	await expect(page.getByTestId('regions').getByRole('listitem')).toHaveCount(6);
	await expect(page.getByTestId('region-unsplit')).toContainText('Not split by country');
	await expect(page.getByTestId('regions-method')).toContainText('split by the countries the report names');
	await expect(rows(page).last()).toContainText('World equity ETF');
	await expect(rows(page).last()).toContainText(/Not in Leyden's list: counted as 0 W|Not in list: 0 W/);
});

test('each holding says what it adds, owned and shipped apart, or why it adds nothing', async ({ page }) => {
	await loadDemo(page);
	const watts = (name: string) => rows(page).filter({ hasText: name }).getByTestId('holding-watts');
	await expect(watts('NextEra Energy')).toHaveText(/^\d[\d.]*\s(W|kW) owned/);
	await expect(watts('LONGi')).toHaveText(/^\d[\d.]*\s(W|kW) shipped a year/);
	await expect(watts('World equity ETF')).toHaveCount(0);
	await expect(rows(page).filter({ hasText: 'World equity ETF' })).toContainText(/Not in Leyden's list: counted as 0 W|Not in list: 0 W/);
});

test('add, edit and remove holdings', async ({ page }) => {
	await page.getByLabel('Add a stock or fund').selectOption('FLNC');
	await page.getByLabel('Amount, €').fill('500');
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(rows(page)).toHaveCount(1);
	await expect(rows(page).first()).toContainText('Fluence Energy');
	await expect(total(page)).toHaveText('€500');
	await expect(page.getByTestId('add-done')).toHaveText('Added Fluence Energy, €500.');

	// Adding the same company again adds to it, and says so; Enter in the amount field submits.
	await page.getByLabel('Amount, €').press('Enter');
	await expect(rows(page)).toHaveCount(1);
	await expect(total(page)).toHaveText('€1,000');
	await expect(page.getByTestId('add-done')).toHaveText('Added €500 to Fluence Energy (now €1,000).');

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
	await expect(page.getByTestId('undo-status')).toContainText('Removed Savings account (€1,000).');
	// The message about the last add no longer applies once the list changed.
	await expect(page.getByTestId('add-done')).toHaveText('');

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
	const nee = Math.round(2000 * USD_PER_EUR * 100) / 100;
	await expect(page.getByLabel('Amount in dollars for NextEra Energy')).toHaveValue(Number.isInteger(nee) ? String(nee) : nee.toFixed(2));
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

test('the add form starts on no company, lists names in order and needs a choice', async ({ page }) => {
	const select = page.getByLabel('Add a stock or fund');
	await expect(select).toHaveValue('');
	const names = await page.locator('optgroup[label="Companies"] option').allTextContents();
	expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(page.getByTestId('add-msg')).toHaveText('Choose a stock or fund first. Nothing was added.');
	await expect(page.getByTestId('empty')).toBeVisible();
});

test('removing has an undo and keeps focus on the list', async ({ page }) => {
	await loadDemo(page);
	await page.getByRole('button', { name: 'Remove Vestas' }).click();
	await expect(rows(page)).toHaveCount(6);
	// Focus moves to the next holding's remove button, not the one that now names another holding.
	await expect(page.getByRole('button', { name: 'Remove Ørsted' })).toBeFocused();
	await page.getByTestId('undo-status').getByRole('button', { name: 'Undo' }).click();
	await expect(rows(page)).toHaveCount(7);
	await expect(page.getByRole('button', { name: 'Remove Vestas' })).toBeVisible();
});

test('"Remove all" empties the list in one press, with Undo (U4-4)', async ({ page }) => {
	await loadDemo(page);
	const all = page.getByRole('button', { name: 'Remove all' });
	expect((await all.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await all.click();
	await expect(rows(page)).toHaveCount(0);
	await expect(page.getByTestId('empty')).toBeVisible();
	const line = page.getByTestId('undo-status').locator('p');
	await expect(line).toContainText('Removed all 7 holdings.');
	await expect(line).toBeFocused();
	await page.getByTestId('undo-status').getByRole('button', { name: 'Undo' }).click();
	await expect(rows(page)).toHaveCount(7);
	await expect(total(page)).toHaveText('€15,300');
});

test('removing the last holding moves focus to the add form', async ({ page }) => {
	await page.getByLabel('Add a stock or fund').selectOption('FLNC');
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	// One holding: its own remove button is enough.
	await expect(page.getByRole('button', { name: 'Remove all' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Remove Fluence Energy' }).click();
	await expect(page.getByLabel('Add a stock or fund')).toBeFocused();
});

test('importing onto a list asks to replace or add, and can be undone', async ({ page }) => {
	await loadDemo(page);
	const file = csv('broker.csv', 'Ticker;Amount\nFLNC;100\nNEE;50\n');
	await importInput(page).setInputFiles(file);
	const choice = page.getByTestId('import-choice');
	await expect(choice).toContainText('Replace your 7 holdings with the 2 holdings in this file');
	// Focus goes to the question, so Enter does not replace the list; Replace is not styled as the default.
	await expect(choice.getByText(/^Replace your 7 holdings/)).toBeFocused();
	await expect(choice.getByRole('button', { name: 'Replace' })).not.toHaveClass(/dark/);
	await expect(rows(page)).toHaveCount(7);
	await choice.getByRole('button', { name: 'Cancel' }).click();
	await expect(page.getByTestId('import-msg')).toHaveText('Import cancelled. Your list was not changed.');
	await expect(page.getByTestId('import-msg')).toBeFocused();
	await expect(rows(page)).toHaveCount(7);

	await importInput(page).setInputFiles(file);
	await page.getByTestId('import-choice').getByRole('button', { name: 'Add to them' }).click();
	await expect(rows(page)).toHaveCount(8);
	await expect(total(page)).toHaveText('€15,450');
	await page.getByTestId('undo-status').getByRole('button', { name: 'Undo' }).click();
	await expect(total(page)).toHaveText('€15,300');

	await importInput(page).setInputFiles(file);
	await page.getByTestId('import-choice').getByRole('button', { name: 'Replace' }).click();
	await expect(rows(page)).toHaveCount(2);
	await expect(page.getByTestId('undo-status')).toContainText('Replaced your 7 holdings with the 2 holdings from the file.');
	await page.getByTestId('undo-status').getByRole('button', { name: 'Undo' }).click();
	await expect(rows(page)).toHaveCount(7);
	await expect(page.getByTestId('undo-status').getByText('Undone: your list is back as it was.')).toBeFocused();
});

test('broker CSV import: a garbage file changes nothing', async ({ page }) => {
	await loadDemo(page);
	await importInput(page).setInputFiles({ name: 'photo.csv', mimeType: 'text/csv', buffer: Buffer.from([0, 1, 2, 255, 254, 10, 104, 105]) });
	await expect(page.getByTestId('import-msg')).toHaveText('This does not look like a CSV file. Export your positions from your broker as CSV, not as Excel or PDF. Nothing was changed.');
	await expect(rows(page)).toHaveCount(7);
});

test('a stored copy with the same ticker twice shows one holding with both amounts (B4-3)', async ({ page }) => {
	await page.evaluate(() =>
		localStorage.setItem('leyden-portfolio', JSON.stringify({ v: 2, currency: 'EUR', holdings: [{ ticker: 'NEE', amount: 1000 }, { ticker: 'NEE', amount: 500 }], targets: null }))
	);
	await page.reload();
	await expect(rows(page)).toHaveCount(1);
	await expect(rows(page).getByRole('textbox')).toHaveValue('1500');
	await expect(total(page)).toHaveText('€1,500');
});

test('the target mix starts on neutral values with no gap to them', async ({ page }) => {
	await loadDemo(page);
	const mix = page.getByTestId('targetmix');
	await expect(page.getByTestId('target-sum')).toHaveText('Starting values, not a recommendation');
	await expect(page.getByTestId('target-sol')).toContainText('20%');
	await expect(mix).not.toContainText(/percentage points|above your own target|below your own target|€/);
});

test('target steppers move in steps of 5 and check the sum', async ({ page }) => {
	const sum = page.getByTestId('target-sum');
	await page.getByRole('button', { name: 'Raise Solar target' }).click();
	await expect(page.getByTestId('target-sol')).toContainText('25%');
	await expect(sum).toHaveText('Targets add up to 105%. Adjust to 100%');
	await page.getByRole('button', { name: 'Lower Wind target' }).click();
	await expect(page.getByTestId('target-win')).toContainText('15%');
	await expect(sum).toHaveText('Targets add up to 100%');

	await loadDemo(page);
	// Once the user has set targets, amounts compare with them: by area, never by stock.
	await expect(page.getByTestId('target-grid')).toContainText(/percentage points under, €[\d,]+ below your own target/);
	await expect(page.getByTestId('targetmix')).not.toContainText(/ short|more than target/);
	await expect(page.getByTestId('by-area')).toBeVisible();
	await page.getByTestId('targets-reset').click();
	await expect(sum).toHaveText('Starting values, not a recommendation');
	await expect(page.getByTestId('target-grid')).not.toContainText('below');
});

test('gaps and amounts show only once the own targets add up to 100% (U4-2)', async ({ page }) => {
	await loadDemo(page);
	const mix = page.getByTestId('targetmix');
	await page.getByRole('button', { name: 'Raise Solar target' }).click();
	await expect(page.getByTestId('target-sum')).toHaveText('Targets add up to 105%. Adjust to 100%');
	await expect(page.getByTestId('targets-not-100')).toHaveText('Set targets that add up to 100% to see how far your mix is from them.');
	await expect(page.getByTestId('target-win').locator('.delta')).toHaveText(/^Now \d+%$/);
	await expect(mix).not.toContainText(/percentage points|above your own target|below your own target|€/);
	await page.getByRole('button', { name: 'Lower Wind target' }).click();
	await expect(page.getByTestId('targets-not-100')).toHaveCount(0);
	await expect(mix).toContainText(/(above|below) your own target/);
	// Over and under in the same neutral colour; the words carry the direction (D4-10).
	const colour = (sel: string) => mix.locator(sel).first().evaluate((e) => getComputedStyle(e).color);
	expect(await colour('.delta.over')).toBe(await colour('.delta.under'));
});

test('target steppers keep focus at 0% and 100%, and going back to starting values moves focus to the heading (U4-7)', async ({ page }) => {
	const lower = page.getByRole('button', { name: 'Lower Grid target' });
	const grid = page.getByTestId('target-grid').locator('.t');
	await lower.focus();
	for (let i = 0; i < 4; i++) await page.keyboard.press('Enter');
	await expect(grid).toHaveText(/target\s*0%$/);
	await expect(lower).toBeFocused();
	await expect(lower).toHaveAttribute('aria-disabled', 'true');
	await page.keyboard.press('Enter');
	await expect(grid).toHaveText(/target\s*0%$/);
	const raise = page.getByRole('button', { name: 'Raise Solar target' });
	await raise.focus();
	for (let i = 0; i < 16; i++) await page.keyboard.press('Enter');
	await expect(page.getByTestId('target-sol').locator('.t')).toHaveText(/target\s*100%$/);
	await expect(raise).toBeFocused();
	await expect(raise).toHaveAttribute('aria-disabled', 'true');
	await page.getByTestId('targets-reset').focus();
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('target-sum')).toHaveText('Starting values, not a recommendation');
	await expect(page.getByRole('heading', { name: 'Your mix by area' })).toBeFocused();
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
	await expect(page.getByTestId('target-grid')).toContainText('25%');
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
	await page.getByTestId('import-choice').getByRole('button', { name: 'Replace' }).click();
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

test('the currency switch says it converts, at which rate', async ({ page }) => {
	await expect(page.getByTestId('currency-note')).toContainText(`Switching converts your amounts at the ECB reference rate (1 € = $${USD_PER_EUR})`);
	await expect(page.getByTestId('currency-note').getByRole('link')).toHaveAttribute('href', /\/sources#src-\d+$/);
	// The source mark stays on the line of the rate (D4-16): at these widths "[5]." used to wrap alone.
	for (const width of [840, 450]) {
		await page.setViewportSize({ width, height: 900 });
		const gap = await page.getByTestId('currency-note').evaluate((note) => {
			const walk = document.createTreeWalker(note, NodeFilter.SHOW_TEXT);
			let rateText: Node | null = null;
			while (walk.nextNode()) if (walk.currentNode.textContent!.includes('$')) rateText = walk.currentNode;
			const r = document.createRange();
			r.selectNodeContents(rateText!);
			const lines = [...r.getClientRects()];
			return Math.abs(lines[lines.length - 1].bottom - note.querySelector('a')!.getBoundingClientRect().bottom);
		});
		expect(gap).toBeLessThan(9);
	}
});

test('on phones the holdings come first, with the add form and the demo on the first screen and a result line above the list', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(page.getByLabel('Add a stock or fund')).toBeInViewport();
	await expect(page.getByRole('button', { name: 'Load demo portfolio' })).toBeInViewport();
	// The only dark button on the empty page is Add: the demo is a plain button.
	await expect(page.getByRole('button', { name: 'Load demo portfolio' })).not.toHaveClass(/dark/);
	await loadDemo(page);
	const list = (await page.getByTestId('holdings').boundingBox())!;
	const results = (await page.getByTestId('lookthrough').boundingBox())!;
	expect(list.y).toBeLessThan(results.y);
	await expect(page.getByTestId('holdings-summary')).toHaveText(/owned · .* shipped a year · 61% in the transition$/);
	const summary = (await page.getByTestId('holdings-summary').boundingBox())!;
	expect(summary.y).toBeLessThan((await rows(page).first().boundingBox())!.y);
	// The summary's figures are mock data here, and the full banner is far below: one line says so next to them (D3-4).
	await expect(page.getByTestId('mock-note')).toHaveText('Demo market data: these watts are generated, not real.');
	await expect(page.getByTestId('mock-note')).toBeInViewport();
	await page.setViewportSize({ width: 1280, height: 900 });
	await expect(page.getByTestId('mock-note')).toBeHidden();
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

test('loading the demo from the keyboard moves focus to the list that replaces the button (U3-2)', async ({ page }) => {
	const demo = page.getByRole('button', { name: 'Load demo portfolio' });
	await expect(async () => {
		await demo.focus({ timeout: 1000 });
		await page.keyboard.press('Enter');
		await expect(rows(page)).toHaveCount(7, { timeout: 1000 });
	}).toPass();
	await expect(page.getByRole('list', { name: 'Your holdings' })).toBeFocused();
});

test('works out holdings from a Trade Republic transaction export, at prices in the file', async ({ page }) => {
	await page.goto('/portfolio');
	await importInput(page).setInputFiles({ name: 'Transaktionsexport.csv', mimeType: 'text/csv', buffer: readFileSync(new URL('./fixtures/trade-republic.csv', import.meta.url)) });
	// Mock prices must not reach the user's list, so Vestas is 60 shares at the 20 euros of its last trade.
	await expect(page.getByTestId('import-msg')).toHaveText(
		"Imported 2 holdings, worked out from 3 bookings: 1 recognised, 1 not in Leyden's list and counted as 0 W. " +
			'Valued as shares × price: 2 at the last price in the file (oldest: 2 Mar 2026). Edit amounts that are out of date.'
	);
	const row = page.getByRole('list', { name: 'Your holdings' }).getByRole('listitem').filter({ hasText: 'Vestas' });
	await expect(row.getByRole('textbox')).toHaveValue('1200');
});

test('refuses a transaction list it cannot work out', async ({ page }) => {
	await page.goto('/portfolio');
	await importInput(page).setInputFiles(csv('t.csv', 'Date,Type,Name,Amount\n2026-03-02,Sell,Vestas,800\n'));
	await expect(page.getByTestId('import-msg')).toContainText('This file lists transactions, not what you hold now');
	await expect(page.getByTestId('empty')).toBeVisible();
});
