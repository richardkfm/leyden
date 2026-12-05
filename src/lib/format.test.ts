import { describe, expect, it } from 'vitest';
import { axisMoney, capacity, day, money, num, percents, signedPct, usdBn } from './format.ts';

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
	it('gives GW with one decimal from 1 GW up', () => {
		expect(capacity(10.814)).toBe('10.8 GW');
		expect(capacity(1)).toBe('1.0 GW');
		expect(capacity(2258.4)).toBe('2,258.4 GW');
		expect(capacity(0)).toBe('0.0 GW');
		expect(capacity(60, 'GWh')).toBe('60.0 GWh');
	});
	it('gives whole MW below 1 GW, so small figures never read as zero', () => {
		expect(capacity(0.99)).toBe('990 MW');
		expect(capacity(0.351)).toBe('351 MW');
		expect(capacity(0.032)).toBe('32 MW');
		expect(capacity(0.005)).toBe('5 MW');
		expect(capacity(0.4, 'GWh')).toBe('400 MWh');
	});
	it('rounds up into GW rather than printing 1,000 MW, and marks less than 1 MW', () => {
		expect(capacity(0.9996)).toBe('1.0 GW');
		expect(capacity(0.0004)).toBe('< 1 MW');
	});
});

describe('percents', () => {
	it('uses one precision for the whole list', () => {
		expect(percents([0.104, 0.05, 0.07])).toEqual(['10%', '5%', '7%']);
		expect(percents([0.104, 0.003])).toEqual(['10.4%', '0.3%']);
		expect(percents([0, 1])).toEqual(['0%', '100%']);
	});
});

describe('usdBn', () => {
	it('gives billions of dollars with one decimal', () => {
		expect(usdBn(15.94)).toBe('$15.9 bn');
		expect(usdBn(1234.5)).toBe('$1,234.5 bn');
	});
});
