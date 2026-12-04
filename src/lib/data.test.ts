import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDataset } from './data.ts';
import { parseCsv, toCsv } from './domain/csv.ts';

const read = (f: string) => readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8');
const files = { sources: read('sources.csv'), countries: read('countries.csv'), world: read('world.csv'), fx: read('fx.csv'), companies: read('companies.csv') };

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

describe('buildDataset: more malformed input', () => {
	const header = 'iso3,iso_num,name,metric,year,value,unit,source_id\n';
	const row = (over: Partial<Record<string, string>>) => {
		const r = { iso3: 'DEU', iso_num: '276', name: 'Germany', metric: 'built', year: '2025', value: '1', unit: 'GW', source_id: 'irena-stat-2026', ...over };
		return header + Object.values(r).join(',') + '\n';
	};
	it.each([
		['bad iso3', { iso3: 'De' }],
		['fractional year', { year: '2025.5' }],
		['empty year', { year: '' }],
		['blank value', { value: ' ' }]
	])('rejects %s', (_name, over) => {
		expect(() => buildDataset({ ...files, countries: row(over) })).toThrow();
	});

	it('rejects sources without required fields or with duplicate ids', () => {
		const head = 'id,publisher,title,year,licence,url,used_for\n';
		expect(() => buildDataset({ ...files, sources: head + 'x,,T,2026,,,\n' })).toThrow(/required/);
		expect(() => buildDataset({ ...files, sources: files.sources + files.sources.split('\n')[1] + '\n' })).toThrow(/duplicate/);
	});

	it('rejects a world file missing the target or with an unknown source', () => {
		const head = 'metric,year,value,unit,source_id\n';
		expect(() => buildDataset({ ...files, world: head + 'built,2025,5,TW,irena-stat-2026\n' })).toThrow(/missing target/);
		expect(() => buildDataset({ ...files, world: files.world + 'mix_extra,2025,1,GW,nope\n' })).toThrow(/unknown source_id/);
	});

	it('rejects a duplicate world metric', () => {
		expect(() => buildDataset({ ...files, world: files.world + 'target,2030,99,TW,irena-cop31-2026\n' })).toThrow(/duplicate/);
	});

	it('numbers sources in file order', () => {
		expect(buildDataset(files).sources.map((s) => s.n)).toEqual(buildDataset(files).sources.map((_, i) => i + 1));
	});

	it('keeps partial country data partial', () => {
		const c = buildDataset({ ...files, countries: row({}) }).countries['276'];
		expect(Object.keys(c.values)).toEqual(['built']);
		expect(c.values.demand).toBeUndefined();
	});
});

describe('committed data units match the layer units', () => {
	const ds = buildDataset(files);
	const units: Record<string, string> = { built: 'GW', added: 'GW', planned: 'GW', batteries: 'GW', demand: '% a year', gap: '%' };
	it('every country value uses its layer unit', () => {
		for (const c of Object.values(ds.countries))
			for (const [k, d] of Object.entries(c.values)) expect(d!.unit, `${c.iso3} ${k}`).toBe(units[k]);
	});
	it('world figures are in TW', () => {
		expect(ds.world.built.unit).toBe('TW');
		expect(ds.world.target.unit).toBe('TW');
	});
});

describe('world series, fx and companies', () => {
	const ds = buildDataset(files);
	it('has a capacity history ending at the built figure', () => {
		expect(ds.history.length).toBeGreaterThanOrEqual(10);
		expect(ds.history.at(-1)!.value).toBe(ds.world.built.value);
	});
	it('regional additions add up to the world total', () => {
		const parts = ['china', 'eu', 'usa', 'india', 'rest'].reduce((s, k) => s + ds.world['added_' + k].value, 0);
		expect(parts).toBeCloseTo(ds.world.added_world.value, 0);
	});
	it('has euro and dollar rates and a rate for every company currency', () => {
		expect(ds.fx.perEur.EUR).toBe(1);
		for (const c of ds.companies) expect(ds.fx.perEur[c.currency]).toBeGreaterThan(0);
	});
	it('rejects unknown world metrics and companies in unknown groups', () => {
		expect(() => buildDataset({ ...files, world: files.world + 'mood,2025,1,TW,irena-stat-2026\n' })).toThrow(/unknown metric/);
		const bad = files.companies.replace(',own,', ',oil,');
		expect(() => buildDataset({ ...files, companies: bad })).toThrow(/unknown group/);
	});
});
