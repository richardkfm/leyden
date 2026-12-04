import { describe, expect, it } from 'vitest';
import { MAX_AMOUNT } from '../portfolio.ts';
import { addHolding, amountText, checkAmount, convertHoldings, removeHolding, setAmount } from './holdings.ts';

const list = [{ ticker: 'NEE', amount: 100 }, { ticker: 'OTHER', amount: 50, label: 'Cash' }];

describe('checkAmount', () => {
	it('rounds input to cents and caps it, saying so', () => {
		expect(checkAmount(12.345)).toEqual({ ok: true, amount: 12.35, capped: false });
		expect(checkAmount(5e9)).toEqual({ ok: true, amount: MAX_AMOUNT, capped: true });
	});
	it('rejects what cannot be added', () => {
		expect(checkAmount(null)).toEqual({ ok: false, reason: 'invalid' });
		expect(checkAmount(NaN)).toEqual({ ok: false, reason: 'invalid' });
		expect(checkAmount(-1)).toEqual({ ok: false, reason: 'negative' });
		expect(checkAmount(0.001)).toEqual({ ok: false, reason: 'zero' });
		expect(checkAmount(0)).toEqual({ ok: false, reason: 'zero' });
	});
	it('lets an existing row be set to zero', () => {
		expect(checkAmount(0, true)).toEqual({ ok: true, amount: 0, capped: false });
	});
});

describe('holdings', () => {
	it('adds to an existing company but keeps other holdings separate', () => {
		expect(addHolding(list, { ticker: 'NEE', amount: 50 }).list[0]).toEqual({ ticker: 'NEE', amount: 150 });
		expect(addHolding(list, { ticker: 'OTHER', amount: 10, label: 'Gold' }).list).toHaveLength(3);
		expect(addHolding(list, { ticker: 'VWS', amount: 0 }).list).toBe(list);
	});
	it('caps a merged amount and says so', () => {
		const r = addHolding([{ ticker: 'NEE', amount: MAX_AMOUNT - 10 }], { ticker: 'NEE', amount: 50 });
		expect(r).toEqual({ list: [{ ticker: 'NEE', amount: MAX_AMOUNT }], capped: true });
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
	it('converts large amounts without capping them', () => {
		const usd = convertHoldings([{ ticker: 'NEE', amount: MAX_AMOUNT }], 'EUR', 'USD', { EUR: 1, USD: 1.1708 });
		expect(usd[0].amount).toBeCloseTo(1.1708e9, 0);
		expect(convertHoldings(usd, 'USD', 'EUR', { EUR: 1, USD: 1.1708 })[0].amount).toBeCloseTo(MAX_AMOUNT, 4);
	});
	it('does not drift over many round trips', () => {
		const perEur = { EUR: 1, USD: 1.1708 };
		let l = [{ ticker: 'NEE', amount: 0.01 }, { ticker: 'VWS', amount: 1234.56 }];
		for (let i = 0; i < 50; i++) l = convertHoldings(convertHoldings(l, 'EUR', 'USD', perEur), 'USD', 'EUR', perEur);
		expect(l.map((h) => amountText(h.amount))).toEqual(['0.01', '1234.56']);
	});
});
