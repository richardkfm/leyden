import { describe, expect, it } from 'vitest';
import { axisMoney, capacity, day, money, num, signedPct } from './format.ts';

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

describe('axisMoney', () => {
	const nb = (s: string) => s.replace(/\u00a0/g, ' ');
	it('drops needless decimals and keeps the ones the ticks need', () => {
		expect(axisMoney([500, 550, 600], 'DKK').map(nb)).toEqual(['DKK 500', 'DKK 550', 'DKK 600']);
		expect(axisMoney([10, 12.5, 15], 'USD')).toEqual(['$10.0', '$12.5', '$15.0']);
		expect(axisMoney([0.25, 0.5], 'USD')).toEqual(['$0.25', '$0.50']);
	});
	it('shortens large values', () => {
		expect(axisMoney([400_000, 450_000], 'KRW')).toEqual(['₩400k', '₩450k']);
		expect(axisMoney([1_250_000], 'KRW')).toEqual(['₩1.25M']);
	});
});

describe('capacity', () => {
	it('keeps small figures from reading as zero', () => {
		expect(capacity(10.814)).toBe('10.8');
		expect(capacity(0.351)).toBe('0.35');
		expect(capacity(0.032)).toBe('0.032');
		expect(capacity(0.005)).toBe('0.005');
		expect(capacity(0)).toBe('0.0');
	});
});
