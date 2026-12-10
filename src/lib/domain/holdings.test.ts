import { describe, expect, it } from 'vitest';
import { MAX_AMOUNT, MAX_HOLDINGS } from '../portfolio.ts';
import { parseMoneyInput } from './brokercsv.ts';
import { addHolding, amountProblem, amountText, checkAmount, convertHoldings, mergeHoldings, removeHolding, setAmount } from './holdings.ts';

describe('mergeHoldings', () => {
	it('adds to holdings already listed and appends the rest', () => {
		const r = mergeHoldings([{ ticker: 'NEE', amount: 100 }], [{ ticker: 'NEE', amount: 50 }, { ticker: 'VWS', amount: 10 }, { ticker: 'OTHER', amount: 5, label: 'X' }]);
		expect(r).toEqual({ list: [{ ticker: 'NEE', amount: 150 }, { ticker: 'VWS', amount: 10 }, { ticker: 'OTHER', amount: 5, label: 'X' }], capped: 0, overLimit: 0 });
	});
	it('caps amounts and keeps to the holdings limit', () => {
		const full = Array.from({ length: MAX_HOLDINGS - 1 }, (_, i) => ({ ticker: 'OTHER', amount: 1, label: String(i) }));
		const r = mergeHoldings([...full, { ticker: 'NEE', amount: MAX_AMOUNT - 1 }], [{ ticker: 'NEE', amount: 5 }, { ticker: 'VWS', amount: 1 }]);
		expect(r.capped).toBe(1);
		expect(r.overLimit).toBe(1);
		expect(r.list).toHaveLength(MAX_HOLDINGS);
	});
});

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
	it('says why an amount was refused', () => {
		expect(amountProblem({ ok: false, reason: 'zero' }, 'USD')).toBe('The smallest amount is $0.01.');
		expect(amountProblem({ ok: false, reason: 'negative' }, 'EUR')).toBe('Amounts cannot be negative.');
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

describe('amountText', () => {
	it('shows cents with two decimals, in the decimal style the user typed, and reads back as the same amount', () => {
		expect(amountText(2500.5)).toBe('2500.50');
		expect(amountText(2500.5, 'eu')).toBe('2500,50');
		expect(amountText(3502.49, 'eu')).toBe('3502,49');
		expect(amountText(2502, 'eu')).toBe('2502');
		expect(amountText(1.1)).toBe('1.10');
		for (const v of [0.01, 1.5, 1234.5, 2500.5, 1e9])
			for (const style of ['eu', 'us'] as const) expect(parseMoneyInput(amountText(v, style))).toBe(v);
	});
});
