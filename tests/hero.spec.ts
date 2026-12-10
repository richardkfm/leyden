import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { globeReady } from './ready.ts';

// The rows of sources.csv plus the market data provider, which is listed last.
const SOURCE_COUNT = readFileSync(new URL('../data/sources.csv', import.meta.url), 'utf8').trim().split('\n').length - 1 + 1;


test.beforeEach(async ({ page }) => {
	await page.goto('/');
	await globeReady(page);
});

test('headline states the built and target figures', async ({ page }) => {
	await expect(page.getByRole('heading', { level: 1 })).toContainText(
		/The world built \d\.\d\d terawatts of renewables\. It needs 11\.2 by 2030\./
	);
});

test('six map layers, Built selected by default', async ({ page }) => {
	const group = page.getByRole('group', { name: 'Map layer' });
	// Layers with data first; those without are kept, marked "No data yet".
	await expect(group.getByRole('button')).toHaveText(['Built', 'Added', 'Demand', /^Planned\s*No data yet$/, /^Batteries\s*No data yet$/, /^Gap\s*No data yet$/]);
	for (const b of await group.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await expect(group.getByRole('button', { name: 'Built' })).toHaveAttribute('aria-pressed', 'true');
});

test('switching layers updates legend and source note', async ({ page }) => {
	const legend = page.getByTestId('legend');
	const note = page.getByTestId('layer-source');
	await expect(note).toContainText('IRENA');
	await expect(legend.getByTestId('legend-nodata')).toHaveText('No data');

	await page.getByRole('button', { name: 'Demand' }).click();
	await expect(page.getByRole('button', { name: 'Demand' })).toHaveAttribute('aria-pressed', 'true');
	await expect(legend).toContainText('Electricity demand growth');
	await expect(note).toContainText('Ember');

	await page.getByRole('button', { name: 'Batteries' }).click();
	await expect(legend).toContainText('No free, sourced dataset');
	await expect(note).toContainText('No layer data');
});

test('selected-country panel follows the country list', async ({ page }) => {
	await expect(page.getByTestId('selected-name')).toHaveText('China');
	await page.getByLabel('Choose a country').selectOption({ label: 'Germany' });
	await expect(page.getByTestId('selected-name')).toHaveText('Germany');
	const builtRow = page.locator('.row', { hasText: 'Built' });
	await expect(builtRow).toContainText('GW');
	await expect(page.locator('.row', { hasText: 'Planned' })).toContainText('No data');
});

test('globe draws and can be dragged', async ({ page }) => {
	const canvas = page.locator('#map canvas');
	await expect(canvas).toBeVisible();
	const painted = () =>
		canvas.evaluate((c: HTMLCanvasElement) => {
			const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
			let n = 0;
			for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
			return n;
		});
	await expect.poll(painted).toBeGreaterThan(1000);

	const box = (await canvas.boundingBox())!;
	const before = await canvas.screenshot();
	await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5, { steps: 5 });
	await page.mouse.up();
	expect((await canvas.screenshot()).equals(before)).toBe(false);
});

test('clicking a country on the globe selects it', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.reload();
	// China is selected at first, so a click on India changes the selection.
	await expect(page.getByTestId('selected-name')).toHaveText('China');
	const canvas = page.locator('#map canvas');
	const box = (await canvas.boundingBox())!;
	// The view starts centred on 70°E 18°N. Central India (78°E 22°N) projects
	// to (+0.129 R, -0.073 R) from the centre, R being 0.94 of the half-width.
	const R = (box.width / 2) * 0.94;
	await canvas.click({ position: { x: box.width / 2 + 0.129 * R, y: box.height / 2 - 0.073 * R } });
	await expect(page.getByTestId('selected-name')).toHaveText('India');
});

test('every source is listed with a link', async ({ page }) => {
	await page.goto('/sources');
	const items = page.locator('#sources li');
	await expect(items).toHaveCount(SOURCE_COUNT);
	for (const name of ['IRENA', 'Ember', 'Natural Earth']) await expect(page.locator('#sources')).toContainText(name);
});

test('no horizontal scrolling and touch-sized buttons', async ({ page }) => {
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
	expect(overflow).toBeLessThanOrEqual(0);
	for (const b of await page.getByRole('group', { name: 'Map layer' }).getByRole('button').all()) {
		expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	}
});

test('page makes no third-party requests', async ({ page, baseURL }) => {
	const external: string[] = [];
	const own = new URL(baseURL!).origin;
	page.on('request', (r) => {
		if (new URL(r.url()).origin !== own) external.push(r.url());
	});
	await page.reload();
	await page.waitForLoadState('networkidle');
	expect(external).toEqual([]);
});

test('an unknown ?country= is removed from the address', async ({ page }) => {
	await page.goto('/?country=abc');
	await expect(page).toHaveURL(/\/$/);
	await page.goto('/?country=999#pace');
	await expect(page).toHaveURL(/\/#pace$/);
});

test('Tab goes from the lede to the layers and the country before the map sources', async ({ page }) => {
	await page.getByTestId('hero-lede').getByRole('link', { name: 'your portfolio' }).focus();
	await page.keyboard.press('Tab');
	await expect(page.getByTestId('home-index').getByRole('link', { name: 'Pace' })).toBeFocused();
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await expect(page.getByRole('group', { name: 'Map layer' }).getByRole('button', { name: 'Built' })).toBeFocused();
	const order = await page.evaluate(() => {
		const els = [...document.querySelectorAll('#map a, #map button, #map select')];
		return els.map((e) => (e.closest('[data-testid="layer-source"]') ? 'source' : e.tagName === 'SELECT' ? 'select' : e.closest('form.lenses') ? 'layer' : 'other'));
	});
	expect(order.indexOf('source')).toBeGreaterThan(order.lastIndexOf('select'));
	expect(order.indexOf('source')).toBeGreaterThan(order.lastIndexOf('layer'));
	// On phones the globe still comes between the lede and the layers.
	const [lede, globe, layers] = await Promise.all(
		[page.getByTestId('hero-lede'), page.locator('#map canvas'), page.getByRole('group', { name: 'Map layer' })].map(async (l) => (await l.boundingBox())!)
	);
	if (page.viewportSize()!.width < 880) expect(lede.y < globe.y && globe.y < layers.y).toBe(true);
	else expect(layers.x).toBeLessThan(globe.x);
});

test('the home page indexes its own sections under the lede', async ({ page }) => {
	const index = page.getByTestId('home-index');
	await expect(index.getByRole('link')).toHaveText(['Pace', 'Supply and demand']);
	await expect(index.getByRole('link', { name: 'Pace', exact: true })).toHaveAttribute('href', '#pace');
	for (const a of await index.getByRole('link').all()) expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await index.getByRole('link', { name: 'Supply and demand' }).click();
	await expect(page.locator('#mix-title')).toBeInViewport();
});
