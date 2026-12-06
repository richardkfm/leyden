import { expect, type Page } from '@playwright/test';

/** Waits until the home page has hydrated: the globe draws only after its component has mounted. */
export async function globeReady(page: Page) {
	await expect.poll(() => page.locator('#map canvas').evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(0);
}

/** Waits for `n` animation frames: long enough for anything animated to have moved. */
export async function frames(page: Page, n: number) {
	await page.evaluate(
		(count) =>
			new Promise<void>((done) => {
				let left = count;
				const step = () => (--left > 0 ? requestAnimationFrame(step) : done());
				requestAnimationFrame(step);
			}),
		n
	);
}
