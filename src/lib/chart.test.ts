import { describe, expect, it } from 'vitest';
import { arcPath, innerTicks, linear, linePath, nearestIndex, niceCeil, niceTicks, sqrtScale, sqrtTicks, thin, ticksUpTo } from './chart.ts';

describe('linear', () => {
	it('maps the domain onto the range, inverted axes included', () => {
		const y = linear([0, 10], [100, 0]);
		expect(y(0)).toBe(100);
		expect(y(5)).toBe(50);
		expect(linear([3, 3], [0, 1])(3)).toBe(0);
	});
});

describe('niceTicks', () => {
	it('covers the range with round steps', () => {
		expect(niceTicks(0, 12.32, 5)).toEqual([0, 5, 10, 15]);
		expect(niceTicks(0, 100, 5)).toEqual([0, 25, 50, 75, 100]);
		const t = niceTicks(0, 12.32, 6);
		expect(t[0]).toBe(0);
		expect(t.at(-1)!).toBeGreaterThanOrEqual(12.32);
		const step = t[1] - t[0];
		expect([1, 2, 2.5, 3, 5]).toContain(step);
	});
	it('handles negative ranges and decimals', () => {
		const t = niceTicks(-0.17, 0.42, 4);
		expect(t[0]).toBeLessThanOrEqual(-0.17);
		expect(t.at(-1)!).toBeGreaterThanOrEqual(0.42);
		expect(t).toContain(0);
	});
	it('returns the single value for an empty range', () => {
		expect(niceTicks(2, 2)).toEqual([2]);
	});
});

describe('niceCeil', () => {
	it.each([
		[11.5, 20],
		[2069, 2500],
		[30, 30],
		[0.42, 0.5],
		[0.29, 0.3],
		[9.99, 10],
		[0, 1]
	])('niceCeil(%d) = %d', (v, out) => expect(niceCeil(v)).toBe(out));
	it('takes its own step list', () => {
		expect(niceCeil(1100, [1, 1.5, 2])).toBe(1500);
	});
});

describe('ticksUpTo', () => {
	it('ends at the first round value above the top', () => {
		expect(ticksUpTo(11.2 * 1.03)).toEqual([0, 3, 6, 9, 12]);
		expect(ticksUpTo(100)).toEqual([0, 25, 50, 75, 100]);
		expect(ticksUpTo(0.42)).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5]);
		expect(ticksUpTo(0)).toEqual([0]);
	});
});

describe('innerTicks', () => {
	it('keeps only round ticks inside the domain', () => {
		const t = innerTicks(515 * 0.97, 590 * 1.03, 6);
		expect(t).toEqual([500, 525, 550, 575, 600]);
		expect(innerTicks(99.2, 100.1).length).toBeGreaterThanOrEqual(2);
	});
});

describe('paths', () => {
	it('draws a polyline', () => {
		expect(linePath([[0, 0], [1.25, 2]])).toBe('M0.0 0.0 L1.3 2.0');
	});
	it('draws a ring segment with the large-arc flag past half a turn', () => {
		expect(arcPath(0, 0, 1, 2, 0, Math.PI / 2)).toContain(' 0 0 1 ');
		expect(arcPath(0, 0, 1, 2, 0, Math.PI * 1.5)).toContain(' 0 1 1 ');
		expect(arcPath(0, 0, 1, 2, 0, Math.PI * 2)).not.toContain('NaN');
	});
});

describe('thin and nearestIndex', () => {
	it('keeps the last value', () => {
		const t = thin([1, 2, 3, 4, 5, 6, 7], 3);
		expect(t.at(-1)).toBe(7);
		expect(t.length).toBeLessThanOrEqual(4);
		expect(thin([1, 2], 5)).toEqual([1, 2]);
	});
	it('clamps the fraction', () => {
		expect(nearestIndex(-1, 10)).toBe(0);
		expect(nearestIndex(0.5, 11)).toBe(5);
		expect(nearestIndex(2, 10)).toBe(9);
	});
});

describe('sqrtScale and sqrtTicks', () => {
	it('maps by square root from 0 to max', () => {
		const x = sqrtScale(100, [0, 500]);
		expect(x(0)).toBe(0);
		expect(x(25)).toBe(250);
		expect(x(100)).toBe(500);
		expect(x(-3)).toBe(0);
	});
	it('gives round ticks at least minGap apart, always ending at max', () => {
		const x = sqrtScale(100, [0, 500]);
		const t = sqrtTicks(100, x, 40);
		expect(t[0]).toBe(0);
		expect(t[t.length - 1]).toBe(100);
		for (let i = 1; i < t.length; i++) expect(x(t[i]) - x(t[i - 1])).toBeGreaterThanOrEqual(40);
		expect(t).toEqual([0, 1, 5, 10, 20, 50, 100]);
		expect(sqrtTicks(80, sqrtScale(80, [0, 300]), 40)).toEqual([0, 2, 10, 20, 50, 80]);
	});
});
