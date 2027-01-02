import { describe, expect, it } from 'vitest';
import { importSummary, parseBrokerCsv, type ImportOptions } from './brokercsv.ts';
import { OTHER } from './lookthrough.ts';

const HEADER =
	'"datetime","date","account_type","category","type","asset_class","name","symbol","shares","price","amount","fee","tax","currency","original_amount","original_currency","fx_rate","description","transaction_id","counterparty_name","counterparty_iban","payment_reference","mcc_code"';
type Row = [date: string, category: string, type: string, assetClass: string, name: string, symbol: string, shares: string, price: string, amount: string];
const VESTAS = ['STOCK', 'Vestas Wind Systems', 'DK0061539921'] as const;
const APPLE = ['STOCK', 'Apple', 'US0378331005'] as const;
/** Rows in the layout of a real export; every value is made up. */
const file = (...rows: Row[]) =>
	[HEADER, ...rows.map(([d, c, t, a, n, s, sh, p, am]) => [`${d}T10:00:00.000000Z`, d, 'DEFAULT', c, t, a, n, s, sh, p, am, '-1.00', '', 'EUR', '', '', '', 'text', 'id', '', '', '', ''].map((x) => `"${x}"`).join(','))].join('\n');

const companies = [
	{ ticker: 'VWS', name: 'Vestas', isin: 'DK0061539921' },
	{ ticker: 'TSLA', name: 'Tesla', isin: 'US88160R1014' },
	{ ticker: '1211', name: 'BYD', isin: 'CNE100000296' }
];
const eur: ImportOptions = { currency: 'EUR', perEur: { EUR: 1, USD: 1.25, DKK: 7.5 } };
const read = (text: string, opts: ImportOptions = eur) => parseBrokerCsv(text, companies, opts);

describe('Trade Republic transaction export', () => {
	it('works out the shares held and values them at the last price in the file', () => {
		const r = read(
			file(
				['2026-01-02', 'TRADING', 'BUY', ...VESTAS, '100.0000000000', '15.0000000000', '-1500.000000'],
				['2026-03-02', 'TRADING', 'SELL', ...VESTAS, '-40.0000000000', '20.0000000000', '800.000000'],
				['2026-04-02', 'CASH', 'DIVIDEND', ...VESTAS, '60.0000000000', '', '11.000000'],
				['2026-04-03', 'CASH', 'CARD_TRANSACTION', '', 'Bakery', '', '', '', '-4.200000'],
				['2026-05-02', 'TRADING', 'BUY', ...APPLE, '0.5000000000', '200.0000000000', '-100.000000']
			)
		);
		expect(r.holdings).toEqual([{ ticker: 'VWS', amount: 1200 }, { ticker: OTHER, amount: 100, label: 'Apple' }]);
		expect(importSummary(r, '€1')).toBe(
			"Imported 2 holdings, worked out from 3 bookings: 1 recognised, 1 not in Leyden's list and counted as 0 W. " +
				'Valued as shares × price: 2 at the last price in the file (oldest: 2 Mar 2026). Edit amounts that are out of date.'
		);
	});
	it('gives the same result newest first, with unsigned sales, semicolons and no quotes', () => {
		const text = file(
			['2026-03-02', 'TRADING', 'SELL', ...VESTAS, '40', '20', '800'],
			['2026-01-02', 'TRADING', 'BUY', ...VESTAS, '100', '15', '-1500']
		);
		expect(read(text.replaceAll('","', ';').replaceAll('"', '')).holdings).toEqual([{ ticker: 'VWS', amount: 1200 }]);
	});
	it('reads a fraction with three decimals as a fraction', () => {
		expect(read(file(['2026-01-02', 'TRADING', 'BUY', ...VESTAS, '1.234', '100', ''])).holdings).toEqual([{ ticker: 'VWS', amount: 123.4 }]);
	});
	it('leaves out securities sold in full, rounding included', () => {
		const r = read(
			file(
				['2026-01-02', 'TRADING', 'BUY', ...VESTAS, '0.1', '10', '-1'],
				['2026-01-03', 'TRADING', 'BUY', ...VESTAS, '0.2', '10', '-2'],
				['2026-01-04', 'TRADING', 'SELL', ...VESTAS, '-0.3', '10', '3']
			)
		);
		expect(r.holdings).toEqual([]);
		expect(importSummary(r, '€1')).toBe('The file shows no holdings that could be imported. Nothing was changed.');
	});
	it('takes back cancelled bookings', () => {
		const r = read(
			file(
				['2026-01-02', 'TRADING', 'BUY', ...VESTAS, '10', '20', '-200'],
				['2026-01-03', 'TRADING', 'BUY', ...VESTAS, '5', '20', '-100'],
				['2026-01-04', 'TRADING', 'BUY_CANCELLED', ...VESTAS, '-5', '20', '100'],
				['2026-01-05', 'TRADING', 'SELL', ...VESTAS, '-10', '20', '200'],
				['2026-01-06', 'TRADING', 'SELL_CANCELLED', ...VESTAS, '10', '20', '-200']
			)
		);
		expect(r.holdings).toEqual([{ ticker: 'VWS', amount: 200 }]);
	});
	it('adds the extra shares of a split without changing the value, and asks to check', () => {
		const r = read(
			file(['2026-01-02', 'TRADING', 'BUY', ...VESTAS, '10', '100', '-1000'], ['2026-02-02', 'CORPORATE_ACTION', 'SPLIT', ...VESTAS, '40', '', ''])
		);
		expect(r.holdings).toEqual([{ ticker: 'VWS', amount: 1000 }]);
		expect(importSummary(r, '€1')).toContain('Check Vestas: shares moved through a split, merger or transfer.');
	});
	it('values listed shares at the market price, converted, when there is one', () => {
		const price = (t: string) => (t === 'VWS' ? { value: 150, currency: 'DKK', asOf: '2027-01-01' } : null);
		const text = file(['2026-01-02', 'TRADING', 'BUY', ...VESTAS, '10', '15', '-150'], ['2026-01-02', 'TRADING', 'BUY', ...APPLE, '1', '100', '-100']);
		const r = read(text, { ...eur, price });
		expect(r.holdings).toEqual([{ ticker: 'VWS', amount: 200 }, { ticker: OTHER, amount: 100, label: 'Apple' }]);
		expect(importSummary(r, '€1')).toContain('1 at the market price of 1 Jan 2027 or later, 1 at the last price in the file (oldest: 2 Jan 2026).');
		expect(read(text, { ...eur, currency: 'USD', price }).holdings.map((h) => h.amount)).toEqual([250, 125]);
	});
	it('uses the file price for a receipt of a listed company, which may stand for several shares', () => {
		const r = read(file(['2026-01-02', 'TRADING', 'BUY', 'STOCK', 'BYD (ADR)', 'US05606L1008', '10', '24', '-240']), { ...eur, price: () => ({ value: 1, currency: 'EUR', asOf: '2027-01-01' }) });
		expect(r.holdings).toEqual([{ ticker: '1211', amount: 240 }]);
	});
	it('does not take a derivative or bond for the company it is named after', () => {
		const r = read(
			file(
				['2026-01-02', 'TRADING', 'BUY', 'DERIVATIVE', 'Tesla', 'DE000XX00007', '10', '2', '-20'],
				// A bond quoted in percent: the amount says what it is worth.
				['2026-01-02', 'TRADING', 'BUY', 'BOND', 'Tesla', 'US88160RAG65', '1000', '98', '-980']
			)
		);
		expect(r.holdings).toEqual([{ ticker: OTHER, amount: 20, label: 'Tesla' }, { ticker: OTHER, amount: 980, label: 'Tesla' }]);
	});
	it('says what it left out: sales without purchases, no price, rows it cannot read', () => {
		const r = read(
			file(
				['2026-01-02', 'TRADING', 'SELL', ...APPLE, '-5', '100', '500'],
				['2026-01-02', 'DELIVERY', 'FREE_RECEIPT', ...VESTAS, '5', '', ''],
				['2026-01-02', 'TRADING', 'SOMETHING_NEW', ...VESTAS, '5', '1', '5']
			)
		);
		expect(r.holdings).toEqual([]);
		expect(importSummary(r, '€1')).toBe(
			'The file shows no holdings that could be imported. Nothing was changed. Left out: Apple, with more shares sold than bought in the file (export from the day you opened the account), ' +
				'Vestas Wind Systems, without a price in the file (add by hand), 1 booking Leyden could not read, so check your share counts.'
		);
	});
	it('leaves out a security sold before the file shows it bought, even when it is bought again', () => {
		const r = read(file(['2026-01-02', 'TRADING', 'SELL', ...VESTAS, '-10', '20', '200'], ['2026-02-02', 'TRADING', 'BUY', ...VESTAS, '20', '20', '-400']));
		expect(r).toMatchObject({ holdings: [], transactions: { incomplete: ['Vestas Wind Systems'] } });
	});
	it('does not value a holding at the price of a cancelled trade', () => {
		const buy = (d: string, price: number): Row => [d, 'TRADING', 'BUY', ...VESTAS, '10', String(price), String(-10 * price)];
		const r = read(file(buy('2026-01-02', 20), buy('2026-02-02', 200), ['2026-02-03', 'TRADING', 'BUY_CANCELLED', ...VESTAS, '-10', '200', '2000']));
		expect(r.holdings).toEqual([{ ticker: 'VWS', amount: 200 }]);
	});
	it.each([
		['a split booked as old shares out, new ones in', [['SPLIT', '-10', ''], ['SPLIT', '100', '']]],
		['a reverse split', [['SPLIT', '-10', ''], ['SPLIT', '1', '']]],
		['bonus shares under another name', [['BONUS_ISSUE', '10', '']]],
		['a stock dividend with a fee as its amount', [['STOCK_DIVIDEND', '1', '-3.00']]]
	] as const)('keeps the value through %s', (_, actions) => {
		const r = read(file(['2026-01-02', 'TRADING', 'BUY', ...VESTAS, '10', '100', '-1000'], ...actions.map(([t, sh, am]): Row => ['2026-02-02', 'CORPORATE_ACTION', t, ...VESTAS, sh, '', am])));
		expect(r.holdings).toEqual([{ ticker: 'VWS', amount: 1000 }]);
	});
	it('keeps the order within a day of a file that runs newest first and has no times', () => {
		const noTime = (t: string) => t.replace('"datetime"', '"x"').replace(/^"\d{4}-[^"]*T[^"]*"/gm, '""');
		const r = read(
			noTime(
				file(
					['2026-01-03', 'CASH', 'CARD_TRANSACTION', '', 'Bakery', '', '', '', '-4'],
					['2026-01-02', 'CORPORATE_ACTION', 'SPLIT', ...VESTAS, '90', '', ''],
					['2026-01-02', 'TRADING', 'BUY', ...VESTAS, '10', '100', '-1000']
				)
			)
		);
		expect(r.holdings).toEqual([{ ticker: 'VWS', amount: 1000 }]);
	});
	it('takes the separator from the header, whatever the booking texts hold', () => {
		const text = file(['2026-01-02', 'TRADING', 'BUY', ...VESTAS, '10', '20', '-200']).replace('"text"', '"Order\nRef; 123\t4"');
		expect(read(text).holdings).toEqual([{ ticker: 'VWS', amount: 200 }]);
		expect(read('\uFEFF' + text.replace('"Order\nRef; 123\t4"', 'Cafe; Berlin').replaceAll('"', '')).holdings).toEqual([{ ticker: 'VWS', amount: 200 }]);
	});
	it('prefers the price in the file to a market price from before the last trade or split', () => {
		const price = () => ({ value: 100, currency: 'DKK', asOf: '2026-03-01' });
		const buy: Row = ['2026-01-02', 'TRADING', 'BUY', ...VESTAS, '10', '20', '-200'];
		const amount = (...more: Row[]) => read(file(buy, ...more), { ...eur, price }).holdings[0].amount;
		expect(amount()).toBe(133.33);
		expect(amount(['2026-12-02', 'TRADING', 'BUY', ...VESTAS, '10', '30', '-300'])).toBe(600);
		expect(amount(['2026-12-02', 'CORPORATE_ACTION', 'SPLIT', ...VESTAS, '90', '', ''])).toBe(200);
	});
	it('says when prices were converted', () => {
		const r = read(file(['2026-01-02', 'TRADING', 'BUY', ...VESTAS, '10', '20', '-200']), { ...eur, currency: 'USD' });
		expect(importSummary(r, '€1')).toContain('Converted at ECB reference rates: 1 price from EUR.');
	});
	it('reports a file with a header only', () => expect(read(HEADER).problem).toBe('headerOnly'));
});

describe('other transaction lists', () => {
	it('refuses them instead of reading sales and dividends as holdings', () => {
		const csv = 'date;status;description;type;isin;shares;price;amount\n2026-01-02;Executed;Vestas;Buy;DK0061539921;100;15,00;-1.500,00\n2026-03-02;Executed;Vestas;Sell;DK0061539921;40;20,00;800,00\n';
		const r = read(csv);
		expect(r).toMatchObject({ holdings: [], problem: 'transactions' });
		expect(importSummary(r, '€1')).toContain('lists transactions, not what you hold now');
	});
	it.each([
		'Action,Time,ISIN,Ticker,Name,No. of shares,Total\nMarket sell,2026-03-02 10:00:00,US88160R1014,TSLA,Tesla,10,1909.09\n',
		'Action,Time,ISIN,Ticker,Name,No. of shares,Total\nDividend (Ordinary),2026-03-02 10:00:00,US88160R1014,TSLA,Tesla,10,4.50\n',
		'Datum,Tijd,Product,ISIN,Aantal,Koers,Waarde,Order ID\n02-03-2026,10:00,VESTAS,DK0061539921,10,"20,00","-200,00",x\n',
		'Run Date,Action,Symbol,Amount\n03/02/2026,YOU SOLD TESLA INC (TSLA) (Cash),TSLA,2000\n',
		'2026/03/02,Sell,Vestas,800\n',
		'"Mar 2, 2026",Sell,Vestas,800\n',
		'20260302,SELL,Vestas,800\n'
	])('refuses %j', (csv) => expect(read(csv).problem).toBe('transactions'));
	it('reads positions with market values even when a rating or side says Buy', () => {
		expect(read('Symbol,Market Value,Analyst Rating,Next Earnings Date\nTSLA,"2,000.00",Buy,02/24/2027\n', { ...eur }).holdings).toEqual([{ ticker: 'TSLA', amount: 2000 }]);
	});
	it('does not take a fund of the same name with another ISIN for the listed one', () => {
		const funds = [{ ticker: 'ICLN', name: 'iShares Global Clean Energy', isin: 'US4642882249', group: 'fund' }];
		const csv = (isin: string) => parseBrokerCsv(`ISIN;Name;Value\n${isin};iShares Global Clean Energy;100\n`, funds, eur).holdings[0].ticker;
		expect([csv('US4642882249'), csv('IE00B1XNHC34')]).toEqual(['ICLN', OTHER]);
	});
	it('still reads positions that carry a date', () => {
		expect(read('Date;ISIN;Value\n2026-01-02;DK0061539921;1.200,00\n').holdings).toEqual([{ ticker: 'VWS', amount: 1200 }]);
	});
});
