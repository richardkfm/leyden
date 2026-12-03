import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDataset } from './data.ts';
import { parseCsv, toCsv } from './domain/csv.ts';

const read = (f: string) => readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8');
const files = { sources: read('sources.csv'), countries: read('countries.csv'), world: read('world.csv') };

describe('csv', () => {
	it('round-trips quoted fields', () => {
		const rows = [['a', 'b,c', 'say "hi"', 'x\ny']];
		expect(parseCsv(toCsv(['h1', 'h2', 'h3', 'h4'], rows)).slice(1)).toEqual(rows);
	});
	it('handles CRLF and a missing final newline', () => {
		expect(parseCsv('a,b\r\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
	});
});

describe('committed data', () => {
	const ds = buildDataset(files);

	it('every country value has a known source', () => {
		const ids = new Set(ds.sources.map((s) => s.id));
		for (const c of Object.values(ds.countries))
			for (const d of Object.values(c.values)) expect(ids.has(d!.sourceId)).toBe(true);
	});

	it('has the headline figures', () => {
		expect(ds.world.built.value).toBeGreaterThan(4);
		expect(ds.world.target.value).toBe(11.2);
	});

	it('covers the large markets on the sourced layers', () => {
		for (const id of ['156', '840', '356', '276']) {
			expect(ds.countries[id].values.built).toBeDefined();
			expect(ds.countries[id].values.added).toBeDefined();
			expect(ds.countries[id].values.demand).toBeDefined();
		}
	});
});

describe('buildDataset rejects unsourced or malformed rows', () => {
	const header = 'iso3,iso_num,name,metric,year,value,unit,source_id\n';
	const row = (over: Partial<Record<string, string>>) => {
		const r = { iso3: 'DEU', iso_num: '276', name: 'Germany', metric: 'built', year: '2025', value: '1', unit: 'GW', source_id: 'irena-stat-2026', ...over };
		return header + Object.values(r).join(',') + '\n';
	};
	it.each([
		['unknown source', { source_id: 'nope' }],
		['empty source', { source_id: '' }],
		['bad value', { value: 'abc' }],
		['empty value', { value: '' }],
		['bad code', { iso_num: '27' }],
		['unknown metric', { metric: 'mood' }]
	])('%s', (_name, over) => {
		expect(() => buildDataset({ ...files, countries: row(over) })).toThrow();
	});
	it('rejects duplicates', () => {
		const r = row({});
		expect(() => buildDataset({ ...files, countries: r + r.split('\n')[1] + '\n' })).toThrow(/duplicate/);
	});
	it('accepts a valid row', () => {
		expect(buildDataset({ ...files, countries: row({}) }).countries['276'].values.built?.value).toBe(1);
	});
});
