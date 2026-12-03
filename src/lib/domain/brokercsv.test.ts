import { describe, expect, it } from 'vitest';
import { MAX_HOLDINGS } from '../portfolio.ts';
import { detectSeparator, matchCompany, parseAmount, parseBrokerCsv, parseMoneyInput } from './brokercsv.ts';

const companies = [
	{ ticker: 'NEE', name: 'NextEra Energy' },
	{ ticker: 'VWS', name: 'Vestas' },
	{ ticker: 'ORSTED', name: 'Ørsted' },
	{ ticker: 'ENR', name: 'Siemens Energy' },
	{ ticker: '601012', name: 'LONGi Green Energy' },
	{ ticker: 'ICLN', name: 'iShares Global Clean Energy' },
	{ ticker: 'BYD', name: 'BYD' }
];

describe('parseAmount', () => {
	it.each([
		['1500', 'us', 1500],
		['1.234,56', 'us', 1234.56],
		['1,234.56', 'eu', 1234.56],
		['1234,56', 'us', 1234.56],
		['12.5', 'eu', 12.5],
		['1.234.567', 'us', 1234567],
		['1,234,567.89', 'eu', 1234567.89],
		['€ 1.234,56', 'eu', 1234.56],
		['$1,234.56', 'us', 1234.56],
		['1 234,56 EUR', 'eu', 1234.56],
		['USD 99', 'us', 99],
		['-250', 'us', -250],
		['(250)', 'us', -250],
		// Ambiguous: three digits after a single separator follow the file's style.
		['1,234', 'us', 1234],
		['1,234', 'eu', 1.234],
		['1.234', 'eu', 1234],
		['1.234', 'us', 1.234]
	] as const)('%s (%s) is %d', (raw, style, n) => {
		expect(parseAmount(raw, style)).toBeCloseTo(n, 6);
	});
	it.each(['', 'abc', 'Vestas', '1,2,3', '03.12.2026', '2026-12-03', '1.2.3,4', '.5', 'EUR'])('rejects %j', (raw) => {
		expect(parseAmount(raw, 'us')).toBeNull();
	});
});

describe('parseMoneyInput', () => {
	it.each([
		['12,5', 12.5],
		['12.5', 12.5],
		['1.234,56', 1234.56],
		['1,234.56', 1234.56],
		['1,234', 1234],
		['1.234', 1234],
		[' 1500 ', 1500],
		['0,001', 0.001],
		['-3', -3]
	] as const)('%j is %d', (raw, n) => {
		expect(parseMoneyInput(raw)).toBeCloseTo(n, 9);
	});
	it.each(['', '  ', 'abc', '1,2,3', '12..5', '1e5'])('rejects %j', (raw) => {
		expect(parseMoneyInput(raw)).toBeNull();
	});
});

describe('detectSeparator', () => {
	it('prefers tab, then semicolon, then comma', () => {
		expect(detectSeparator('VWS\t1500')).toBe('\t');
		expect(detectSeparator('VWS;1,5\nNEE;2,5')).toBe(';');
		expect(detectSeparator('VWS,1500')).toBe(',');
	});
	it('ignores separators inside quotes', () => {
		expect(detectSeparator('"Name; Inc",1500')).toBe(',');
	});
});

describe('matchCompany', () => {
	it.each([
		['VWS', 'VWS'],
		['vws', 'VWS'],
		['NEE.US', 'NEE'],
		['Vestas', 'VWS'],
		['Vestas Wind Systems A/S', 'VWS'],
		['Orsted A/S', 'ORSTED'],
		['ØRSTED', 'ORSTED'],
		['Siemens Energy AG', 'ENR'],
		['601012', '601012'],
		['iShares Global Clean', 'ICLN'],
		['BYD Co Ltd', 'BYD']
	])('%s is %s', (cell, ticker) => {
		expect(matchCompany(cell, companies)?.ticker).toBe(ticker);
	});
	it.each(['NEED', 'Energy', 'Apple Inc', 'Ves', ''])('does not match %j', (cell) => {
		expect(matchCompany(cell, companies)).toBeNull();
	});
});

describe('parseBrokerCsv', () => {
	it('reads ticker;amount lines without a header, European decimals', () => {
		const r = parseBrokerCsv('VWS;1.500,00\nNEE;2.000\n', companies);
		expect(r.holdings).toEqual([{ ticker: 'VWS', amount: 1500 }, { ticker: 'NEE', amount: 2000 }]);
		expect(r).toMatchObject({ recognised: 2, notRecognised: 0, skipped: 0 });
	});
	it('reads a comma file with a header, quoted fields and US numbers', () => {
		const r = parseBrokerCsv('Name,Market value\n"Vestas Wind Systems A/S","1,500.50"\n"NextEra Energy, Inc.","$2,000"\n', companies);
		expect(r.holdings).toEqual([{ ticker: 'VWS', amount: 1500.5 }, { ticker: 'NEE', amount: 2000 }]);
	});
	it('reads tab-separated files with CRLF line ends', () => {
		const r = parseBrokerCsv('Symbol\tValue\r\nICLN\t3000\r\n601012\t800\r\n', companies);
		expect(r.holdings).toEqual([{ ticker: 'ICLN', amount: 3000 }, { ticker: '601012', amount: 800 }]);
	});
	it('uses named columns when the header has them, ignoring price and quantity', () => {
		const csv = 'ISIN;Name;Quantity;Price;Value;Currency\nDK0061539921;Vestas;100;15,00;1.500,00;EUR\n';
		expect(parseBrokerCsv(csv, companies).holdings).toEqual([{ ticker: 'VWS', amount: 1500 }]);
	});
	it('without named columns takes the last number on the line as the amount', () => {
		expect(parseBrokerCsv('Vestas;100;1500;EUR', companies).holdings).toEqual([{ ticker: 'VWS', amount: 1500 }]);
	});
	it('imports unknown names as holdings outside the transition', () => {
		const r = parseBrokerCsv('Apple Inc;5000\nVWS;1000', companies);
		expect(r.holdings).toEqual([
			{ ticker: 'OTHER', amount: 5000, label: 'Apple Inc (not recognised)' },
			{ ticker: 'VWS', amount: 1000 }
		]);
		expect(r).toMatchObject({ recognised: 1, notRecognised: 1, skipped: 0 });
	});
	it('keeps labels short enough for the portfolio format', () => {
		const r = parseBrokerCsv('A very long fund name that goes on and on and on and on;100', companies);
		expect(r.holdings[0].label!.length).toBeLessThanOrEqual(60);
	});
	it('adds up repeated holdings of the same company', () => {
		expect(parseBrokerCsv('VWS;1000\nVestas;500', companies).holdings).toEqual([{ ticker: 'VWS', amount: 1500 }]);
	});
	it('skips total lines and lines without a name or a positive amount, and counts them', () => {
		const r = parseBrokerCsv('Total;9999\n;1000\nVWS;0\nVWS;-5\nNEE;abc\nnotes only\n\nNEE;100', companies);
		expect(r.holdings).toEqual([{ ticker: 'NEE', amount: 100 }]);
		expect(r.skipped).toBe(6);
	});
	it('returns nothing for a file without data', () => {
		for (const t of ['', '\n\n', 'hello world\nno numbers here', '\u0000\u0001binary\u0002', 'Ticker;Amount\n']) {
			expect(parseBrokerCsv(t, companies).holdings).toEqual([]);
		}
	});
	it('strips a byte order mark', () => {
		expect(parseBrokerCsv('﻿VWS;10', companies).holdings).toEqual([{ ticker: 'VWS', amount: 10 }]);
	});
	it('stops at the holdings limit', () => {
		const csv = Array.from({ length: MAX_HOLDINGS + 5 }, (_, i) => `Fund ${i};10`).join('\n');
		const r = parseBrokerCsv(csv, companies);
		expect(r.holdings).toHaveLength(MAX_HOLDINGS);
		expect(r.notRecognised).toBe(MAX_HOLDINGS);
		expect(r.skipped).toBe(5);
	});
});
