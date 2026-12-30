import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Company } from '#lib/data.ts';
import { PriceFiles } from './pricefiles.ts';

const co = (ticker: string, currency: string): Company => ({ ticker, name: ticker, exchange: 'X', currency, group: 'win', role: '', countries: ['208'], sourceId: 's' });
const companies = [co('VWS', 'DKK'), co('1211', 'HKD'), co('373220', 'KRW')];

/** Made-up prices in the layout of an iShares file. */
const file = (day: string, rows: string[]) =>
	`iShares Test ETF\nFund Holdings as of,"${day}"\n\nTicker,Name,Asset Class,Weight (%),Price,Currency,FX Rate,Market Currency\n${rows.join('\n')}\n`;

function setup() {
	const dir = mkdtempSync(join(tmpdir(), 'leyden-prices-'));
	let now = Date.parse('2026-12-28');
	const logs: string[] = [];
	const p = new PriceFiles(dir, companies, () => now, (m) => logs.push(m));
	return { dir, p, logs, wait: () => (now += 61_000), write: (name: string, text: string) => writeFileSync(join(dir, name), text) };
}

describe('PriceFiles', () => {
	it("reads the price as US dollars and converts it with the file's own rate", () => {
		const { p, write } = setup();
		write('a.csv', file('Dec 24, 2026', ['VWS,VESTAS,Equity,1.0,20.00,USD,7.00,DKK', '373220,LG,Equity,1.0,"1,250.00",USD,"1,300.00",KRW', '1211,MINING CO,Equity,1.0,9.00,USD,3.75,SAR']));
		expect(p.get('VWS')).toEqual({ price: 140, usd: 20, asOf: '2026-12-24' });
		expect(p.get('373220')).toMatchObject({ price: 1_625_000, usd: 1250 });
		// The same ticker on another exchange is another company.
		expect(p.get('1211')).toBeUndefined();
		expect(p.get('constructor')).toBeUndefined();
	});
	it('takes the newest file that has the company, and picks up new files', () => {
		const { p, write, wait } = setup();
		expect(p.get('VWS')).toBeUndefined();
		write('b.csv', file('Dec 24, 2026', ['VWS,VESTAS,Equity,1.0,20.00,USD,7.00,DKK']));
		write('z.csv', file('Nov 24, 2026', ['VWS,VESTAS,Equity,1.0,10.00,USD,7.00,DKK', '1211,BYD,Equity,1.0,7.00,USD,7.80,HKD']));
		// Looked at again only after a minute.
		expect(p.get('VWS')).toBeUndefined();
		wait();
		expect(p.get('VWS')).toMatchObject({ usd: 20, asOf: '2026-12-24' });
		expect(p.get('1211')).toMatchObject({ usd: 7, asOf: '2026-11-24' });
	});
	it('says which file it cannot read and still reads the others, and works without a folder', () => {
		const { dir, p, write, logs, wait } = setup();
		write('a.csv', '<html>Access denied</html>');
		write('b.csv', file('Dec 24, 2026', ['VWS,VESTAS,Equity,1.0,20.00,USD,7.00,DKK', '1211,BYD,Equity,1.0,-,USD,7.80,HKD']));
		expect(p.get('VWS')).toBeDefined();
		expect(p.get('1211')).toBeUndefined();
		expect(logs).toEqual([expect.stringContaining('a.csv was not read')]);
		// A broken link or a file dated by mistake in the far future costs only itself.
		symlinkSync(join(dir, 'gone'), join(dir, 'c.csv'));
		write('d.csv', file('Dec 24, 2062', ['VWS,VESTAS,Equity,1.0,99.00,USD,7.00,DKK']));
		write('e.csv', file('Dec 25, 2026', ['XYZ,OTHER,Equity,1.0,99.00,USD,7.00,DKK']));
		wait();
		expect(p.get('VWS')).toMatchObject({ usd: 20 });
		expect(logs.slice(2)).toEqual([expect.stringContaining('c.csv'), expect.stringContaining('in the future'), expect.stringContaining('no price for a company')]);
		rmSync(dir, { recursive: true });
		wait();
		expect(p.get('VWS')).toBeUndefined();
	});
});
