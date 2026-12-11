import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { NO_DATA } from '../src/lib/domain/lenses.ts';
import { frames, globeReady } from './ready.ts';

// The rows of sources.csv plus the market data provider, which is listed last.
const SOURCE_COUNT = readFileSync(new URL('../data/sources.csv', import.meta.url), 'utf8').trim().split('\n').length - 1 + 1;


/** Point on the canvas at (dx, dy) globe radii from the centre; R is 0.94 of the half-width. */
async function at(canvas: Locator, dx: number, dy: number) {
	const box = (await canvas.boundingBox())!;
	const R = (box.width / 2) * 0.94;
	return { x: box.width / 2 + dx * R, y: box.height / 2 + dy * R, box };
}

const painted = (canvas: Locator) =>
	canvas.evaluate((c: HTMLCanvasElement) => {
		const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
		let n = 0;
		for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
		return n;
	});

test.describe('keyboard', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
		await globeReady(page);
	});

	test('layer buttons work with Tab, Enter and Space', async ({ page }) => {
		const group = page.getByRole('group', { name: 'Map layer' });
		await group.getByRole('button', { name: 'Built' }).focus();
		await page.keyboard.press('Tab');
		await expect(group.getByRole('button', { name: 'Added' })).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(group.getByRole('button', { name: 'Added' })).toHaveAttribute('aria-pressed', 'true');
		await expect(group.getByRole('button', { name: 'Built' })).toHaveAttribute('aria-pressed', 'false');

		await group.getByRole('button', { name: 'Demand' }).focus();
		await page.keyboard.press('Space');
		await expect(group.getByRole('button', { name: 'Demand' })).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('legend')).toContainText('Electricity demand growth');
	});

	test('country select changes with the arrow keys', async ({ page }) => {
		const select = page.getByLabel('Choose a country');
		const names = await select.locator('option').allTextContents();
		await select.focus();
		await page.keyboard.press('ArrowDown');
		await expect(page.getByTestId('selected-name')).toHaveText(names[names.indexOf('China') + 1]);
	});
});

test.describe('layers and panel', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
		await globeReady(page);
	});

	test('Demand legend runs from a negative to a positive end', async ({ page }) => {
		await page.getByRole('button', { name: 'Demand' }).click();
		const ends = page.getByTestId('legend').locator('.ends span');
		await expect(ends.first()).toHaveText(/^≤ −\d+\.\d+% a year$/);
		await expect(ends.last()).toHaveText(/^≥ \+\d+\.\d+% a year$/);
	});

	test('Planned, Batteries and Gap show no data', async ({ page }) => {
		for (const name of ['Planned', 'Batteries', 'Gap']) {
			await page.getByRole('button', { name: `${name} No data yet`, exact: true }).click();
			await expect(page.getByTestId('legend')).toContainText('No free, sourced dataset');
			await expect(page.getByTestId('legend').locator('.ramp')).toHaveCount(0);
			await expect(page.getByTestId('layer-source')).toContainText('No layer data');
		}
	});

	test('a country with partial data shows values and No data side by side', async ({ page }) => {
		// Liberia has IRENA capacity rows but no Ember demand row.
		await page.getByLabel('Choose a country').selectOption({ label: 'Liberia' });
		await expect(page.getByTestId('selected-name')).toHaveText('Liberia');
		await expect(page.locator('.row', { hasText: 'Built' })).toContainText(/\d\s(MW|GW)/);
		await expect(page.locator('.row', { hasText: 'Added' })).toContainText(/\d\s(MW|GW)/);
		const demand = page.locator('.row', { hasText: 'Demand' });
		await expect(demand).toContainText('No data');
		await expect(demand.locator('.bar div')).toHaveAttribute('style', /width: 0%/);
	});

	test('headline and layer source links point at listed sources', async ({ page }) => {
		const links = page.locator('h1 sup a, [data-testid="layer-source"] a');
		await expect(links).not.toHaveCount(0);
		const hrefs = await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
		await page.goto('/sources');
		for (const href of hrefs) {
			expect(href).toMatch(/^\/sources#src-\d+$/);
			await expect(page.locator(href.slice('/sources'.length))).toHaveCount(1);
		}
	});
});

test.describe('before the page is interactive', () => {
	/** Holds back the app's scripts until the returned function is called, so the page stays server-rendered. */
	async function holdScripts(page: Page) {
		let release!: () => void;
		const gate = new Promise<void>((r) => (release = r));
		await page.route('**/_app/immutable/**/*.js', async (route) => {
			await gate;
			await route.continue();
		});
		return release;
	}

	test('a country chosen in the list is kept when the page hydrates', async ({ page }) => {
		const release = await holdScripts(page);
		await page.goto('/', { waitUntil: 'domcontentloaded' });
		await page.getByLabel('Choose a country').selectOption({ label: 'Germany' });
		release();
		await globeReady(page);
		await expect(page.getByTestId('selected-name')).toHaveText('Germany');
		await expect(page).toHaveURL(/[?&]country=276\b/);
	});

	test('a layer pressed loads that layer', async ({ page }) => {
		const release = await holdScripts(page);
		await page.goto('/?country=276', { waitUntil: 'domcontentloaded' });
		const nav = page.waitForURL(/[?&]layer=added\b/);
		await page.getByRole('button', { name: 'Added', exact: true }).click();
		release();
		await nav;
		await globeReady(page);
		await expect(page.getByRole('button', { name: 'Added', exact: true })).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('selected-name')).toHaveText('Germany');
	});
});

test.describe('globe motion', () => {
	test('rotates by default', async ({ page }) => {
		await page.goto('/');
		const canvas = page.locator('#map canvas');
		await expect.poll(() => painted(canvas)).toBeGreaterThan(1000);
		const first = await canvas.screenshot();
		await expect.poll(async () => (await canvas.screenshot()).equals(first)).toBe(false);
	});

	test.describe('with reduced motion', () => {
		test.use({ reducedMotion: 'reduce' });

		test('stands still', async ({ page }) => {
			await page.goto('/');
			const canvas = page.locator('#map canvas');
			await expect.poll(() => painted(canvas)).toBeGreaterThan(1000);
			const first = await canvas.screenshot();
			await frames(page, 30);
			expect((await canvas.screenshot()).equals(first)).toBe(true);
		});

		test('hover shows a tooltip with the layer value (desktop)', async ({ page, isMobile }) => {
			test.skip(isMobile, 'no hover on touch screens');
			await page.goto('/');
			const canvas = page.locator('#map canvas');
			await expect.poll(() => painted(canvas)).toBeGreaterThan(1000);
			const { x, y, box } = await at(canvas, 0.129, -0.073);
			await page.mouse.move(box.x + x, box.y + y);
			const tip = page.locator('.tip');
			await expect(tip).toContainText('India');
			await expect(tip).toContainText(/Built: [\d,.]+\sGW/);
			await page.mouse.move(0, 0);
			await expect(tip).toHaveCount(0);
		});

		test('a link to a country opens the globe facing it, and choosing another turns to that (desktop)', async ({ page, isMobile }) => {
			test.skip(isMobile, 'no hover on touch screens');
			await page.goto('/?country=840#map');
			const canvas = page.locator('#map canvas');
			await expect.poll(() => painted(canvas)).toBeGreaterThan(1000);
			const { x, y, box } = await at(canvas, 0, 0);
			await page.mouse.move(box.x + x, box.y + y);
			await expect(page.locator('.tip')).toContainText('United States');
			await page.mouse.move(0, 0);
			await page.getByLabel('Choose a country').selectOption({ label: 'Brazil' });
			await page.mouse.move(box.x + x, box.y + y);
			await expect(page.locator('.tip')).toContainText('Brazil');
		});

		test('tooltip uses the data name, not the atlas name (desktop)', async ({ page, isMobile }) => {
			test.skip(isMobile, 'no hover on touch screens');
			await page.goto('/');
			const canvas = page.locator('#map canvas');
			await expect.poll(() => painted(canvas)).toBeGreaterThan(1000);
			// 35°E 39°N: world-atlas calls it "Turkey", countries.csv "Türkiye".
			const { x, y, box } = await at(canvas, -0.446, -0.402);
			await page.mouse.move(box.x + x, box.y + y);
			await expect(page.locator('.tip strong')).toHaveText('Türkiye');
		});

		test('areas without an ISO code are drawn as land, not ocean (Somaliland)', async ({ page }) => {
			await page.goto('/');
			const canvas = page.locator('#map canvas');
			await expect.poll(() => painted(canvas)).toBeGreaterThan(1000);
			// 45.5°E 9.6°N, inside Somaliland, which world-atlas ships without an id.
			const { x, y } = await at(canvas, -0.409, 0.119);
			// One hatch tile around the point: the no-data ground and its lines, which are lighter.
			const px = await canvas.evaluate((c: HTMLCanvasElement, [x, y, step]) => {
				const k = c.width / c.clientWidth, n = Math.round(step * k);
				const d = c.getContext('2d')!.getImageData(Math.round(x * k), Math.round(y * k), n, n).data;
				return Array.from({ length: n * n }, (_, i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
			}, [x, y, NO_DATA.step]);
			expect(px).toContain(NO_DATA.ground.slice(1).toLowerCase());
			expect(px.some((h) => parseInt(h.slice(4), 16) > parseInt(NO_DATA.ground.slice(5), 16) + 16)).toBe(true);
			await canvas.click({ position: { x, y } });
			await expect(page.locator('.tip')).toHaveCount(0);
			await expect(page.getByTestId('selected-name')).toHaveText('China');
		});

		test('a slow short drag does not select a country (desktop)', async ({ page, isMobile }) => {
			test.skip(isMobile, 'mouse drag');
			await page.goto('/');
			const canvas = page.locator('#map canvas');
			await expect.poll(() => painted(canvas)).toBeGreaterThan(1000);
			const { x, y, box } = await at(canvas, 0.129, -0.073);
			await page.mouse.move(box.x + x, box.y + y);
			await page.mouse.down();
			await page.mouse.move(box.x + x + 12, box.y + y, { steps: 12 });
			await page.mouse.up();
			await expect(page.getByTestId('selected-name')).toHaveText('China');
		});

		test('the globe redraws on a layer change', async ({ page }) => {
			await page.goto('/');
			const canvas = page.locator('#map canvas');
			await expect.poll(() => painted(canvas)).toBeGreaterThan(1000);
			const before = await canvas.screenshot();
			await page.getByRole('button', { name: 'Demand' }).click();
			await expect.poll(async () => (await canvas.screenshot()).equals(before)).toBe(false);
		});

		test('tapping a country selects it (phone)', async ({ page, isMobile }) => {
			test.skip(!isMobile, 'touch only');
			await page.goto('/');
			const canvas = page.locator('#map canvas');
			await canvas.scrollIntoViewIfNeeded();
			const { x, y } = await at(canvas, 0.129, -0.073);
			await canvas.tap({ position: { x, y } });
			await expect(page.getByTestId('selected-name')).toHaveText('India');
		});
	});
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('server-rendered page has the headline, Built legend, panel and sources', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByRole('heading', { level: 1 })).toContainText(/built \d\.\d\d terawatts/);
		// The layer buttons need JavaScript, so they are hidden; the Built legend is shown.
		await expect(page.getByRole('group', { name: 'Map layer' })).toBeHidden();
		await expect(page.getByTestId('legend').locator('.ends span')).toHaveText([/(MW|GW)$/, /GW$/]);
		await expect(page.getByTestId('selected-name')).toHaveText('China');
		await expect(page.getByLabel('Choose a country')).toHaveValue('156');
		await expect(page.locator('.row', { hasText: 'Built' })).toContainText('GW');
		await expect(page.getByTestId('layer-source')).toContainText('IRENA');
		await page.goto('/sources');
		await expect(page.locator('#sources li')).toHaveCount(SOURCE_COUNT);
	});
});
