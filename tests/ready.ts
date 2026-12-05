import { expect, type Page } from '@playwright/test';

/** Waits until the home page has hydrated: the globe draws only after its component has mounted. */
export async function globeReady(page: Page) {
	await expect.poll(() => page.locator('#map canvas').evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(0);
}
