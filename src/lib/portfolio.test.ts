import { describe, expect, it } from 'vitest';
import { STARTING_TARGETS } from './domain/targetmix.ts';
import { emptyPortfolio, MAX_AMOUNT, MAX_HOLDINGS, parsePortfolio, salvagePortfolio } from './portfolio.ts';

describe('parsePortfolio', () => {
	it('accepts a valid portfolio and fills missing targets with the starting values', () => {
		expect(parsePortfolio({ currency: 'USD', holdings: [{ ticker: 'NEE', amount: 100 }], targets: { sol: 40 } })).toEqual({
			v: 2,
			currency: 'USD',
			holdings: [{ ticker: 'NEE', amount: 100 }],
			targets: { ...STARTING_TARGETS, sol: 40 }
		});
	});
	it('reads no targets as not set', () => {
		expect(parsePortfolio({ currency: 'EUR', holdings: [] })?.targets).toBeNull();
		expect(parsePortfolio({ currency: 'EUR', holdings: [], targets: null })?.targets).toBeNull();
		expect(parsePortfolio({ currency: 'EUR', holdings: [], targets: {} })?.targets).toBeNull();
		expect(emptyPortfolio().targets).toBeNull();
	});
	it('keeps 25/20/20/15/20 when the user chose them in this version', () => {
		const t = { sol: 25, win: 20, sto: 20, grid: 15, own: 20 };
		expect(parsePortfolio({ ...emptyPortfolio(), targets: t })?.targets).toEqual(t);
		const saved = JSON.parse(JSON.stringify(parsePortfolio({ ...emptyPortfolio(), targets: t })));
		expect(parsePortfolio(saved)?.targets).toEqual(t);
		expect(salvagePortfolio(saved)?.portfolio.targets).toEqual(t);
	});
	it('reads the targets earlier versions (no v) stored for everyone as not set, and any other choice as set', () => {
		expect(parsePortfolio({ currency: 'EUR', holdings: [], targets: { sol: 25, win: 20, sto: 20, grid: 15, own: 20 } })?.targets).toBeNull();
		expect(parsePortfolio({ currency: 'EUR', holdings: [], targets: { sol: 20, win: 20, sto: 20, grid: 20, own: 20 } })?.targets).toEqual(STARTING_TARGETS);
	});
	it.each([
		['null', null],
		['bad currency', { currency: 'GBP', holdings: [] }],
		['negative amount', { currency: 'EUR', holdings: [{ ticker: 'NEE', amount: -1 }] }],
		['string amount', { currency: 'EUR', holdings: [{ ticker: 'NEE', amount: '5' }] }],
		['script in ticker', { currency: 'EUR', holdings: [{ ticker: '<script>', amount: 1 }] }],
		['too many holdings', { currency: 'EUR', holdings: Array(201).fill({ ticker: 'NEE', amount: 1 }) }],
		['fractional target', { currency: 'EUR', holdings: [], targets: { sol: 2.5 } }],
		['targets not an object', { currency: 'EUR', holdings: [], targets: 'x' }],
		['unknown version', { v: 3, currency: 'EUR', holdings: [] }]
	])('rejects %s', (_n, v) => {
		expect(parsePortfolio(v)).toBeNull();
	});
});

describe('repeated tickers', () => {
	const holdings = [
		{ ticker: 'NEE', amount: 1000 },
		{ ticker: 'OTHER', amount: 10, label: 'Fund X' },
		{ ticker: 'VWS', amount: 5 },
		{ ticker: 'NEE', amount: 500.5 },
		{ ticker: 'OTHER', amount: 20, label: 'Fund X' }
	];
	const merged = [
		{ ticker: 'NEE', amount: 1500.5 },
		{ ticker: 'OTHER', amount: 10, label: 'Fund X' },
		{ ticker: 'VWS', amount: 5 },
		{ ticker: 'OTHER', amount: 20, label: 'Fund X' }
	];
	it('adds them up in both parsers, keeping holdings outside the list apart', () => {
		expect(parsePortfolio({ currency: 'EUR', holdings })?.holdings).toEqual(merged);
		expect(salvagePortfolio({ currency: 'EUR', holdings })).toEqual({ portfolio: { v: 2, currency: 'EUR', holdings: merged, targets: null }, dropped: 0 });
	});
	it('caps the sum, but never below a converted amount already over the cap', () => {
		const cap = (a: number, b: number) => parsePortfolio({ currency: 'EUR', holdings: [{ ticker: 'NEE', amount: a }, { ticker: 'NEE', amount: b }] })?.holdings;
		expect(cap(MAX_AMOUNT - 1, 5)).toEqual([{ ticker: 'NEE', amount: MAX_AMOUNT }]);
		expect(cap(1.5 * MAX_AMOUNT, 5)).toEqual([{ ticker: 'NEE', amount: 1.5 * MAX_AMOUNT }]);
	});
	it('merges before the salvage parser keeps the first MAX_HOLDINGS', () => {
		const many = Array.from({ length: MAX_HOLDINGS + 1 }, () => ({ ticker: 'NEE', amount: 1 }));
		expect(salvagePortfolio({ currency: 'EUR', holdings: many })).toMatchObject({ portfolio: { holdings: [{ ticker: 'NEE', amount: MAX_HOLDINGS + 1 }] }, dropped: 0 });
	});
});

describe('salvagePortfolio', () => {
	it('keeps the good holdings and targets and counts the bad holdings', () => {
		const r = salvagePortfolio({
			currency: 'EUR',
			holdings: [{ ticker: 'NEE', amount: 100 }, { ticker: 'NEE', amount: -1 }, null, { ticker: 'VWS', amount: 5, label: 7 }, { ticker: 'VWS', amount: 5 }],
			targets: { sol: 40, win: 'x' }
		});
		expect(r).toEqual({
			portfolio: { v: 2, currency: 'EUR', holdings: [{ ticker: 'NEE', amount: 100 }, { ticker: 'VWS', amount: 5 }], targets: { ...STARTING_TARGETS, sol: 40 } },
			dropped: 3
		});
	});
	it('drops holdings whose currency is unknown', () => {
		expect(salvagePortfolio({ currency: 'GBP', holdings: [{ ticker: 'NEE', amount: 1 }] })).toEqual({ portfolio: emptyPortfolio(), dropped: 1 });
	});
	it('reads nothing from values that are not a portfolio', () => {
		for (const v of [null, 5, 'x', [1]]) expect(salvagePortfolio(v)).toBeNull();
	});
});
