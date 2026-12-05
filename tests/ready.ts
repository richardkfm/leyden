import { expect, type Page } from '@playwright/test';

/**
 * Waits until the home page has hydrated: the globe draws only after its component has mounted. A choice made in
 * the country list or the layer buttons before that is lost when the page hydrates, which made tests flaky under load.
 */
export async function globeReady(page: Page) {
	await expect.poll(() => page.locator('#map canvas').evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(0);
}
