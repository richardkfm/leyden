import { describe, expect, it } from 'vitest';
import { DEFAULT_TARGETS, parsePortfolio } from './portfolio.ts';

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
