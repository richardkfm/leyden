import { describe, expect, it } from 'vitest';
import { isharesRowOf, readIshares } from './ishares.ts';

const head = 'iShares Global Clean Energy ETF\nFund Holdings as of,"Dec 03, 2026"\n\xa0\n';
const table =
	'Ticker,Name,Sector,Asset Class,Market Value,Weight (%),Location,Market Currency\n' +
	Array.from({ length: 40 }, (_, i) => `T${i},"Company ${i}",Utilities,Equity,"1,000",${(1 + i / 10).toFixed(2)},Denmark,DKK`).join('\n');

describe('readIshares', () => {
	it('reads the date and the holdings table', () => {
		const r = readIshares('\uFEFF' + head + table);
		expect(r.asOf).toBe('2026-12-03');
		expect(r.table).toHaveLength(40);
		expect(r.table[2]).toMatchObject({ Ticker: 'T2', 'Weight (%)': '1.20', Location: 'Denmark' });
	});
	it('stops without the header line or the date', () => {
		expect(() => readIshares(head + table.split('\n').slice(1).join('\n'))).toThrow(/no "Ticker," header/);
		expect(() => readIshares(table)).toThrow(/no "Fund Holdings as of"/);
	});
});

describe('isharesRowOf', () => {
	it('matches ticker and trading currency, equities only', () => {
		const byd = { ticker: '1211', currency: 'HKD' };
		const row = (over: Record<string, string>) => ({ Ticker: '1211', 'Asset Class': 'Equity', 'Market Currency': 'HKD', ...over });
		expect(isharesRowOf(row({}), [byd])).toBe(byd);
		// 1211 is a mining company in Saudi Arabia.
		expect(isharesRowOf(row({ 'Market Currency': 'SAR' }), [byd])).toBeUndefined();
		expect(isharesRowOf(row({ 'Asset Class': 'Futures' }), [byd])).toBeUndefined();
	});
});
