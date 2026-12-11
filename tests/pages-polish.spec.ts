import { expect, test, type Locator } from '@playwright/test';
import { capacity, power } from '../src/lib/format.ts';
import { perPersonW } from '../src/lib/domain/lookthrough.ts';
import { companyFigure, countryFigure, plain, worldFigure } from './data.ts';
import { globeReady } from './ready.ts';

// Fixes from the December 2026 design, usability and investor reviews: home, companies, company pages, sources.

/** WCAG contrast ratio of an element's text colour against the hero's dark ground. */
async function contrastOnNight(el: Locator) {
	return el.evaluate((node) => {
		const rgb = (s: string) => s.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number);
		const lum = ([r, g, b]: number[]) => {
			const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
			return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
		};
		const fg = lum(rgb(getComputedStyle(node).color));
		const bg = lum(rgb(getComputedStyle(document.getElementById('map')!).backgroundColor));
		return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
	});
}

test.describe('home hero', () => {
	test('the companies source note and its links pass AA contrast on the dark ground (D-1)', async ({ page }) => {
		await page.goto('/?country=156');
		const note = page.getByTestId('active-here').getByTestId('source-note');
		await expect(note).toBeVisible();
		expect(await contrastOnNight(note)).toBeGreaterThanOrEqual(4.5);
		const links = note.getByRole('link');
		await expect(links).not.toHaveCount(0);
		for (const a of await links.all()) expect(await contrastOnNight(a)).toBeGreaterThanOrEqual(4.5);
		expect(await contrastOnNight(page.getByTestId('layer-source'))).toBeGreaterThanOrEqual(4.5);
	});

	test('says what Leyden is for in the first lines (U-12)', async ({ page, isMobile }) => {
		await page.goto('/');
		const lede = page.getByTestId('hero-lede');
		await expect(lede).toContainText('which listed companies build it, and how much of it your portfolio owns');
		await expect(lede.getByRole('link', { name: 'your portfolio' })).toHaveAttribute('href', '/portfolio');
		await expect(lede.getByRole('link', { name: 'listed companies' })).toHaveAttribute('href', '/companies');
		await expect(lede.getByText(isMobile ? 'Select a country below' : 'Turn the globe')).toBeVisible();
	});

	test('desktop: the company chips sit under the globe and a long list folds (D-4)', async ({ page, isMobile }) => {
		test.skip(isMobile, 'two columns on desktop only');
		await page.goto('/?country=156');
		const globe = (await page.locator('#map canvas').boundingBox())!;
		const chips = page.getByTestId('active-here');
		const box = (await chips.boundingBox())!;
		expect(box.y).toBeGreaterThan(globe.y + globe.height);
		expect(Math.abs(box.x - globe.x)).toBeLessThan(globe.width / 4);
		// China has more than 8 companies: 6 show, the rest fold.
		await expect(chips.locator(':scope > a.chip')).toHaveCount(6);
		await expect(chips.locator('details summary')).toHaveText(/^\d+ more companies$/);
		// The two columns end close together.
		const left = (await page.locator('#map .controls').boundingBox())!;
		expect(Math.abs(box.y + box.height - (left.y + left.height))).toBeLessThan(300);
	});

	test('phone: headline, globe, then controls and panel, then companies; the globe starts in the first screen (D-9)', async ({ page, isMobile }) => {
		test.skip(!isMobile, 'single column on phones');
		await page.goto('/');
		const y = async (sel: string) => (await page.locator(sel).first().boundingBox())!.y;
		const [h1, globe, lenses, panel, chips] = [await y('#map h1'), await y('#map canvas'), await y('#map .lenses'), await y('#map .panel'), await y('[data-testid="active-here"]')];
		expect(h1).toBeLessThan(globe);
		expect(globe).toBeLessThan(lenses);
		expect(lenses).toBeLessThan(panel);
		expect(panel).toBeLessThan(chips);
		expect(globe).toBeLessThan(page.viewportSize()!.height * 0.75);
	});

	test('phone: a tap on the globe names the country under it and in the companies heading (U-9)', async ({ page, isMobile }) => {
		test.skip(!isMobile, 'touch only');
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await globeReady(page);
		const caption = page.getByTestId('globe-caption');
		await expect(caption).toHaveAttribute('aria-live', 'polite');
		const canvas = page.locator('#map canvas');
		await canvas.scrollIntoViewIfNeeded();
		const box = (await canvas.boundingBox())!;
		const R = (box.width / 2) * 0.94;
		// Central India, as in interaction.spec.ts.
		await canvas.tap({ position: { x: box.width / 2 + 0.129 * R, y: box.height / 2 - 0.073 * R } });
		await expect(caption).toHaveText(/^India · Built: [\d,.]+\sGW$/);
		await expect(caption).toBeInViewport();
		await expect(page.getByTestId('active-here').getByRole('heading')).toHaveText('Listed companies active in India');
	});

	test('a country with companies links to the filtered company list (U-13)', async ({ page }) => {
		await page.goto('/?country=276');
		const link = page.getByTestId('companies-here');
		await expect(link).toHaveText('All companies active in Germany, with prices →');
		expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
		await link.click();
		await expect(page).toHaveURL(/\/companies\?country=276$/);
		await expect(page.getByTestId('filter-note')).toContainText('Germany');
		await page.goto('/?country=352');
		await expect(page.getByTestId('companies-here')).toHaveCount(0);
	});

	test('log legends label their low end with the floor the colours use (B-10)', async ({ page }) => {
		await page.goto('/');
		await globeReady(page);
		const ends = page.getByTestId('legend').locator('.ends span');
		await expect(ends.first()).toHaveText('≤ 100 MW');
		await page.getByRole('button', { name: 'Added' }).click();
		await expect(ends.first()).toHaveText('≤ 100 MW');
		await expect(ends.last()).toHaveText(/^[\d,.]+\sGW$/);
	});
});

test.describe('addresses', () => {
	test('the globe layer is kept in the URL next to the country (U-18)', async ({ page }) => {
		await page.goto('/#map');
		await globeReady(page);
		await page.getByRole('button', { name: 'Added' }).click();
		await expect(page).toHaveURL(/\/\?layer=added#map$/);
		await page.getByLabel('Choose a country').selectOption({ label: 'Germany' });
		await expect(page).toHaveURL(/\/\?country=276&layer=added#map$/);
		await page.reload();
		await globeReady(page);
		await expect(page.getByRole('button', { name: 'Added' })).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('selected-name')).toHaveText('Germany');
		await expect(page.getByTestId('legend')).toContainText('Net renewable capacity added');
		await page.getByRole('button', { name: 'Built' }).click();
		await expect(page).toHaveURL(/\/\?country=276#map$/);
		// Back from another page restores both.
		await page.getByRole('button', { name: 'Demand' }).click();
		await page.goto('/companies');
		await page.goBack();
		await globeReady(page);
		await expect(page.getByRole('button', { name: 'Demand' })).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('selected-name')).toHaveText('Germany');
	});

	test('an unknown layer is dropped from the address and Built is shown (U-18)', async ({ page }) => {
		await page.goto('/?country=276&layer=nope');
		await expect(page).toHaveURL(/\/\?country=276$/);
		await expect(page.getByRole('button', { name: 'Built' })).toHaveAttribute('aria-pressed', 'true');
	});

	test('the companies filter replaces the history entry and announces the count (U-14)', async ({ page }) => {
		await page.goto('/sources');
		await page.goto('/companies');
		const select = page.getByLabel('Country where companies are active');
		const status = page.getByRole('status').filter({ hasText: 'Showing' });
		await expect(status).toHaveText(/^Showing all \d+ companies and funds\.$/);
		await select.selectOption({ label: 'India' });
		await expect(status).toHaveText(/^Showing \d+ active in India\.$/);
		await select.selectOption({ label: 'Brazil' });
		await expect(page).toHaveURL(/country=076/);
		await expect(status).toHaveText(/^Showing \d+ active in Brazil\.$/);
		// Keyboard users keep their place in the list.
		await select.focus();
		await page.keyboard.press('ArrowDown');
		await expect(page).not.toHaveURL(/country=076/);
		await expect(select).toBeFocused();
		await page.goBack();
		await expect(page).toHaveURL(/\/sources$/);
	});
});

test.describe('number formats', () => {
	test('capacities below 1 GW read in MW, on the globe chips and company bars (D-11, U-19)', async ({ page }) => {
		await page.goto('/?country=156');
		await expect(page.getByTestId('active-here').getByRole('link', { name: `Vestas ${plain(capacity(countryFigure('VWS', '156', 'shipped_gw_per_year')))} shipped a year` })).toHaveCount(1);
		await page.goto('/companies/VWS');
		const split = page.getByTestId('split-shipped_gw_per_year');
		await expect(split).toContainText(plain(capacity(countryFigure('VWS', '616', 'shipped_gw_per_year'))));
		await expect(split).not.toContainText(/0\.\d+\sGW/);
	});

	test('market value says it is in US dollars next to a price in another currency (D-12)', async ({ page }) => {
		await page.goto('/companies/VWS');
		await expect(page.getByTestId('market-value')).toHaveText(/^Market value, USD\s*\$[\d,.]+\sbn,\s*as of \d{1,2} \w+ \d{4}$/);
	});

	test('fund shares use one precision per list (D-11)', async ({ page }) => {
		await page.goto('/companies/ICLN');
		const texts = await page.getByTestId('fund-holdings').locator('li strong').allTextContents();
		expect(texts.length).toBeGreaterThan(2);
		const decimals = new Set(texts.map((t) => (t.includes('.') ? 1 : 0)));
		expect(decimals.size).toBe(1);
	});
});

// The Alpha Vantage server reads tests/fixtures/alphavantage-cache.json; see alphavantage.spec.ts.
const AV = `http://localhost:${Number(process.env.PW_PORT ?? 4173) + 3}`;

test.describe('company pages with a real provider', () => {
	test('no sourced figures: a reason, never "Source: ." (D-3, I-13)', async ({ page }) => {
		await page.goto(AV + '/companies/IBE');
		const note = page.getByTestId('capacity-source');
		await expect(note).toContainText("No sourced capacity figures for this company yet: Leyden quotes only the company's own reports");
		await expect(note).not.toContainText('Source');
		for (const text of await page.getByTestId('source-note').allTextContents()) expect(text).not.toMatch(/Sources?:\s*\./);
	});

	test('an exchange the provider does not cover is named plainly; a covered one waits for data (I-2)', async ({ page }) => {
		await page.goto(AV + '/companies/VWS');
		await expect(page.getByTestId('no-data')).toContainText('Alpha Vantage does not cover listings in Copenhagen');
		await expect(page.getByTestId('no-data')).toContainText("not counted in a portfolio's look-through");
		await expect(page.getByTestId('no-data')).not.toContainText('within a day');
		await page.goto(AV + '/companies/NEE');
		await expect(page.getByTestId('no-data')).toContainText('Alpha Vantage has not sent prices for this listing');
	});

	test('"No data" in the facts is quiet: 14px sans at 400, muted (D-7)', async ({ page }) => {
		await page.goto(AV + '/companies/IBE');
		const none = page.locator('.facts dd', { hasText: 'No data' }).first();
		await expect(none).toBeVisible();
		const style = await none.evaluate((el) => {
			const cs = getComputedStyle(el);
			return { size: cs.fontSize, weight: cs.fontWeight, family: cs.fontFamily, color: cs.color };
		});
		expect(style).toMatchObject({ size: '14px', weight: '400', color: 'rgb(90, 90, 90)' });
		expect(style.family).toContain('Libre Franklin');
	});
});

test.describe('company page layout (D2-1, D2-6)', () => {
	test('a fund shows its top holdings in the main column and folds the rest', async ({ page }) => {
		await page.goto(AV + '/companies/ICLN');
		const holdings = page.locator('.main').getByTestId('fund-holdings');
		await expect(holdings).toBeVisible();
		const shown = holdings.locator('> ul.holdings li');
		expect(await shown.count()).toBeLessThanOrEqual(8);
		const more = holdings.getByTestId('more-holdings');
		if (await more.count()) {
			await expect(more.locator('summary')).toHaveText(/^Show the \d+ other holdings$/);
			await expect(more.locator('li').first()).toBeHidden();
		}
		await expect(holdings.getByTestId('fund-source')).toContainText('Holdings as of');
		// The fund panel speaks of Leyden's list and the issuer, not of an annual report or analysts.
		const panelNote = page.locator('.side > [data-testid="source-note"]');
		await expect(panelNote).toContainText("Leyden's company list");
		await expect(panelNote).not.toContainText(/annual report|analyst/);
	});

	test('without a price chart a company shows its countries in the main column', async ({ page }) => {
		await page.goto(AV + '/companies/VWS');
		await expect(page.locator('.main').getByTestId('countries')).toBeVisible();
		await page.goto('/companies/VWS');
		await expect(page.locator('.side').getByTestId('countries')).toBeVisible();
	});
});

test.describe('company pages', () => {
	test('a long list of other countries folds into a disclosure (D-5)', async ({ page }) => {
		await page.goto('/companies/VWS');
		const others = page.getByTestId('other-countries');
		await expect(others.locator('summary')).toHaveText(/^Show the \d+ other countries$/);
		// Right under the bars whose "other countries" row it opens, before their source note (D2-5).
		const split = page.getByTestId('split-shipped_gw_per_year');
		const below = (await split.locator('ul.bars').boundingBox())!;
		const note = (await split.getByTestId('source-note').boundingBox())!;
		const summary = (await others.locator('summary').boundingBox())!;
		expect(summary.y).toBeGreaterThan(below.y);
		expect(summary.y).toBeLessThan(note.y);
		await expect(others.locator('.chip').first()).toBeHidden();
		expect((await others.locator('summary').boundingBox())!.height).toBeGreaterThanOrEqual(44);
		await others.locator('summary').click();
		await expect(others.locator('.chip').first()).toBeVisible();
		// A short list stays as chips.
		await page.goto('/companies/FSLR');
		await expect(page.getByTestId('other-countries')).toHaveCount(0);
		await expect(page.getByTestId('countries').locator('.chip').first()).toBeVisible();
	});

	test('section labels are headings on the companies, company and fund pages (U-11)', async ({ page }) => {
		await page.goto('/companies');
		await expect(page.getByRole('heading', { level: 2, name: 'Watchlist' })).toBeVisible();
		await page.goto('/companies/FSLR');
		for (const name of ['Share price', /^Analyst ratings/, '12-month price targets', 'Countries active']) await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
		await page.goto('/companies/ICLN');
		for (const name of ['Look-through holdings', /^By area/, 'By region, whole fund']) await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
	});
});

test.describe('companies scatter', () => {
	test('says how many companies it shows, labels the largest by name without overlap and uses a square-root axis (D-17, D2-8)', async ({ page, isMobile }) => {
		await page.goto('/companies');
		await expect(page.getByTestId('scatter-count')).toHaveText(/^Shows \d+ of \d+ companies/);
		const labels = page.getByTestId('scatter-label');
		await expect(labels.first()).toBeVisible();
		// The server renders at a default width; the count settles once the chart knows its own width.
		await expect.poll(() => labels.count()).toBeLessThanOrEqual(isMobile ? 2 : 4);
		const boxes = await Promise.all((await labels.all()).map((l) => l.boundingBox()));
		for (const [i, a] of boxes.entries())
			for (const b of boxes.slice(i + 1)) expect(a!.x + a!.width <= b!.x || b!.x + b!.width <= a!.x || a!.y + a!.height <= b!.y || b!.y + b!.height <= a!.y).toBe(true);
		await expect(page.getByTestId('scatter')).toContainText('square-root scale');
		await page.goto(AV + '/companies');
		await expect(page.getByTestId('scatter-count')).toHaveText(/^Shows 1 of \d+ companies: the rest have no analyst target or market value, no sourced pipeline, or build no pipeline of their own\.$/);
		await expect(labels).toHaveText(['First Solar']);
	});
});

test.describe('analyst panel', () => {
	test('ratings are plain counts in one neutral hue, with no verdict (I-8)', async ({ page }) => {
		await page.goto(AV + '/companies/FSLR');
		const ratings = page.getByTestId('ratings');
		await expect(ratings.getByTestId('rating-counts')).toHaveText(/^\d+ of 28 analysts rate it buy, \d+ hold, \d+ sell\. From left: buy, hold, sell\.$/);
		await expect(ratings).not.toContainText(/consensus/i);
		await expect(ratings.locator('strong')).toHaveCount(0);
		const fills = await ratings.locator('rect').evaluateAll((rs) => rs.map((r) => r.getAttribute('fill')));
		for (const f of fills) expect(['#1C6B3C', '#A43A0C', '#B3261E']).not.toContain(f);
	});

	test('the target strip caption says what the tick is (D-16)', async ({ page }) => {
		await page.goto(AV + '/companies/FSLR');
		await expect(page.getByTestId('targets').locator('.meta')).toHaveText(/^Mean \$[\d,.]+ \(line\) · ring = price now$/);
		await page.goto('/companies/FSLR');
		await expect(page.getByTestId('targets').locator('.meta')).toContainText('(line)');
	});
});

test('the masthead home link is only as wide as the wordmark (D-13)', async ({ page }) => {
	await page.goto('/sources');
	const link = page.locator('header a.title');
	const a = (await link.boundingBox())!;
	const mark = (await link.locator('svg').boundingBox())!;
	expect(a.width).toBeLessThan(mark.width + 2);
	expect(a.height).toBeGreaterThanOrEqual(44);
	const vw = page.viewportSize()!.width;
	expect(Math.abs(a.x + a.width / 2 - vw / 2)).toBeLessThan(2);
});

test.describe('sources and methods', () => {
	test('sources are grouped, titles underline on hover only and have tall tap targets (D-14)', async ({ page }) => {
		await page.goto('/sources');
		await expect(page.locator('#sources h2.group')).toHaveText(['Datasets', 'Company reports', 'Fund holdings', 'Market data']);
		const irena = page.locator('#sources li', { hasText: 'IRENA' }).first();
		await expect(irena).toContainText('Published 2026');
		const title = irena.locator('a.title');
		await expect(title).toHaveCSS('text-decoration-line', 'none');
		expect((await title.boundingBox())!.height).toBeGreaterThanOrEqual(24);
		await title.hover();
		await expect(title).toHaveCSS('text-decoration-line', 'underline');
		// Footnote numbers still lead to their entries.
		await expect(page.locator('#src-1')).toHaveCount(1);
		await expect(page.getByTestId('src-market')).toBeVisible();
	});

	test('the methods come first, full width and readable, with an index under the lede (D4-3)', async ({ page, isMobile }) => {
		await page.goto('/sources');
		const index = page.getByTestId('sources-index');
		await expect(index.getByRole('link')).toHaveText(['Methods', 'Datasets', 'Company reports', 'Fund holdings', 'Market data']);
		for (const a of await index.getByRole('link').all()) expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44);
		const methods = page.locator('#methods');
		const first = page.locator('#sources h2.group').first();
		expect((await methods.boundingBox())!.y).toBeLessThan((await first.boundingBox())!.y);
		await expect(methods.locator('> p').first()).toHaveCSS('font-size', '16px');
		const cards = page.getByTestId('lookthrough-example').locator('.card');
		await expect(cards.locator('.kicker')).toHaveText(['An owner', 'A maker', 'A fund']);
		const ys = await cards.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
		// One row on desktop, stacked on phones.
		if (isMobile) expect(new Set(ys).size).toBe(3);
		else expect(new Set(ys).size).toBe(1);
		await index.getByRole('link', { name: 'Fund holdings' }).click();
		await expect(page.locator('#fund-holdings')).toBeInViewport();
	});

	test('the look-through method has an anchor and a worked example from sourced figures (I-5)', async ({ page }) => {
		await page.goto('/sources#methods-lookthrough');
		await expect(page.getByRole('heading', { name: 'Look-through and ranking' })).toBeInViewport();
		const ex = page.getByTestId('lookthrough-example');
		// The example states a stake, never a market value, so nothing unsourced is put on a real company.
		await expect(ex).toContainText('one millionth of NextEra Energy');
		// One millionth of the company: GW of the company are kW of the stake.
		await expect(ex).toContainText(`NextEra Energy owns ${plain(capacity(companyFigure('NEE', 'owned_gw')))}`);
		await expect(ex).toContainText(`${plain(power(companyFigure('NEE', 'owned_gw') * 1000))} of owned wind and solar`);
		// Owned capacity is wind and solar only; the target and the benchmark count all renewables (I4-3).
		await expect(page.locator('.methods')).toContainText('hydro, geothermal and bioenergy are left out');
		await expect(ex).toContainText(`${plain(power(companyFigure('FSLR', 'shipped_gw_per_year') * 1000))} shipped a year`);
		await expect(ex).not.toContainText('hypothetical');
		await expect(ex).toContainText('never added');
		// The ranking counts owned capacity only, per €1,000 of everything entered.
		await expect(ex).toContainText('per €1,000 of the whole portfolio entered');
		await expect(ex).toContainText('Makers’ shipments do not count');
		await expect(ex).toContainText('more debt or their price has fallen');
		await expect(ex).toContainText(`about ${plain(power(perPersonW(worldFigure('target'), worldFigure('population'))))} each`);
		await expect(ex).toContainText('still counts in the share of the portfolio in the transition');
		await expect(ex).toContainText('Not split by country');
		await expect(page.locator('.methods')).toContainText('20% for each of the five areas');
		await expect(page.locator('.methods')).toContainText('not a recommendation');
		// Figures count as reported; the basis tag only informs.
		await expect(page.locator('.methods')).toContainText('Figures count as reported');
		await expect(page.locator('.methods')).toContainText('do not follow share prices');
		await expect(page.locator('.methods')).toContainText('consolidated (it includes partners’ shares, so it can overstate a holder’s share)');
		for (const href of await ex.locator('sup a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))) expect(href).toMatch(/^\/sources#src-\d+$/);
	});

	test('the ranking links to the method (I-5)', async ({ page }) => {
		// Without a database the ranking page shows only the "not set up" note.
		test.skip(!process.env.TEST_DATABASE_URL, 'Set TEST_DATABASE_URL to a Postgres database to run the account specs.');
		await page.goto('/ranking');
		// Owned figures are wind and solar only, and the title says so (I4-3).
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Most wind and solar watts owned per €1,000 invested');
		await expect(page.getByTestId('ranking-measure')).toContainText('Figures count as each company reports them');
		await expect(page.getByTestId('ranking-prices')).toContainText('do not follow share prices');
		// What raises the measure besides capacity, in neutral words (I4-2).
		await expect(page.getByTestId('ranking-prices')).toContainText('not value for money');
		await expect(page.getByTestId('ranking-measure')).not.toContainText('left out, and so are consolidated');
		// A column, not a line across the whole page (D3-3).
		expect((await page.getByTestId('ranking-measure').boundingBox())!.width).toBeLessThanOrEqual(720);
		await page.getByTestId('ranking-measure').getByTestId('methods-link').click();
		await expect(page).toHaveURL(/\/sources#methods-lookthrough$/);
		await expect(page.getByRole('heading', { name: 'Look-through and ranking' })).toBeInViewport();
	});

	test('the portfolio links to the method (I-5)', async ({ page }) => {
		await page.goto('/portfolio');
		await expect(async () => {
			await page.getByRole('button', { name: 'Load demo portfolio' }).click({ timeout: 1000 });
			await expect(page.getByTestId('owned-w')).toBeVisible({ timeout: 1000 });
		}).toPass();
		await page.getByTestId('lookthrough').getByTestId('methods-link').click();
		await expect(page).toHaveURL(/\/sources#methods-lookthrough$/);
		await expect(page.getByRole('heading', { name: 'Look-through and ranking' })).toBeInViewport();
	});
});

test.describe('error page', () => {
	test('an unknown address gets a styled page with ways back (D-2)', async ({ page }) => {
		const res = await page.goto('/no-such-page');
		expect(res?.status()).toBe(404);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
		await expect(page.getByTestId('error-page')).toContainText('Error 404');
		const ways = page.getByRole('navigation', { name: 'Ways back' });
		await expect(ways.getByRole('link')).toHaveText(['Home', 'Companies', 'Sources and methods']);
		for (const a of await ways.getByRole('link').all()) expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44);
		// The site's header and footer stay, so the menu is there too.
		await expect(page.getByRole('navigation', { name: 'Footer' })).toBeVisible();
	});

	test('an unknown ticker names it and links to all companies (D-2)', async ({ page }) => {
		const res = await page.goto('/companies/XXXX');
		expect(res?.status()).toBe(404);
		await expect(page.getByRole('main')).toContainText('No listed company or fund with the ticker XXXX');
		await page.getByRole('navigation', { name: 'Ways back' }).getByRole('link', { name: 'All companies' }).click();
		await expect(page).toHaveURL(/\/companies$/);
	});
});
