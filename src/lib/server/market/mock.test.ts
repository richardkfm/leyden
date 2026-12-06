import { describe, expect, it } from 'vitest';
import type { Company } from '#lib/data.ts';
import { FUNDAMENTALS_PER_USD, MockProvider } from './mock.ts';

const c: Company = { ticker: 'VWS', name: 'Vestas', exchange: 'Copenhagen', currency: 'DKK', group: 'win', role: '', countries: ['208'], sourceId: 's' };

describe('MockProvider', () => {
	const p = new MockProvider('2026-12-03');
	it('covers every listing', () => {
		expect(p.covers()).toBe(true);
	});
	it('is deterministic', async () => {
		expect(await p.snapshot(c)).toEqual(await new MockProvider('2026-12-03').snapshot(c));
	});
	it('history ends at the snapshot price on the as-of date, on weekdays only', async () => {
		const [s, h] = await Promise.all([p.snapshot(c), p.history(c, 260)]);
		expect(h).toHaveLength(260);
		expect(h.at(-1)).toEqual({ date: '2026-12-03', close: s.price });
		expect(h.every((x) => ![0, 6].includes(new Date(x.date + 'T00:00:00Z').getUTCDay()))).toBe(true);
	});
	it('gives sane analyst figures', async () => {
		const s = await p.snapshot(c);
		const k = s.consensus!;
		expect(k.buy + k.hold + k.sell).toBe(k.analysts);
		expect(k.targetLow!).toBeLessThan(k.targetMean);
		expect(k.targetMean).toBeLessThan(k.targetHigh!);
		expect(s.marketCapUsdBn).toBeGreaterThan(0);
	});
	it('scales fundamentals with market value', async () => {
		for (const group of ['own', 'sol', 'win', 'sto', 'grid'] as const) {
			for (const ticker of ['A', 'B', 'C', 'D', 'E', 'F']) {
				const s = await p.snapshot({ ...c, ticker, group });
				const cap = s.marketCapUsdBn!;
				const [wLo, wHi] = FUNDAMENTALS_PER_USD[group].w, [hLo, hHi] = FUNDAMENTALS_PER_USD[group].wh;
				// GW per $ bn is W per $. Rounding to one decimal moves small values a little.
				const slack = 0.05 / cap + 0.01;
				expect(s.builtGw! / cap).toBeGreaterThanOrEqual(wLo - slack);
				expect(s.builtGw! / cap).toBeLessThanOrEqual(wHi + slack);
				expect(s.storageGwhPerYear! / cap).toBeGreaterThanOrEqual(hLo - slack);
				expect(s.storageGwhPerYear! / cap).toBeLessThanOrEqual(hHi + slack);
			}
		}
	});
	it('follows the rules real figures follow: 0 where a figure does not apply to the group', async () => {
		const snap = (group: Company['group']) => p.snapshot({ ...c, ticker: 'X' + group, group });
		const [own, sol, win, sto, grid] = await Promise.all((['own', 'sol', 'win', 'sto', 'grid'] as const).map(snap));
		expect([own.storageGwhPerYear, win.storageGwhPerYear]).toEqual([0, 0]);
		expect([sto.pipelineGw, grid.pipelineGw, sto.builtGw, grid.builtGw, grid.storageGwhPerYear]).toEqual([0, 0, 0, 0, 0]);
		for (const s of [own, sol, win]) expect(s.builtGw).toBeGreaterThan(0);
		expect(sto.storageGwhPerYear).toBeGreaterThan(0);
	});
});
