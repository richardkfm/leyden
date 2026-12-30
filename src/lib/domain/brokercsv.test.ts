import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_AMOUNT, MAX_HOLDINGS } from '../portfolio.ts';
import { amountHeaderRank, decimalStyleOf, decodeFile, detectSeparator, importSummary, matchWith, otherLabel, parseAmount, parseBrokerCsv, parseMoneyInput, type BrokerImport } from './brokercsv.ts';
import { parseCsvObjects } from './csv.ts';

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
		['1.234', 'us', 1.234],
		['.5', 'us', 0.5]
	] as const)('%s (%s) is %d', (raw, style, n) => {
		expect(parseAmount(raw, style)).toBeCloseTo(n, 6);
	});
	it.each(['', 'abc', 'Vestas', '1,2,3', '03.12.2026', '2026-12-03', '1.2.3,4', ',5', 'EUR'])('rejects %j', (raw) => {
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

describe('decimalStyleOf', () => {
	it.each([
		['2.500,50', 'eu'],
		['1,5', 'eu'],
		['0,49', 'eu'],
		['1,234.5', 'us'],
		['12.5', 'us'],
		['1.234', null],
		['1500', null]
	] as const)('%s is %s', (raw, style) => {
		expect(decimalStyleOf(raw)).toBe(style);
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

describe('matchWith', () => {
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
		expect(matchWith(cell, companies)?.c.ticker).toBe(ticker);
	});
	it.each(['NEED', 'Energy', 'Apple Inc', 'Ves', ''])('does not match %j', (cell) => {
		expect(matchWith(cell, companies)).toBeNull();
	});
});

describe('matchWith with the committed company list', () => {
	const listed = parseCsvObjects(readFileSync(new URL('../../../data/companies.csv', import.meta.url), 'utf8')).map((r) => ({ ticker: r.ticker, name: r.name }));
	it.each([
		['Vestas Wind Systems A/S', 'VWS'],
		['NEXTERA ENERGY INC COM', 'NEE'],
		['Enel S.p.A.', 'ENEL'],
		['ENEL SPA ADR', 'ENEL'],
		['NTPC Green Energy Ltd', 'NTPCGREEN'],
		['Adani Green Energy Ltd', 'ADANIGREEN'],
		['BYD Company Limited H', '1211'],
		['Siemens Energy AG NA O.N.', 'ENR'],
		['Canadian Solar Inc', 'CSIQ'],
		['First Solar, Inc.', 'FSLR'],
		['LONGi Green Energy Technology Co Ltd A', '601012'],
		['Sungrow Power Supply Co., Ltd.', '300274'],
		['JinkoSolar Holding Co Ltd ADR', 'JKS'],
		['The AES Corporation', 'AES'],
		['Brookfield Renewable Partners L.P.', 'BEP'],
		['Fluence Energy Inc Class A', 'FLNC'],
		['iShares Global Clean Energy ETF', 'ICLN'],
		['Nordex SE', 'NDX1'],
		['VWS DC Equity', 'VWS']
	])('%s is %s', (cell, ticker) => {
		expect(matchWith(cell, listed)?.c.ticker).toBe(ticker);
	});
	// Separately listed companies whose names start like one in the list, or a word of one.
	it.each([
		'NTPC',
		'NTPC Ltd',
		'Enel Chile SA ADR',
		'Enel Americas',
		'BYD Electronic International',
		'Siemens Energy India Ltd',
		'Siemens',
		'Canadian Solar Infrastructure Fund',
		'ADANI',
		'Adani Power',
		'First',
		'EDP',
		'GE Vernova T&D India Ltd',
		'AES Brasil Energia',
		'iShares Global Clean Energy UCITS ETF',
		'Jinko Solar Co Ltd'
	])('does not match %j', (cell) => {
		expect(matchWith(cell, listed)).toBeNull();
	});
	it('does not import a broker row of another company as one in the list', () => {
		const r = parseBrokerCsv('Symbol,Value\nNTPC,10000\nADANI,500\n', listed);
		expect(r.holdings).toEqual([
			{ ticker: 'OTHER', amount: 10000, label: 'NTPC' },
			{ ticker: 'OTHER', amount: 500, label: 'ADANI' }
		]);
		expect(parseBrokerCsv('Name;Value\nEnel Chile SA ADR;800\n', listed).holdings).toEqual([{ ticker: 'OTHER', amount: 800, label: 'Enel Chile SA ADR' }]);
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
	it.each([
		'Ticker,Shares\nNEE,10\nVWS,250\n',
		'Symbol,Quantity\nNEE,10\n',
		'Name;Anzahl\nVestas;250\n',
		'Produkt;Menge;Kurs\nVestas;250;15,20\n',
		'Name,Price\nVestas,15.20\n'
	])('imports nothing from a header with share counts or prices but no value column: %j', (csv) => {
		const r = parseBrokerCsv(csv, companies);
		expect(r.holdings).toEqual([]);
		expect(r.problem).toBe('noValueColumn');
		expect(importSummary(r, '€1')).toBe(
			'This file lists share counts or prices but no position values, so nothing was imported. Export your positions with their market value, or add a column named Value with the amount of each holding.'
		);
	});
	it('reads a header with share counts when it also names a value column', () => {
		expect(parseBrokerCsv('Ticker,Shares,Market value\nNEE,10,700\n', companies).holdings).toEqual([{ ticker: 'NEE', amount: 700 }]);
		expect(parseBrokerCsv('Name;Anzahl;Kurswert\nVestas;250;3.800,00\n', companies).holdings).toEqual([{ ticker: 'VWS', amount: 3800 }]);
	});
	it('imports unknown names as holdings outside the transition', () => {
		const r = parseBrokerCsv('Apple Inc;5000\nVWS;1000', companies);
		expect(r.holdings).toEqual([
			{ ticker: 'OTHER', amount: 5000, label: 'Apple Inc' },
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
	it('caps an added-up holding once, and keeps unknown names apart', () => {
		const r = parseBrokerCsv('VWS;600000000\nVWS;600000000\nVWS;5\nFund X;10\nFund X;20', companies);
		expect(r.holdings).toEqual([
			{ ticker: 'VWS', amount: MAX_AMOUNT },
			{ ticker: 'OTHER', amount: 10, label: 'Fund X' },
			{ ticker: 'OTHER', amount: 20, label: 'Fund X' }
		]);
		expect(r).toMatchObject({ recognised: 1, notRecognised: 2, merged: 2, capped: 1 });
	});
	it('keeps a label of up to 60 characters, as the editor does', () => {
		const name = 'A fund name of exactly sixty characters, which is the limit.';
		expect(name).toHaveLength(60);
		expect(parseBrokerCsv(`${name} And more;100`, companies).holdings[0].label).toBe(name);
	});
	it('skips total lines and lines without a name or a positive amount, and counts them', () => {
		const r = parseBrokerCsv('Total;9999\n;1000\nVWS;0\nVWS;-5\nNEE;abc\nnotes only\n\nNEE;100', companies);
		expect(r.holdings).toEqual([{ ticker: 'NEE', amount: 100 }]);
		expect(r).toMatchObject({ totals: 1, skipped: 3, notPositive: 2 });
	});
	it('names the accepted separators for lines separated by spaces', () => {
		const r = parseBrokerCsv('VWS 1500\nNEE;100\nnotes only\n', companies);
		expect(r.holdings).toEqual([{ ticker: 'NEE', amount: 100 }]);
		expect(r).toMatchObject({ skipped: 1, unseparated: 1 });
		expect(importSummary(r, '€1,000,000,000')).toContain('Left out: 1 line without a name and an amount, 1 line without a column separator (put ; , or a tab between name and amount).');
		expect(parseBrokerCsv('Name Value\nVestas 1 500\n', companies)).toMatchObject({ holdings: [], unseparated: 1 });
		expect(parseBrokerCsv('VWS 1500\nNEE 2000\n', companies)).toMatchObject({ holdings: [], unseparated: 2 });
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
		expect(r).toMatchObject({ overLimit: 5, skipped: 0 });
	});
	it('imports the current value from a Fidelity export, not gains or cost', () => {
		const csv =
			'Account Number,Account Name,Symbol,Description,Quantity,Last Price,Last Price Change,Current Value,Today\'s Gain/Loss Dollar,Today\'s Gain/Loss Percent,Total Gain/Loss Dollar,Total Gain/Loss Percent,Percent Of Account,Cost Basis Total,Average Cost Basis,Type\n' +
			'Z12345678,Individual,NEE,NEXTERA ENERGY INC COM,20,$75.00,+$0.50,$1500.00,+$10.00,+0.67%,+$300.00,+25.00%,50.00%,$1200.00,$60.00,Cash\n';
		expect(parseBrokerCsv(csv, companies).holdings).toEqual([{ ticker: 'NEE', amount: 1500 }]);
	});
	it.each([
		['Market value', 0],
		['Current Value', 0],
		['Kurswert', 0],
		['Value in EUR', 1],
		['Value', 2],
		['Total', 2],
		['Cost Basis Total', null],
		['Total Gain/Loss Dollar', null],
		['P/L', null],
		['Value %', null],
		['Price', null]
	])('ranks the header %j as %s', (h, rank) => {
		expect(amountHeaderRank(h)).toBe(rank);
	});
	it('prefers market value over a plain total wherever the columns are', () => {
		const csv = 'Name;Market value;Total\nVestas;1.000,00;2.000,00\n';
		expect(parseBrokerCsv(csv, companies).holdings).toEqual([{ ticker: 'VWS', amount: 1000 }]);
	});
	it('without a header does not read numbers as names', () => {
		const withByd = [...companies, { ticker: '1211', name: 'BYD Company' }];
		const r = parseBrokerCsv('Some ETF;1211;45,20;54.772,40', withByd);
		expect(r.holdings).toEqual([{ ticker: 'OTHER', amount: 54772.4, label: 'Some ETF' }]);
	});
	it('does not match on a ticker when the name in the same row says otherwise', () => {
		const r = parseBrokerCsv('Symbol,Description,Value\nENR,ENERGIZER HOLDINGS INC,1500\nENR,SIEMENS ENERGY AG,700\nVWS,,300\n', companies);
		expect(r.holdings).toEqual([
			{ ticker: 'OTHER', amount: 1500, label: 'ENERGIZER HOLDINGS INC' },
			{ ticker: 'ENR', amount: 700 },
			{ ticker: 'VWS', amount: 300 }
		]);
	});
	it('still matches a ticker next to an ISIN', () => {
		expect(parseBrokerCsv('ISIN;Ticker;Value\nDK0061539921;VWS;100\n', companies).holdings).toEqual([{ ticker: 'VWS', amount: 100 }]);
	});
	it('matches by ISIN alone, and before a name or ticker', () => {
		const list = [{ ticker: 'ENR', name: 'Siemens Energy', isins: ['DE000ENER6Y0'], aliases: ['Siemens Energy AG'] }, { ticker: 'X', name: 'Other Co', isins: ['US0378331005'] }];
		const tickers = (text: string) => parseBrokerCsv(text, list).holdings.map((h) => h.ticker);
		expect(tickers('ISIN;Wert\nDE000ENER6Y0;100')).toEqual(['ENR']);
		expect(tickers('de000ener6y0;100')).toEqual(['ENR']);
		expect(tickers('ISIN;Name;Wert\nUS0378331005;Siemens Energy;100')).toEqual(['X']);
		// Another line of the same company, such as a depositary receipt, is found by its name.
		expect(tickers('ISIN;Name;Wert\nUS82622J1043;Siemens Energy ADR;100')).toEqual(['ENR']);
		// A ticker beside another company's ISIN is another company.
		expect(tickers('ISIN;Symbol;Wert\nUS29272W1099;ENR;100')).toEqual(['OTHER']);
	});
	it('takes a fund only by its own ISIN, and a name that is also the ticker beside any ISIN', () => {
		const list = [
			{ ticker: 'ICLN', name: 'iShares Global Clean Energy', isins: ['US4642882249'], group: 'fund' },
			{ ticker: 'ENEL', name: 'Enel', isins: ['IT0003128367'], group: 'own' }
		];
		const tickers = (text: string) => parseBrokerCsv(text, list).holdings.map((h) => h.ticker);
		expect(tickers('ISIN;Name;Wert\nIE00B1XNHC34;iShares Global Clean Energy ETF;100')).toEqual(['OTHER']);
		expect(tickers('Name;Wert\niShares Global Clean Energy ETF;100')).toEqual(['ICLN']);
		expect(tickers('ISIN;Name;Wert\nUS29265W1080;ENEL;100')).toEqual(['ENEL']);
		expect(tickers('ISIN;Symbol;Name;Wert\nUS29278D1054;ENEL;ENEL CHILE SA;100')).toEqual(['OTHER']);
	});
	it('matches a legal name listed as an alias', () => {
		const list = [{ ticker: '300750', name: 'CATL', aliases: ['Contemporary Amperex Technology'] }, { ticker: 'Y', name: 'Contemporary Art' }];
		const tickers = (text: string) => parseBrokerCsv(text, list).holdings.map((h) => h.ticker);
		expect(tickers('CONTEMPORARY AMPEREX TECHNOLOGY CO LTD;100')).toEqual(['300750']);
		expect(tickers('CATL;100')).toEqual(['300750']);
	});
	it('counts rows that are zero or over the limit apart from other skipped rows', () => {
		const r = parseBrokerCsv('VWS;0\nNEE;5000000000\nnotes only\nICLN;10\nICLN;20', companies);
		expect(r).toMatchObject({ recognised: 1, notPositive: 1, overCap: 1, skipped: 1, merged: 1 });
		expect(r.holdings).toEqual([{ ticker: 'ICLN', amount: 30 }]);
	});
});

describe('decodeFile', () => {
	const bytes = (...b: number[]) => new Uint8Array(b);
	it('reads UTF-8, with or without a byte order mark', () => {
		expect(decodeFile(new TextEncoder().encode('Ørsted;10'))).toBe('Ørsted;10');
		expect(decodeFile(bytes(0xef, 0xbb, 0xbf, 0x41))).toBe('A');
	});
	it('reads UTF-16 with a byte order mark', () => {
		expect(decodeFile(bytes(0xff, 0xfe, 0xd8, 0x00, 0x3b, 0x00))).toBe('Ø;');
		expect(decodeFile(bytes(0xfe, 0xff, 0x00, 0xd8, 0x00, 0x3b))).toBe('Ø;');
	});
	it('falls back to Windows-1252 for bytes that are not UTF-8', () => {
		expect(decodeFile(bytes(0xd8, 0x72, 0x73, 0x74, 0x65, 0x64, 0x3b, 0x80))).toBe('Ørsted;€');
	});
});

describe('currencies and statements', () => {
	const perEur = { EUR: 1, USD: 1.25, DKK: 7.5 };
	it('converts a currency column into the portfolio currency', () => {
		const r = parseBrokerCsv('Symbol,CurrencyPrimary,PositionValue\nVWS,DKK,12000\nNEE,USD,1250\n', companies, { currency: 'EUR', perEur });
		expect(r.holdings).toEqual([{ ticker: 'VWS', amount: 1600 }, { ticker: 'NEE', amount: 1000 }]);
		expect(r.converted).toEqual({ DKK: 1, USD: 1 });
		expect(importSummary(r, '€1')).toContain('Converted at ECB reference rates: 1 row from DKK, 1 row from USD.');
	});
	it('converts a currency symbol in the amount cell, and leaves out a currency without a rate', () => {
		const r = parseBrokerCsv('Name,Current Value\n"NextEra Energy","$1,250.00"\n"Vestas","£100"\n', companies, { currency: 'EUR', perEur });
		expect(r.holdings).toEqual([{ ticker: 'NEE', amount: 1000 }]);
		expect(importSummary(r, '€1')).toContain('1 row in GBP, which has no exchange rate here');
	});
	it('takes the currency a value header names over a currency column', () => {
		const r = parseBrokerCsv('Symbol,Currency,Quantity,Market Value (EUR)\nNEE,USD,10,1847.00\n', companies, { currency: 'EUR', perEur });
		expect(r.holdings).toEqual([{ ticker: 'NEE', amount: 1847 }]);
		const d = parseBrokerCsv('Produkt;Wert in EUR\nVestas;1000,00\n', companies, { currency: 'USD', perEur });
		expect(d.holdings).toEqual([{ ticker: 'VWS', amount: 1250 }]);
	});
	it('counts an Interactive Brokers position once when lot detail is on, and skips cash', () => {
		const csv = [
			'Statement,Header,Field Name,Field Value',
			'Open Positions,Header,DataDiscriminator,Asset Category,Currency,Symbol,Quantity,Value',
			'Open Positions,Data,Summary,Stocks,USD,NEE,20,1450',
			'Open Positions,Data,Lot,Stocks,USD,NEE,12,870',
			'Open Positions,Data,Lot,Stocks,USD,NEE,8,580',
			'Open Positions,Data,Summary,Forex,EUR,EUR,500,500'
		].join('\n');
		expect(parseBrokerCsv(csv, companies, { currency: 'USD', perEur }).holdings).toEqual([{ ticker: 'NEE', amount: 1450 }]);
	});
	it('reads only the open positions of an Interactive Brokers activity statement', () => {
		const csv = [
			'Statement,Header,Field Name,Field Value',
			'Statement,Data,Period,"January 1, 2026 - December 1, 2026"',
			'Open Positions,Header,DataDiscriminator,Asset Category,Currency,Symbol,Quantity,Mult,Cost Price,Cost Basis,Close Price,Value,Unrealized P/L',
			'Open Positions,Data,Summary,Stocks,USD,NEE,20,1,60,1200,72.5,1450,250',
			'Open Positions,Data,Summary,Stocks,USD,VWS,10,1,160,1600,180,1800,200',
			'Open Positions,Total,,Stocks,USD,,,,,2800,,3250,450'
		].join('\n');
		const r = parseBrokerCsv(csv, companies, { currency: 'USD', perEur });
		expect(r.holdings).toEqual([{ ticker: 'NEE', amount: 1450 }, { ticker: 'VWS', amount: 1800 }]);
	});
});

describe('importSummary', () => {
	const base: BrokerImport = { holdings: [], recognised: 0, notRecognised: 0, merged: 0, capped: 0, notPositive: 0, overCap: 0, overLimit: 0, totals: 0, skipped: 0, unseparated: 0, converted: {}, noRate: {} };
	const h = { ticker: 'VWS', amount: 1 };
	it('uses the singular for one holding and adds up', () => {
		expect(importSummary({ ...base, holdings: [h], recognised: 1 }, '€1,000,000,000')).toBe('Imported 1 holding: 1 recognised.');
		expect(importSummary({ ...base, holdings: [h, h, h], recognised: 2, notRecognised: 1, merged: 1 }, '€1')).toBe(
			"Imported 3 holdings: 2 recognised, 1 not in Leyden's list and counted as 0 W. 1 row was added to a holding of the same company listed earlier."
		);
	});
	it('says which rows were left out and why', () => {
		expect(importSummary({ ...base, notPositive: 2, overCap: 1, skipped: 1 }, '€1,000,000,000')).toBe(
			'No rows with a name and an amount above zero were found. Nothing was changed. Left out: 2 rows with an amount of zero or less, 1 row over the limit of €1,000,000,000 per holding, 1 line without a name and an amount.'
		);
	});
});

describe('files that hold no holdings at all', () => {
	const read = (bytes: number[] | string) => parseBrokerCsv(typeof bytes === 'string' ? bytes : decodeFile(new Uint8Array(bytes)), companies);
	it.each([
		['an empty file', '', 'empty', 'The file is empty. Nothing was changed.'],
		['blank lines only', '\r\n \n;;\n', 'empty', 'The file is empty. Nothing was changed.'],
		['a header row only', 'Name;Wert\n', 'headerOnly', 'The file has a header row but no holdings. Nothing was changed.'],
		['binary bytes', [0, 1, 2, 255, 254, 10, 104, 105], 'notCsv', 'This does not look like a CSV file. Export your positions from your broker as CSV, not as Excel or PDF. Nothing was changed.'],
		['an Excel file', [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00], 'notCsv', 'This does not look like a CSV file. Export your positions from your broker as CSV, not as Excel or PDF. Nothing was changed.']
	] as const)('says so for %s', (_, input, problem, text) => {
		const r = read(input as number[] | string);
		expect(r.holdings).toEqual([]);
		expect(r.problem).toBe(problem);
		expect(importSummary(r, '€1')).toBe(text);
	});
	it('keeps the general message when rows were there but none could be used', () => {
		const r = read('Name;Wert\nVestas;0\n');
		expect(r.problem).toBeUndefined();
		expect(importSummary(r, '€1')).toBe('No rows with a name and an amount above zero were found. Nothing was changed. Left out: 1 row with an amount of zero or less.');
	});
	it('reads a file with tabs and an old end-of-file mark as text', () => {
		expect(read('VWS\t1500\r\n\x1a').holdings).toEqual([{ ticker: 'VWS', amount: 1500 }]);
	});
});

describe('otherLabel', () => {
	it('drops the suffix earlier imports added and falls back to a generic name', () => {
		expect(otherLabel('Apple Inc (not recognised)')).toBe('Apple Inc');
		expect(otherLabel('Savings account')).toBe('Savings account');
		expect(otherLabel(undefined)).toBe('Other holding');
		expect(otherLabel(' (not recognised)')).toBe('Other holding');
	});
});
