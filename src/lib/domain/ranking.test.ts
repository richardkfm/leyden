import { describe, expect, it } from 'vitest';
import { competitionRanks, histogram, mixPercent, rankingRows, sortRanking, standing, toPublicEntry } from './ranking.ts';

describe('toPublicEntry', () => {
	// Everything a server might have at hand when building an entry.
	const user = {
		id: '6f1e2a7c-1111-4222-8333-444455556666',
		email: 'secret.person@example.org',
		handle: 'ana',
		isPublic: true,
		showMix: true,
		createdAt: new Date()
	};
	const lt = {
		total: 123456.78,
		transition: 100000,
		ownedW: 98765.4,
		shippedWPerYear: 4321,
		pipelineW: 5,
		storageWhPerYear: 6,
		byArea: { sol: 50000, win: 25000, sto: 12500, grid: 12500, own: 0 },
		regions: { '156': 0.5, '840': 0.5, EU: 0, '356': 0, R: 0 },
		byHorizon: { quick: 1, long: 2, steady: 3, other: 23456.78 },
		wattsPer1000Eur: 812.6,
		perHolding: [{ kind: 'company', reason: null, ownedW: 98765.4, shippedWPerYear: 4321, pipelineW: 5, storageWhPerYear: 6 }],
		noMarketValue: { count: 1, amount: 4242.42, uncovered: { count: 1, amount: 4242.42, exchanges: ['Copenhagen'] } },
		unsplit: 0.1
	};
	const portfolio = { currency: 'USD', holdings: [{ ticker: 'NEE', amount: 123456.78 }] };

	it('keeps only handle, rounded watts and mix in whole percent', () => {
		const e = toPublicEntry({ ...user, ...portfolio }, { ...lt, ...portfolio });
		expect(e).toEqual({ handle: 'ana', wattsPer1000Eur: 813, mix: { sol: 50, win: 25, sto: 13, grid: 12, own: 0 } });
		expect(Object.keys(e).sort()).toEqual(['handle', 'mix', 'wattsPer1000Eur']);
	});

	it('drops every private field', () => {
		const json = JSON.stringify(toPublicEntry({ ...user, ...portfolio }, { ...lt, ...portfolio }));
		for (const leak of [user.id, user.email, 'email', '"id"', '123456', '98765', '100000', '23456', 'NEE', 'USD', 'EUR', 'holdings', 'total', 'currency', 'amount', 'createdAt', 'isPublic', '4321', '4242', 'perHolding', 'noMarketValue', 'shipped', 'owned']) {
			expect(json).not.toContain(leak);
		}
	});

	it('hides the mix unless the user shows it', () => {
		expect(toPublicEntry({ ...user, showMix: false }, lt).mix).toBeNull();
	});

	it('never emits a non-number', () => {
		expect(toPublicEntry(user, { ...lt, wattsPer1000Eur: NaN }).wattsPer1000Eur).toBe(0);
	});
});

describe('mixPercent', () => {
	it('adds up to exactly 100', () => {
		const m = mixPercent({ sol: 1, win: 1, sto: 1, grid: 0, own: 0 })!;
		expect(Object.values(m).reduce((a, b) => a + b, 0)).toBe(100);
		expect(m).toEqual({ sol: 34, win: 33, sto: 33, grid: 0, own: 0 });
	});
	it('is null for an empty mix', () => expect(mixPercent({ sol: 0, win: 0, sto: 0, grid: 0, own: 0 })).toBeNull());
});

describe('sortRanking', () => {
	it('sorts by watts, then handle', () => {
		const s = sortRanking([
			{ handle: 'b', wattsPer1000Eur: 5, mix: null },
			{ handle: 'a', wattsPer1000Eur: 5, mix: null },
			{ handle: 'c', wattsPer1000Eur: 9, mix: null }
		]);
		expect(s.map((e) => e.handle)).toEqual(['c', 'a', 'b']);
	});
});

describe('histogram', () => {
	it('uses a readable upper edge and counts every value', () => {
		const h = histogram([0, 10, 999, 1000, 1700], 20);
		expect(h.max).toBe(2000);
		expect(h.step).toBe(100);
		expect(h.counts.reduce((a, b) => a + b, 0)).toBe(5);
		expect(h.counts[0]).toBe(2);
		expect(h.counts[17]).toBe(1);
	});
	it('handles no values', () => expect(histogram([]).counts.every((c) => c === 0)).toBe(true));
	it.each([
		[0, 1],
		[7, 7.5],
		[9, 10],
		[120, 150],
		[1200, 1500],
		[2069, 2500],
		[3000, 3000],
		[3100, 4000],
		[5200, 7500]
	])('the axis of %d ends at %d', (v, out) => expect(histogram([v]).max).toBe(out));
});

describe('rankingRows', () => {
	const e = (handle: string, w: number) => ({ handle, wattsPer1000Eur: w, mix: null });
	const top = [e('a', 9), e('b', 9), e('c', 5)];
	it('ranks the top with ties and marks the viewer', () => {
		expect(rankingRows(top, top[2], 3).map((r) => [r.rank, r.entry.handle, r.me, r.gap])).toEqual([[1, 'a', false, false], [1, 'b', false, false], [3, 'c', true, false]]);
	});
	it('adds the viewer below the top, with a gap only when ranks are skipped', () => {
		expect(rankingRows(top, e('me', 4), 4).at(-1)).toMatchObject({ rank: 4, me: true, gap: false });
		expect(rankingRows(top, e('me', 1), 12).at(-1)).toMatchObject({ rank: 12, me: true, gap: true });
		expect(rankingRows(top, null, null)).toHaveLength(3);
	});
});

describe('competitionRanks and standing', () => {
	it('gives equal values the same rank', () => {
		expect(competitionRanks([500, 389, 389, 120, 120, 120, 5])).toEqual([1, 2, 2, 4, 4, 4, 7]);
		expect(competitionRanks([])).toEqual([]);
	});
	it('counts ties and lower values, never "better than" the tied', () => {
		expect(standing([389, 389], 389)).toEqual({ rank: 1, tiedWith: 1, betterThanPct: 0 });
		expect(standing([500, 389, 389, 100], 389)).toEqual({ rank: 2, tiedWith: 1, betterThanPct: 33 });
		expect(standing([42], 42)).toEqual({ rank: 1, tiedWith: 0, betterThanPct: null });
	});
});
