import { describe, expect, it } from 'vitest';
import { DEFAULT_TARGETS, emptyPortfolio, parsePortfolio, salvagePortfolio } from './portfolio.ts';

describe('parsePortfolio', () => {
	it('accepts a valid portfolio and fills missing targets', () => {
		expect(parsePortfolio({ currency: 'USD', holdings: [{ ticker: 'NEE', amount: 100 }], targets: { sol: 40 } })).toEqual({
			currency: 'USD',
			holdings: [{ ticker: 'NEE', amount: 100 }],
			targets: { ...DEFAULT_TARGETS, sol: 40 }
		});
	});
	it.each([
		['null', null],
		['bad currency', { currency: 'GBP', holdings: [] }],
		['negative amount', { currency: 'EUR', holdings: [{ ticker: 'NEE', amount: -1 }] }],
		['string amount', { currency: 'EUR', holdings: [{ ticker: 'NEE', amount: '5' }] }],
		['script in ticker', { currency: 'EUR', holdings: [{ ticker: '<script>', amount: 1 }] }],
		['too many holdings', { currency: 'EUR', holdings: Array(201).fill({ ticker: 'NEE', amount: 1 }) }],
		['fractional target', { currency: 'EUR', holdings: [], targets: { sol: 2.5 } }]
	])('rejects %s', (_n, v) => {
		expect(parsePortfolio(v)).toBeNull();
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
			portfolio: { currency: 'EUR', holdings: [{ ticker: 'NEE', amount: 100 }, { ticker: 'VWS', amount: 5 }], targets: { ...DEFAULT_TARGETS, sol: 40 } },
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
