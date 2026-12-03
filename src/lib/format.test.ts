import { describe, expect, it } from 'vitest';
import { day, money, num, signedPct } from './format.ts';

describe('format', () => {
	it('formats prices in their currency', () => {
		expect(money(123.456, 'USD')).toBe('$123.46');
		expect(money(312000, 'KRW')).toBe('₩312,000');
		expect(money(81.5, 'DKK')).toMatch(/^DKK\s81\.50$/);
	});
	it('signs percentages', () => {
		expect(signedPct(12.34)).toBe('+12.3%');
		expect(signedPct(-4)).toBe('-4.0%');
		expect(signedPct(-0.01)).toBe('0.0%');
	});
	it('formats numbers and dates', () => {
		expect(num(5155)).toBe('5,155');
		expect(day('2026-12-03')).toBe('3 Dec 2026');
	});
});
