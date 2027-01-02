import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { px, readEmber } from './fetch-data.ts';
import { amundiUcits, checkWhole, invescoUcits, ishares, vanguardUcits } from './fetch-funds.ts';
import { atLeast, getJson, getText, writeAll } from './http.ts';

afterEach(() => vi.unstubAllGlobals());

/** Answers each request with the first matching body; a Response is passed through as it is. */
function serve(routes: [match: (url: string, init?: RequestInit) => boolean, body: unknown][]) {
	const fetch = vi.fn(async (url: string, init?: RequestInit) => {
		const hit = routes.find(([m]) => m(url, init));
		if (!hit) return new Response('Not found', { status: 404 });
		const body = hit[1];
		return body instanceof Response ? body : new Response(typeof body === 'string' ? body : JSON.stringify(body));
	});
	vi.stubGlobal('fetch', fetch);
	return fetch;
}

describe('http helpers', () => {
	it('return the body of a successful response', async () => {
		serve([[() => true, { ok: 1 }]]);
		expect(await getText('https://a.example/x')).toBe('{"ok":1}');
		expect(await getJson('https://a.example/x')).toEqual({ ok: 1 });
	});

	it('throw on an HTTP error and on a body that is not JSON', async () => {
		serve([
			[(u) => u.endsWith('/down'), new Response('Bad gateway', { status: 502 })],
			[(u) => u.endsWith('/html'), '<html>Maintenance</html>']
		]);
		await expect(getText('https://a.example/down')).rejects.toThrow('https://a.example/down: HTTP 502');
		await expect(getJson('https://a.example/html')).rejects.toThrow(/not JSON/);
	});

	it('atLeast passes a long enough list and stops a short one', () => {
		expect(atLeast('rows', [1, 2], 2)).toEqual([1, 2]);
		expect(() => atLeast('rows', [1], 2)).toThrow('rows: 1 found, expected at least 2');
	});

	it('writeAll writes every file and leaves no temporary file', () => {
		const dir = mkdtempSync(join(tmpdir(), 'leyden-fetch-'));
		writeAll({ [join(dir, 'a.csv')]: 'a\n', [join(dir, 'b.csv')]: 'b\n' });
		expect(readdirSync(dir).sort()).toEqual(['a.csv', 'b.csv']);
		expect(readFileSync(join(dir, 'b.csv'), 'utf8')).toBe('b\n');
	});
});

describe('Ember', () => {
	const header = 'Area,ISO 3 code,Area type,EU member,Year,Electricity source,Generation (TWh)\n';
	const country = (i: number) =>
		[2024, 2025].map((y) => `Country ${i},C${String(i).padStart(2, '0')},Country or economy,False,${y},Demand,${100 + i + y - 2024}`).join('\n');

	it('reads demand for both years by country', () => {
		const e = readEmber(header + Array.from({ length: 60 }, (_, i) => country(i)).join('\n'));
		expect(e.demand.size).toBe(60);
		expect(e.demand.get('C07')).toEqual({ 2024: 107, 2025: 108 });
		expect(e.names.get('C07')).toBe('Country 7');
	});

	it('stops when the file holds far fewer countries, as an error page would', () => {
		expect(() => readEmber('<html><body>Service unavailable</body></html>')).toThrow(/Ember countries with demand: 0 found/);
		expect(() => readEmber(header + country(1))).toThrow(/1 found/);
	});
});

describe('IRENA', () => {
	const meta = {
		variables: [
			{ code: 'Country/area', values: ['DEU', 'FRA'], valueTexts: ['Germany', 'France'] },
			{ code: 'Year', values: ['0', '1'], valueTexts: ['2024', '2025'] }
		]
	};

	it('queries the matching values and labels the answer', async () => {
		const fetch = serve([
			[(_, init) => init?.method === 'POST', { data: [{ key: ['DEU', '1'], values: ['180000'] }] }],
			[() => true, meta]
		]);
		const rows = await px('T.px', { Year: (t) => t === '2025' });
		expect(rows).toEqual([{ codes: { 'Country/area': 'DEU', Year: '1' }, labels: { 'Country/area': 'Germany', Year: '2025' }, value: 180000 }]);
		expect(JSON.parse(String(fetch.mock.calls[1][1]?.body)).query).toEqual([
			{ code: 'Country/area', selection: { filter: 'item', values: ['DEU', 'FRA'] } },
			{ code: 'Year', selection: { filter: 'item', values: ['1'] } }
		]);
	});

	it('stops when the metadata or the data request fails', async () => {
		serve([[(_, init) => init?.method === 'POST', new Response('', { status: 500 })], [() => true, meta]]);
		await expect(px('T.px', {})).rejects.toThrow(/HTTP 500/);
		serve([]);
		await expect(px('T.px', {})).rejects.toThrow(/HTTP 404/);
	});
});

describe('fund holdings', () => {
	const any = () => true;
	const columns = (over: object = {}) => ({
		componentsByNameMap: { holdings: { containersByNameMap: { all: { dataPointsByNameMap: {
			asOfDate: { value: 20261231 }, isin: { value: ['ES0144580Y14', null] }, issueName: { value: ['IBERDROLA SA', 'EUR CASH'] },
			holdingPercent: { value: [99.5, 0.5] }, countryOfRisk: { value: ['Spain', 'European Union'] }, ...over
		} } } } }
	});

	it('reads the iShares table by column', async () => {
		serve([[(u) => u.endsWith('portfolioId=251911'), columns()]]);
		expect(await ishares('251911')).toEqual({
			asOf: '2026-12-31',
			positions: [{ isin: 'ES0144580Y14', name: 'IBERDROLA SA', pct: 99.5, country: 'Spain' }, { isin: '', name: 'EUR CASH', pct: 0.5, country: 'European Union' }]
		});
	});

	it('reads a US fund from the US site', async () => {
		serve([[(u) => u.includes('targetSite=us-ishares') && u.endsWith('portfolioId=239738'), columns()]]);
		expect((await ishares('239738', 'us')).positions).toHaveLength(2);
	});

	it('stops when iShares changes the table', async () => {
		serve([[any, columns({ isin: { value: ['ES0144580Y14'] } })]]);
		await expect(ishares('1')).rejects.toThrow(/columns differ/);
		serve([[any, {}]]);
		await expect(ishares('1')).rejects.toThrow(/no date/);
	});

	it('reads Invesco without countries, and Amundi fractions as percent', async () => {
		serve([
			[(u) => u.includes('invesco'), { effectiveDate: '2026-12-31', holdings: [{ name: 'FIRST SOLAR', isin: 'US3364331070', weight: 100 }, { name: 'Cash', weight: null }] }],
			[(u) => u.includes('amundi'), { products: [{ composition: { compositionData: [{ compositionCharacteristics: { date: '2026-12-30', isin: 'DK0061539921', name: 'VESTAS', weight: 0.25, countryOfRisk: 'Denmark' } }] } }] }]
		]);
		const inv = await invescoUcits('IE00BM8QRZ79');
		expect(inv.positions).toEqual([{ isin: 'US3364331070', name: 'FIRST SOLAR', pct: 100 }, { isin: '', name: 'Cash', pct: 0 }]);
		expect(await amundiUcits('FR0010524777')).toEqual({ asOf: '2026-12-30', positions: [{ isin: 'DK0061539921', name: 'VESTAS', pct: 25, country: 'Denmark' }] });
	});

	const item = (isin: string, pct: number) => ({ issuerName: isin, marketValuePercentage: pct, isin, bloombergIsoCountry: 'US', effectiveDate: '2026-11-30' });
	const page = (items: object[], totalHoldings: number, lastItemKey: string | null) => ({ data: { borHoldings: [{ holdings: { items, totalHoldings, lastItemKey } }] } });

	it('follows the Vanguard pages to the end', async () => {
		serve([
			[(_, i) => JSON.parse(String(i?.body)).query.includes('lastItemKey: "{\\"k\\":1}"'), page([item('B', 40)], 2, null)],
			[any, page([item('A', 60)], 2, '{"k":1}')]
		]);
		expect((await vanguardUcits('9679')).positions.map((p) => p.isin)).toEqual(['A', 'B']);
	});

	it('stops when Vanguard gives fewer holdings than it says', async () => {
		serve([[any, page([item('A', 60)], 2, null)]]);
		await expect(vanguardUcits('9679')).rejects.toThrow(/1 of 2 holdings/);
		serve([[any, { data: null, errors: [] }]]);
		await expect(vanguardUcits('9679')).rejects.toThrow(/empty page/);
	});

	it('accepts only a whole fund with a date', () => {
		const f = (pct: number, asOf = '2026-12-31') => ({ asOf, positions: [{ isin: 'US3364331070', name: 'X', pct }] });
		expect(checkWhole('F', f(99.4)).positions).toHaveLength(1);
		expect(() => checkWhole('F', f(0.994))).toThrow(/add up to 0.994%/);
		expect(() => checkWhole('F', f(100, ''))).toThrow(/bad date/);
		const p = { isin: 'US3364331070', name: 'X', pct: 100 };
		expect(() => checkWhole('F', { asOf: '2026-12-31', positions: [{ ...p, isin: '' }] })).toThrow(/100% has no ISIN/);
		expect(() => checkWhole('F', { asOf: '2026-12-31', positions: [{ ...p, country: '' }] })).toThrow(/100% has no known country/);
	});
});
