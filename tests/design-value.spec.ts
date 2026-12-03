import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';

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

test('home: Sources has the 3px rule across the page, and a line leads to the portfolio', async ({ page }) => {
	await page.goto('/');
	const sources = page.locator('#sources');
	await expect(sources).toHaveCSS('border-top-width', '3px');
	const pace = (await page.locator('#pace').boundingBox())!;
	expect((await sources.boundingBox())!.width).toBeCloseTo(pace.width, 0);

	const bridge = page.getByTestId('portfolio-bridge');
	await expect(bridge).toHaveText('How much of this do you own? Enter a portfolio. Signed out, nothing leaves your browser.');
	await bridge.getByRole('link').click();
	await expect(page).toHaveURL(/\/portfolio$/);
});

test('page heads share their top spacing and h1 size', async ({ page }) => {
	const heads: { y: number; size: string }[] = [];
	for (const path of ['/companies', '/portfolio', '/ranking', '/account']) {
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
	const allowed = isMobile ? /^· (Target \+15%|2030 \+60%|Neither)$/ : /^· (Analyst target ≥15% above price|2030 projection ≥60%|Neither)$/;
	for (const b of badges) expect(b.replace(/\s+/g, ' ').trim()).toMatch(allowed);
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
	const big = (await page.getByTestId('built-w').boundingBox())!;
	const banner = (await panel.getByTestId('mock-banner').boundingBox())!;
	expect(banner.y - (big.y + big.height)).toBeLessThan(120);
	await expect(page.getByTestId('benchmark-framing')).toHaveText(
		"Your look-through share of built capacity, compared with an equal share of the 2030 target per person. Most of the world's capacity is not owned through listed shares."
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
