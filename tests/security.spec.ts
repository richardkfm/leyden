import { expect, test, type Page } from '@playwright/test';
import { globeReady } from './ready.ts';

/** Records Content-Security-Policy violations and requests that leave the site's own origin. */
function watch(page: Page, origin: string) {
	const violations: string[] = [];
	const offsite: string[] = [];
	page.on('console', (m) => {
		if (/Content.Security.Policy/i.test(m.text())) violations.push(m.text());
	});
	page.on('request', (r) => {
		const u = new URL(r.url());
		if (u.protocol !== 'data:' && u.origin !== origin) offsite.push(r.url());
	});
	return { violations, offsite };
}

test('every page carries the CSP and the security headers', async ({ request }) => {
	for (const path of ['/', '/portfolio', '/account', '/api/ranking']) {
		const res = await request.get(path);
		expect(res.headers()['x-content-type-options'], path).toBe('nosniff');
		expect(res.headers()['referrer-policy'], path).toBe('same-origin');
	}
	const csp = (await request.get('/')).headers()['content-security-policy'];
	for (const d of ["default-src 'self'", "connect-src 'self'", "frame-ancestors 'none'", "form-action 'self'"]) expect(csp).toContain(d);
});

test('the site works under its CSP and makes no third-party request', async ({ page, baseURL }) => {
	const seen = watch(page, new URL(baseURL!).origin);
	await page.goto('/');
	await globeReady(page);
	expect(await page.locator('#map canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL().length)).toBeGreaterThan(1000);
	expect(await page.evaluate(() => document.fonts.check('16px "Libre Franklin"'))).toBe(true);
	await page.goto('/companies');
	await expect(page.locator('svg').first()).toBeVisible();
	await page.goto('/portfolio');
	await page.getByRole('button', { name: 'Load demo portfolio' }).click();
	await expect(page.getByRole('list', { name: 'Your holdings' }).getByRole('listitem')).toHaveCount(7);
	for (const path of ['/companies/VWS', '/sources', '/ranking', '/account']) {
		await page.goto(path);
		await page.evaluate(() => document.fonts.ready);
	}
	expect(seen.violations).toEqual([]);
	expect(seen.offsite).toEqual([]);
});
