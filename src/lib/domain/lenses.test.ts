import { describe, expect, it } from 'vitest';
import { domain, formatValue, mix, scale } from './lenses.ts';

describe('scale', () => {
	it('maps the ends to 0 and 1', () => {
		expect(scale(1, 1, 1000, true)).toBe(0);
		expect(scale(1000, 1, 1000, true)).toBe(1);
		expect(scale(10, 1, 1000, true)).toBeCloseTo(1 / 3);
		expect(scale(5, 0, 10, false)).toBe(0.5);
	});
	it('clamps out-of-range and non-positive log values', () => {
		expect(scale(-5, 1, 1000, true)).toBe(0);
		expect(scale(50, 0, 10, false)).toBe(1);
	});
	it('handles a flat domain', () => {
		expect(scale(3, 3, 3, false)).toBe(1);
	});
});

describe('domain', () => {
	it('uses min and max for log lenses', () => {
		expect(domain([5, 1, 300], true)).toEqual([1, 300]);
	});
	it('trims outliers for linear lenses', () => {
		const v = Array.from({ length: 101 }, (_, i) => i);
		v.push(10_000);
		const [lo, hi] = domain(v, false);
		expect(lo).toBeGreaterThanOrEqual(1);
		expect(hi).toBeLessThan(10_000);
	});
	it('returns a safe default when empty', () => {
		expect(domain([], true)).toEqual([0, 1]);
	});
});

describe('formatValue and mix', () => {
	it('formats GW by size', () => {
		expect(formatValue(2258.016, 'GW')).toBe('2,258 GW');
		expect(formatValue(21.47, 'GW')).toBe('21.5 GW');
		expect(formatValue(-0.25, 'GW')).toBe('-0.250 GW');
	});
	it('signs growth', () => {
		expect(formatValue(4.78, '% a year')).toBe('+4.8% a year');
		expect(formatValue(-0.3, '% a year')).toBe('-0.3% a year');
	});
	it('interpolates colours', () => {
		expect(mix([0, 0, 0], [100, 200, 255], 0.5)).toBe('rgb(50,100,128)');
	});
});
