import { describe, expect, it } from 'vitest';
import { addHolding, cleanAmount, convertHoldings, removeHolding, setAmount } from './holdings.ts';

const list = [{ ticker: 'NEE', amount: 100 }, { ticker: 'OTHER', amount: 50, label: 'Cash' }];

describe('holdings', () => {
	it('cleans amounts', () => {
		expect(cleanAmount(12.345)).toBe(12.35);
		expect(cleanAmount(-1)).toBe(0);
		expect(cleanAmount(NaN)).toBe(0);
		expect(cleanAmount(5e9)).toBe(1e9);
	});
	it('adds to an existing company but keeps other holdings separate', () => {
		expect(addHolding(list, { ticker: 'NEE', amount: 50 })[0]).toEqual({ ticker: 'NEE', amount: 150 });
		expect(addHolding(list, { ticker: 'OTHER', amount: 10, label: 'Gold' })).toHaveLength(3);
		expect(addHolding(list, { ticker: 'VWS', amount: 0 })).toBe(list);
	});
	it('sets and removes by position without changing the input', () => {
		expect(setAmount(list, 1, 75)[1]).toEqual({ ticker: 'OTHER', amount: 75, label: 'Cash' });
		expect(removeHolding(list, 0)).toEqual([list[1]]);
		expect(list[0].amount).toBe(100);
	});
	it('converts every amount between euros and dollars', () => {
		const usd = convertHoldings(list, 'EUR', 'USD', { EUR: 1, USD: 1.25 });
		expect(usd.map((h) => h.amount)).toEqual([125, 62.5]);
		expect(usd[1].label).toBe('Cash');
	});
});
