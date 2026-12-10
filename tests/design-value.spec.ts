import { randomBytes } from 'node:crypto';
import { expect, test, type Locator } from '@playwright/test';

const DB = process.env.TEST_DATABASE_URL;
const NAVY = 'rgb(18, 50, 79)';
const ACCENT = 'rgb(245, 155, 91)';
const randomIp = () => `10.${[1, 2, 3].map(() => Math.floor(Math.random() * 250) + 1).join('.')}`;

test('focus ring is navy on light pages and orange only in the dark hero', async ({ page }) => {
	await page.goto('/companies');
	await page.getByLabel('Country where companies are active').focus();
	await expect(page.getByLabel('Country where companies are active')).toHaveCSS('outline-color', NAVY);

	await page.goto('/');
	const built = page.getByRole('group', { name: 'Map layer' }).getByRole('button', { name: 'Built' });
	await built.focus();
	await expect(built).toHaveCSS('outline-color', ACCENT);
	await page.getByRole('link', { name: 'Enter a portfolio' }).focus();
	await expect(page.getByRole('link', { name: 'Enter a portfolio' })).toHaveCSS('outline-color', NAVY);
});

test('sources have their own page; on home a line leads to the portfolio', async ({ page }) => {
	await page.goto('/sources');
	await expect(page.locator('#sources #methods')).toHaveCSS('border-top-width', '3px');
	await page.goto('/');
	await expect(page.locator('#sources')).toHaveCount(0);

	const bridge = page.getByTestId('portfolio-bridge');
	await expect(bridge).toHaveText('How much of this do you own? Enter a portfolio. Signed out, nothing leaves your browser.');
	await bridge.getByRole('link').click();
	await expect(page).toHaveURL(/\/portfolio$/);
});

test('page heads share their top spacing and h1 size', async ({ page }) => {
	const heads: { y: number; size: string }[] = [];
	for (const path of ['/companies', '/portfolio', '/ranking', '/account', '/sources']) {
		await page.goto(path);
		const kicker = page.locator('main .kicker').first();
		heads.push({
			y: (await kicker.boundingBox())!.y,
			size: await page.getByRole('heading', { level: 1 }).evaluate((h) => getComputedStyle(h).fontSize)
		});
	}
	const ys = heads.map((h) => h.y);
	expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(2);
	expect(new Set(heads.map((h) => h.size)).size).toBe(1);
});

test('one type scale: only the shared sizes and weights 400 and 600', async ({ page }) => {
	const SIZES = new Set(['12px', '14px', '16px', '20px', '28px', '48px']);
	for (const path of ['/', '/companies', '/companies/VWS', '/portfolio', '/ranking', '/account', '/sources']) {
		await page.goto(path);
		const used = await page.evaluate(() => {
			const out: { size: string; weight: string; tag: string; text: string }[] = [];
			for (const el of document.querySelectorAll('body *:not(script):not(style):not(svg *)')) {
				const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
				if (!own || !(el as HTMLElement).offsetParent) continue;
				const cs = getComputedStyle(el);
				out.push({ size: cs.fontSize, weight: cs.fontWeight, tag: el.tagName, text: el.textContent!.trim().slice(0, 30) });
			}
			return out;
		});
		// Page titles scale with the viewport between 32 and 44px. The masthead is an SVG, not text.
		const off = used.filter((u) => !SIZES.has(u.size) && u.tag !== 'H1');
		expect(off, path).toEqual([]);
		expect(used.filter((u) => u.weight !== '400' && u.weight !== '600'), path).toEqual([]);
	}
});

test('the dark footer carries the site menu with 44px targets', async ({ page }) => {
	await page.goto('/companies');
	// The header lists pages only, on one row; the home page's sections are in its own index and in the footer.
	const nav = page.getByRole('navigation', { name: 'Sections' });
	await expect(nav.getByRole('link')).toHaveText(['World', 'Companies', /^(Your portfolio|Portfolio)$/, ...(DB ? ['Ranking'] : []), 'Sources'], { useInnerText: true });
	await expect(nav.getByRole('link', { name: 'Your portfolio' })).toHaveCount(1);
	await expect(nav.getByRole('link', { name: 'Companies' })).toHaveAttribute('aria-current', 'page');
	await expect(nav.getByRole('link', { name: 'World' })).not.toHaveAttribute('aria-current', 'page');
	const tops = await nav.getByRole('link').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
	expect(new Set(tops).size).toBe(1);
	for (const a of await nav.getByRole('link').all()) expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	expect(await nav.evaluate((n) => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(0);
	// On a phone the header takes under a fifth of the first screen (it was 190 of 839 px).
	const header = (await page.getByRole('banner').boundingBox())!;
	if (page.viewportSize()!.width <= 480) expect(header.y + header.height).toBeLessThanOrEqual(150);
	// Header, page and footer share one width.
	const pageW = (await page.locator('main .page').first().boundingBox())!.width;
	expect((await page.getByRole('banner').boundingBox())!.width).toBeCloseTo(pageW - (page.viewportSize()!.width <= 480 ? 32 : 48), 0);
	const footer = page.getByRole('contentinfo');
	await expect(footer).toHaveCSS('background-color', 'rgb(14, 22, 33)');
	const menu = footer.getByRole('navigation', { name: 'Footer' });
	// The ranking and the account are on the menu only where accounts are set up (a database).
	for (const name of ['World', 'Pace', 'Supply and demand', 'Companies', 'Your portfolio', ...(DB ? ['Ranking', 'Account'] : []), 'Sources and methods', 'Source code'])
		await expect(menu.getByRole('link', { name, exact: true })).toBeVisible();
	await expect(menu.getByRole('link', { name: 'Companies', exact: true })).toHaveAttribute('aria-current', 'page');
	for (const a of await menu.getByRole('link').all()) expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await menu.getByRole('link', { name: 'Sources and methods' }).click();
	await expect(page).toHaveURL(/\/sources$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Where the numbers come from');
});

test('the phone header strip fits on one line and keeps 44px targets', async ({ page, isMobile }) => {
	test.skip(!isMobile, 'phone header');
	await page.goto('/companies');
	const banner = page.getByRole('banner');
	expect((await banner.boundingBox())!.height).toBeLessThan(200);
	for (const a of await banner.getByRole('link').all()) {
		if (await a.isVisible()) expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	}
});

test('horizon labels are neutral and defined where they are used', async ({ page, isMobile }) => {
	await page.goto('/companies');
	const list = page.getByTestId('watchlist');
	await expect(list).not.toContainText(/Quick winner|Long play/);
	await expect(page.getByTestId('horizon-definition')).toContainText('Analyst target ≥15% above price: the mean 12-month analyst target');
	const badges = await page.getByTestId('horizon-badge').evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText));
	const allowed = isMobile ? /^(Target ≥15%|2030 ≥60%|Neither)$/ : /^(Analyst target ≥15% above price|2030 projection ≥60%|Neither)$/;
	for (const b of badges) expect(b.replace(/\s+/g, ' ').trim()).toMatch(allowed);
});

test('projection labels look the same on holding lines, the watchlist and company facts', async ({ page }) => {
	const style = (l: Locator) => l.evaluateAll((els) => [...new Set(els.map((e) => `${getComputedStyle(e).color} ${getComputedStyle(e).fontWeight}`))]);
	await page.goto('/companies');
	const watchlist = await style(page.getByTestId('horizon-badge'));
	expect(watchlist).toHaveLength(1);
	await page.goto('/companies/VWS');
	expect(await style(page.locator('.facts dd.projection'))).toEqual(watchlist);
	await page.goto('/portfolio');
	await page.getByRole('button', { name: 'Load demo portfolio' }).click();
	const labels = page.getByTestId('holding-badge').filter({ hasText: /Analyst target|Target ≥15%|2030|Neither/ });
	await expect(labels).not.toHaveCount(0);
	expect(await style(labels)).toEqual(watchlist);
	// The projections bar uses no group colour and not the link navy.
	const fills = await page.getByTestId('horizon').locator('.bar > div').evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor));
	expect(fills).not.toContain(NAVY);
});

test('the donut centre text stays on the type scale at any width', async ({ page }) => {
	await page.goto('/#mix');
	const mix = page.getByTestId('chart-mix');
	const size = (id: string) => mix.getByTestId(id).evaluate((e) => getComputedStyle(e).fontSize);
	expect(await size('donut-label')).toBe('14px');
	expect(await size('donut-value')).toBe('20px');
});

test('fund page says how much of the fund is looked through', async ({ page }) => {
	await page.goto('/companies/ICLN');
	await expect(page.getByTestId('fund-coverage')).toHaveText("Looked through: 36% of ICLN's weight; the rest is not counted.");
	await expect(page.getByTestId('mock-banner')).toContainText('Demo market data');
});

test('portfolio: coverage per fund, benchmark framing and the demo banner beside the headline', async ({ page }) => {
	await page.goto('/portfolio');
	await page.getByRole('button', { name: 'Load demo portfolio' }).click();
	const panel = page.getByTestId('lookthrough');
	await expect(panel.getByTestId('mock-banner')).toBeVisible();
	const big = (await page.getByTestId('owned-w').boundingBox())!;
	const banner = (await panel.getByTestId('mock-banner').boundingBox())!;
	expect(banner.y - (big.y + big.height)).toBeLessThan(120);
	await expect(page.getByTestId('benchmark-framing')).toHaveText(
		"Your look-through share of the wind and solar the companies own, compared with an equal share of the 2030 target per person, which also counts hydro, geothermal and bioenergy. Most of the world's capacity is not owned through listed shares."
	);

	await page.getByLabel('Add a stock or fund').selectOption('ICLN');
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(panel.getByTestId('fund-coverage')).toContainText("Looked through: 36% of ICLN's weight; the rest is not counted.");
	await expect(page.getByTestId('horizon')).not.toContainText(/Quick winner|Long play/);
});

test.describe('accounts', () => {
	test.skip(!DB, 'Set TEST_DATABASE_URL to a Postgres database to run the account specs.');

	test.beforeEach(async ({ page }) => {
		await page.setExtraHTTPHeaders({ 'x-forwarded-for': randomIp() });
	});

	test('signed out, the ranking invites to sign in and the header marks /account', async ({ page }) => {
		await page.goto('/ranking');
		const join = page.getByTestId('ranking-join');
		await expect(join).toContainText('Sign in to join the ranking.');
		const btn = join.getByRole('link', { name: 'Sign in' });
		expect((await btn.boundingBox())!.height).toBeGreaterThanOrEqual(44);
		await expect(page.getByRole('banner').getByRole('link', { name: 'Sign in' })).not.toHaveAttribute('aria-current', 'page');
		await btn.click();
		await expect(page).toHaveURL(/\/account$/);
		await expect(page.getByRole('banner').getByRole('link', { name: 'Sign in' })).toHaveAttribute('aria-current', 'page');
	});

	test('sign-in fields are 16px and "Use another address" is a 44px target', async ({ page }) => {
		await page.goto('/account');
		await expect(page.getByLabel('Email')).toHaveCSS('font-size', '16px');
		await page.getByLabel('Email').fill(`other.${randomBytes(5).toString('hex')}@example.org`);
		await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
		const again = page.getByRole('link', { name: 'Use another address' });
		expect((await again.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	});
});

test('a source note link opens /sources with its entry highlighted', async ({ page }) => {
	await page.goto('/companies');
	const link = page.getByTestId('source-note').first().getByRole('link').first();
	const href = (await link.getAttribute('href'))!;
	await link.click();
	const anchor = href.slice(href.indexOf('#'));
	await expect(page).toHaveURL(new RegExp(`/sources${anchor}$`));
	const entry = page.locator(anchor);
	await expect(entry).toHaveCSS('background-color', 'rgb(243, 235, 221)');
	await expect(page.locator('#sources li.hit')).toHaveCount(1);
});

test('the rule above Scenario sits on the light page, clear of the dark hero', async ({ page }) => {
	await page.goto('/');
	const hero = (await page.locator('#map').boundingBox())!;
	const pace = (await page.locator('#pace').boundingBox())!;
	expect(pace.y - (hero.y + hero.height)).toBeGreaterThanOrEqual(24);
});
