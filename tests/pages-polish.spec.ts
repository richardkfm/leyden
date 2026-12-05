import { expect, test, type Locator } from '@playwright/test';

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
});
