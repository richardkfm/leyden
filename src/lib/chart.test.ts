import { describe, expect, it } from 'vitest';
import { arcPath, innerTicks, linear, linePath, nearestIndex, niceTicks, thin, ticksUpTo } from './chart.ts';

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
		expect([1, 2, 2.5, 5]).toContain(step);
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
