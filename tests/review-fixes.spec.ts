import { expect, test, type Page } from '@playwright/test';
import { frames, globeReady } from './ready.ts';

test.describe('home page country parameter', () => {
	for (const bad of ['toString', '__proto__', 'valueOf', 'constructor', 'hasOwnProperty']) {
		test(`?country=${bad} falls back to the default country`, async ({ page }) => {
			const res = await page.goto(`/?country=${bad}`);
			expect(res?.status()).toBe(200);
			await expect(page.getByTestId('selected-name')).toHaveText('China');
		});
	}

	test('Back after leaving the page restores the country chosen last', async ({ page }) => {
		await page.goto('/?country=276#map');
		await expect(page.getByTestId('selected-name')).toHaveText('Germany');
		await globeReady(page);
		await page.getByRole('combobox', { name: 'Choose a country' }).selectOption('250');
		await expect(page.getByTestId('selected-name')).toHaveText('France');
		await expect(page).toHaveURL(/\/\?country=250#map$/);
		await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Companies' }).click();
		await expect(page).toHaveURL(/\/companies$/);
		await page.goBack();
		await expect(page).toHaveURL(/\/\?country=250#map$/);
		await expect(page.getByTestId('selected-name')).toHaveText('France');
		await expect(page.getByRole('combobox', { name: 'Choose a country' })).toHaveValue('250');
	});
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

test.describe('amount entry', () => {
	const holdings = (page: Page) => page.getByRole('list', { name: 'Your holdings' }).getByRole('listitem');
	const addAmount = (page: Page) => page.getByLabel('Amount, €');
	const addButton = (page: Page) => page.getByRole('button', { name: 'Add', exact: true });

	test.beforeEach(async ({ page }) => {
		await page.goto('/portfolio');
		await expect(page.getByTestId('empty')).toBeVisible();
		await page.getByLabel('Add a stock or fund').selectOption('NEE');
	});

	test('reads a decimal comma and grouped thousands, and echoes cents in the style typed (U4-9)', async ({ page }) => {
		await addAmount(page).fill('12,5');
		await addButton(page).click();
		await expect(holdings(page)).toHaveCount(1);
		await expect(page.getByTestId('add-done')).toHaveText('Added NextEra Energy, €12.50.');
		await expect(addAmount(page)).toHaveValue('12,50');
		await expect(holdings(page).first().getByRole('textbox')).toHaveValue('12,50');
		await addAmount(page).fill('1.234,56');
		await addButton(page).click();
		await expect(page.getByTestId('add-done')).toHaveText('Added €1,234.56 to NextEra Energy (now €1,247.06).');
		await expect(holdings(page).first().getByRole('textbox')).toHaveValue('1247,06');
		await addAmount(page).fill('0,49');
		await addButton(page).click();
		await expect(page.getByTestId('add-done')).toHaveText('Added €0.49 to NextEra Energy (now €1,247.55).');
		// A decimal point switches the fields back.
		const field = holdings(page).first().getByRole('textbox');
		await field.fill('2500.5');
		await field.blur();
		await expect(field).toHaveValue('2500.50');
		await expect(page.getByTestId('total')).toHaveText('€2,501');
	});

	test('says why an amount was not added or was capped', async ({ page }) => {
		await addAmount(page).fill('0.001');
		await addButton(page).click();
		await expect(page.getByTestId('add-msg')).toHaveText('The smallest amount is €0.01. Nothing was added.');
		await addAmount(page).fill('12x');
		await addButton(page).click();
		await expect(page.getByTestId('add-msg')).toContainText('Enter the amount as a number');
		await expect(holdings(page)).toHaveCount(0);
		await addAmount(page).fill('2000000000');
		await addButton(page).click();
		await expect(page.getByTestId('add-msg')).toHaveText('Amounts are capped at €1,000,000,000 per holding, so €1,000,000,000 was added.');
		await expect(holdings(page).first().getByRole('textbox')).toHaveValue('1000000000');
	});

	test('a rejected or clamped row amount shows what was saved', async ({ page }) => {
		await addAmount(page).fill('100');
		await addButton(page).click();
		const field = holdings(page).first().getByRole('textbox');
		await field.fill('-3');
		await field.blur();
		await expect(field).toHaveValue('100');
		await expect(holdings(page).first().getByRole('alert')).toContainText('cannot be negative');
		await field.fill('5000000000');
		await field.blur();
		await expect(field).toHaveValue('1000000000');
		await expect(holdings(page).first().getByRole('alert')).toContainText('capped');
		await expect(page.getByTestId('total')).toHaveText('€1,000,000,000');
	});

	test('switching currency keeps large amounts and does not drift', async ({ page }) => {
		await addAmount(page).fill('1000000000');
		await addButton(page).click();
		await page.getByRole('button', { name: 'Remove' }).waitFor();
		const currency = page.getByRole('group', { name: 'Currency' });
		for (let i = 0; i < 3; i++) {
			await currency.getByRole('button', { name: 'USD' }).click();
			await expect(page.getByTestId('total')).not.toHaveText('$1,000,000,000');
			await currency.getByRole('button', { name: 'EUR' }).click();
			await expect(page.getByTestId('total')).toHaveText('€1,000,000,000');
		}
		await expect(holdings(page).first().getByRole('textbox')).toHaveValue('1000000000');
	});
});

test.describe('broker CSV import', () => {
	const input = (page: Page) => page.getByLabel(/Import a broker CSV/);
	const msg = (page: Page) => page.getByTestId('import-msg');

	test.beforeEach(async ({ page }) => {
		await page.goto('/portfolio');
		await expect(page.getByTestId('empty')).toBeVisible();
	});

	test('reads Windows-1252 and UTF-16 files and says "1 holding"', async ({ page }) => {
		const latin1 = Buffer.from([0xd8, 0x72, 0x73, 0x74, 0x65, 0x64, 0x3b, 0x31, 0x30, 0x30]); // "Ørsted;100"
		await input(page).setInputFiles({ name: 'a.csv', mimeType: 'text/csv', buffer: latin1 });
		await expect(msg(page)).toHaveText('Imported 1 holding: 1 recognised.');
		await expect(page.getByRole('list', { name: 'Your holdings' })).toContainText('Ørsted');

		const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('Vestas;250\nØrsted;100\n', 'utf16le')]);
		await input(page).setInputFiles({ name: 'b.csv', mimeType: 'text/csv', buffer: utf16 });
		await page.getByTestId('import-choice').getByRole('button', { name: 'Replace' }).click();
		await expect(msg(page)).toHaveText('Imported 2 holdings: 2 recognised.');
	});

	test('says which rows were left out for zero or too large amounts', async ({ page }) => {
		await input(page).setInputFiles({ name: 'c.csv', mimeType: 'text/csv', buffer: Buffer.from('VWS;0\nNEE;5000000000\nICLN;10\n') });
		await expect(msg(page)).toHaveText(
			'Imported 1 holding: 1 recognised. Left out: 1 row with an amount of zero or less, 1 row over the limit of €1,000,000,000 per holding.'
		);
	});
});

test('a click on a donut legend entry selects it until clicked again', async ({ page }) => {
	await page.goto('/#mix');
	const mix = page.getByTestId('chart-mix');
	const wind = mix.getByRole('button', { name: /^Wind/ });
	await wind.click();
	await expect(wind).toHaveAttribute('aria-pressed', 'true');
	await page.mouse.move(0, 0);
	await page.getByRole('heading', { name: /What was built/ }).click();
	await expect(mix.getByTestId('donut-label')).toHaveText(/^Wind · \d{1,2}%$/);
	await wind.click();
	await expect(wind).toHaveAttribute('aria-pressed', 'false');
	await page.mouse.move(0, 0);
	await expect(mix.getByTestId('donut-label')).toContainText('Total');
});

test('portfolio footnotes use the numbers of the Sources page', async ({ page }) => {
	await page.goto('/portfolio');
	await page.getByRole('button', { name: 'Load demo portfolio' }).click();
	const links = page.locator('main sup a');
	const refs = await links.evaluateAll((as) => as.map((a) => [a.textContent!, a.getAttribute('href')!]));
	expect(refs.length).toBeGreaterThanOrEqual(4);
	for (const [n, href] of refs) expect(href).toMatch(new RegExp(`/sources#src-${n}$`));
	await page.goto('/sources');
	for (const [n] of refs) await expect(page.locator(`#src-${n}`)).toHaveCount(1);
	await page.goto('/portfolio');
	await expect(page.getByTestId('target-sol')).toContainText('Solar target');
});

test('a lower-case ticker redirects permanently to the canonical one', async ({ request, page }) => {
	const res = await request.get('/companies/vws', { maxRedirects: 0 });
	expect(res.status()).toBe(301);
	expect(res.headers().location).toBe('/companies/VWS');
	await page.goto('/companies/vws');
	await expect(page).toHaveURL(/\/companies\/VWS$/);
	expect((await request.get('/companies/nope', { maxRedirects: 0 })).status()).toBe(404);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the home page hides dead controls and the country list still works', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByRole('group', { name: 'Map layer' })).toBeHidden();
		await expect(page.locator('#map canvas')).toBeHidden();
		await expect(page.locator('#rate')).toBeHidden();
		// getByText skips <noscript>, so the notes are found by class.
		await expect(page.locator('.no-js')).toContainText('The globe, its map layers and the growth slider need JavaScript.');
		await expect(page.locator('.no-js')).toBeVisible();
		await page.getByLabel('Choose a country').selectOption({ label: 'Germany' });
		await page.getByRole('button', { name: 'Show' }).click();
		await expect(page.getByTestId('selected-name')).toHaveText('Germany');
		await page.goto('/sources');
		await expect(page.locator('#sources li').first()).toBeVisible();
	});

	test('the portfolio does not claim to be loading', async ({ page }) => {
		await page.goto('/portfolio');
		await expect(page.locator('.no-js')).toContainText('needs JavaScript');
		await expect(page.locator('.no-js')).toBeVisible();
		await expect(page.getByText('Loading your portfolio')).toHaveCount(0);
	});

	test('company range buttons are hidden and the chart still shows', async ({ page }) => {
		await page.goto('/companies/VWS');
		await expect(page.getByRole('group', { name: 'Price range' })).toBeHidden();
		await expect(page.getByTestId('price-chart')).toBeVisible();
		await expect(page.locator('.no-js')).toContainText('Showing one year.');
		await expect(page.locator('.no-js')).toBeVisible();
	});
});

test('with JavaScript the controls are there and no-JS notes are not', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('group', { name: 'Map layer' })).toBeVisible();
	await expect(page.locator('#map canvas')).toBeVisible();
	await expect(page.locator('.no-js')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Show', exact: true })).toHaveCount(0);
});

test.describe('chart readouts on touch', () => {
	test('a tap on the scenario chart shows a year and keeps it', async ({ page, isMobile }) => {
		test.skip(!isMobile, 'touch only');
		await page.goto('/#pace');
		const chart = page.getByTestId('scenario-chart');
		await chart.scrollIntoViewIfNeeded();
		const box = (await chart.boundingBox())!;
		await chart.tap({ position: { x: box.width * 0.8, y: box.height / 2 } });
		await expect(page.getByTestId('scenario-readout')).toContainText(/^20\d\d: /);
		await frames(page, 20);
		await expect(page.getByTestId('scenario-readout')).toContainText(/^20\d\d: /);
	});

	test('a tap on the price chart shows that day', async ({ page, isMobile }) => {
		test.skip(!isMobile, 'touch only');
		await page.goto('/companies/VWS');
		const chart = page.getByTestId('price-chart');
		await chart.scrollIntoViewIfNeeded();
		const box = (await chart.boundingBox())!;
		await chart.tap({ position: { x: box.width * 0.3, y: box.height / 2 } });
		// The day tapped replaces "latest, <date>".
		await expect(page.getByTestId('price-readout').locator('.meta')).toHaveText(/^\d{1,2} \w{3} \d{4}$/);
	});
});

test('the scenario axis ends just above the target', async ({ page }) => {
	await page.goto('/#pace');
	const ticks = await page.getByTestId('scenario-chart').locator('text.tick').allTextContents();
	expect(ticks.filter((t) => t.endsWith('TW'))).toEqual(['0\u00a0TW', '3\u00a0TW', '6\u00a0TW', '9\u00a0TW', '12\u00a0TW']);
});

test('price axis labels fit in the chart and carry no needless decimals', async ({ page }) => {
	for (const ticker of ['VWS', '373220', '601012', 'FLNC', 'ICLN']) {
		await page.goto(`/companies/${ticker}`);
		const chart = page.getByTestId('price-chart');
		const overflow = await chart.evaluate((svg: SVGSVGElement) => {
			const w = svg.viewBox.baseVal.width;
			return [...svg.querySelectorAll<SVGTextElement>('text.tick')].map((t) => t.getBBox()).filter((b) => b.x + b.width > w + 0.5).length;
		});
		expect(overflow, ticker).toBe(0);
		const labels = await chart.locator('text.tick').allTextContents();
		expect(labels.filter((l) => /\.00\b/.test(l)), ticker).toEqual([]);
	}
});

test('"Show the numbers" keeps its disclosure marker and a 44px target', async ({ page }) => {
	await page.goto('/#pace');
	const summary = page.locator('#pace summary');
	expect(await summary.evaluate((el) => getComputedStyle(el).display)).toBe('list-item');
	expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test('the battery note keeps a readable line length', async ({ page }) => {
	await page.goto('/#mix');
	const note = page.getByTestId('chart-batteries').locator('.note');
	const { width, fontSize } = await note.evaluate((el) => ({ width: el.getBoundingClientRect().width, fontSize: parseFloat(getComputedStyle(el).fontSize) }));
	// 65ch of the serif face is well under 45 em.
	expect(width).toBeLessThanOrEqual(fontSize * 45);
});

test('watchlist horizon badges never break across lines', async ({ page }) => {
	await page.goto('/companies');
	const heights = await page.getByTestId('horizon-badge').evaluateAll((els) => els.map((e) => e.getClientRects().length));
	expect(heights.length).toBeGreaterThan(5);
	expect(heights.every((n) => n === 1)).toBe(true);
});

test('the companies scatter stays in view beside the watchlist on desktop', async ({ page, isMobile }) => {
	test.skip(isMobile, 'desktop layout');
	await page.goto('/companies');
	const list = page.getByTestId('watchlist');
	await list.locator('li').last().scrollIntoViewIfNeeded();
	const box = (await page.getByTestId('scatter').boundingBox())!;
	expect(box.y).toBeGreaterThanOrEqual(0);
	expect(box.y).toBeLessThan(900);
});

test('scatter links have 24px tap areas and tab from left to right', async ({ page }) => {
	await page.goto('/companies');
	// The chart sizes its viewBox to its width once it runs; wait for that.
	await expect
		.poll(() => page.getByTestId('scatter').evaluate((svg: SVGSVGElement) => Math.abs(svg.viewBox.baseVal.width - Math.max(300, svg.clientWidth))))
		.toBeLessThan(1);
	const hits = await page.getByTestId('scatter').locator('a circle.hit').evaluateAll((els) =>
		els.map((e) => ({ cx: Number(e.getAttribute('cx')), r: Number(e.getAttribute('r')), w: e.getBoundingClientRect().width }))
	);
	expect(hits.length).toBeGreaterThan(5);
	for (const h of hits) expect(h.w).toBeGreaterThanOrEqual(23.5);
	expect(hits.map((h) => h.cx)).toEqual([...hits.map((h) => h.cx)].sort((a, b) => a - b));
});

test('a storage maker shows no zero capacity figure', async ({ page }) => {
	await page.goto('/companies/FLNC');
	await expect(page.locator('.facts')).not.toContainText('0.0 GW');
	await expect(page.locator('.facts')).toContainText('Storage a year');
});

test('the globe does not move when the company chips change', async ({ page }) => {
	await page.goto('/');
	const canvas = page.locator('#map canvas');
	const top = async () => (await canvas.boundingBox())!.y + (await page.evaluate(() => scrollY));
	await expect(page.getByTestId('active-here').locator('a.chip').first()).toBeVisible();
	await globeReady(page);
	const before = await top();
	await page.getByLabel('Choose a country').selectOption({ label: 'Iceland' });
	await expect(page.getByTestId('active-here')).toContainText('None of the companies');
	expect(Math.abs((await top()) - before)).toBeLessThan(1);
});

test('an empty portfolio shows a short empty state, not rows of zeros', async ({ page }) => {
	await page.goto('/portfolio');
	await expect(page.getByTestId('targetmix-empty')).toBeVisible();
	await expect(page.getByTestId('targetmix')).not.toContainText('pts under');
	await expect(page.getByTestId('regions')).toHaveCount(0);
	await expect(page.getByTestId('regions-empty')).toBeVisible();
	await page.getByRole('button', { name: 'Load demo portfolio' }).click();
	await expect(page.getByTestId('targetmix-empty')).toHaveCount(0);
	await expect(page.getByTestId('regions')).toBeVisible();
});

test('the file import is a 44px button and stays keyboard reachable', async ({ page }) => {
	await page.goto('/portfolio');
	const button = page.locator('label.file');
	await expect(button).toHaveText(/Choose a CSV file/);
	expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await page.getByLabel('Import a broker CSV file').focus();
	await expect(page.getByLabel('Import a broker CSV file')).toBeFocused();
});

test('the three portfolio column headings line up on desktop', async ({ page, isMobile }) => {
	test.skip(isMobile, 'columns stack on phones');
	await page.goto('/portfolio');
	await page.getByRole('button', { name: 'Load demo portfolio' }).click();
	const tops = await Promise.all(
		['Your look-through share', 'Holdings', 'Analyst and 2030 projections'].map(async (t) => (await page.getByText(t, { exact: true }).boundingBox())!.y)
	);
	expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(2);
});

test('portfolio footnote links have a 24px tap area', async ({ page }) => {
	await page.goto('/portfolio');
	await page.getByRole('button', { name: 'Load demo portfolio' }).click();
	const links = page.locator('sup a');
	await expect(links.first()).toBeVisible();
	const ok = await links.evaluateAll((els) =>
		els.map((a) => {
			a.scrollIntoView({ block: 'center' });
			const r = a.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
			return [[-11, 0], [11, 0], [0, -11], [0, 11]].every(([dx, dy]) => document.elementFromPoint(cx + dx, cy + dy) === a);
		})
	);
	expect(ok.length).toBeGreaterThanOrEqual(4);
	expect(ok.every(Boolean)).toBe(true);
});

test('section rules follow the home page: none under the navigation, 3px between sections', async ({ page }) => {
	const top = (sel: string) => page.locator(sel).first().evaluate((el) => getComputedStyle(el).borderTopWidth);
	await page.goto('/');
	expect(await top('#pace')).toBe('3px');
	await page.goto('/portfolio');
	expect(await top('section.intro')).toBe('0px');
	await expect(page.locator('.cols.lower')).toBeVisible();
	expect(await top('.cols.lower')).toBe('3px');
	await page.goto('/companies');
	expect(await top('main section, .page > section')).toBe('0px');
});

test('market figures link to the numbered market data source', async ({ page }) => {
	await page.goto('/sources');
	const n = await page.locator('#sources ol > li').count();
	for (const path of ['/companies', '/companies/VWS']) {
		await page.goto(path);
		const link = page.getByTestId('source-note').first().getByRole('link', { name: /mock market data/ });
		await expect(link).toHaveText(new RegExp(`\\[${n}\\]$`));
		await expect(link).toHaveAttribute('href', new RegExp(`/sources#src-${n}$`));
	}
});

test('a hash link keeps the chosen country, and the choice is kept in the URL', async ({ page }) => {
	await page.goto('/?country=276#map');
	await expect(page.getByTestId('selected-name')).toHaveText('Germany');
	await globeReady(page);
	await page.getByLabel('Choose a country').selectOption({ label: 'France' });
	await expect(page.getByTestId('selected-name')).toHaveText('France');
	await expect(page).toHaveURL(/[?&]country=250/);
	// Footnote marks now lead to /sources, so an in-page anchor change stands in for them.
	await page.evaluate(() => (location.hash = 'pace'));
	await expect(page).toHaveURL(/[?&]country=250#pace$/);
	await expect(page.getByTestId('selected-name')).toHaveText('France');
	await page.goto('/companies');
	await page.goBack();
	await expect(page.getByTestId('selected-name')).toHaveText('France');
});
