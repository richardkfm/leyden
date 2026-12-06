import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { px, readEmber } from './fetch-data.ts';
import { readIshares } from './fetch-funds.ts';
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

describe('iShares holdings file', () => {
	const head = 'iShares Global Clean Energy ETF\nFund Holdings as of,"Dec 03, 2026"\n\xa0\n';
	const table = (n: number) =>
		'Ticker,Name,Sector,Asset Class,Market Value,Weight (%),Location,Market Currency\n' +
		Array.from({ length: n }, (_, i) => `T${i},"Company ${i}",Utilities,Equity,"1,000",${(1 + i / 10).toFixed(2)},Denmark,DKK`).join('\n');

	it('reads the date and the holdings table', () => {
		const r = readIshares(head + table(40));
		expect(r.asOf).toBe('2026-12-03');
		expect(r.table).toHaveLength(40);
		expect(r.table[2]).toMatchObject({ Ticker: 'T2', 'Weight (%)': '1.20', Location: 'Denmark' });
	});

	it('stops without the header line, the date, or with far fewer holdings', () => {
		expect(() => readIshares(head + table(40).split('\n').slice(1).join('\n'))).toThrow(/no "Ticker," header/);
		expect(() => readIshares(table(40))).toThrow(/no "Fund Holdings as of"/);
		expect(() => readIshares(head + table(5))).toThrow(/ICLN holdings: 5 found/);
	});
});
