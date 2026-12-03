import { describe, expect, it } from 'vitest';
import type { Company } from '#lib/data.ts';
import { MockProvider } from './mock.ts';

const c: Company = { ticker: 'VWS', name: 'Vestas', exchange: 'Copenhagen', currency: 'DKK', group: 'win', role: '', countries: ['208'], sourceId: 's' };

describe('MockProvider', () => {
	const p = new MockProvider('2026-12-03');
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
		expect(k.targetLow).toBeLessThan(k.targetMean);
		expect(k.targetMean).toBeLessThan(k.targetHigh);
		expect(s.marketCapUsdBn).toBeGreaterThan(0);
	});
});
