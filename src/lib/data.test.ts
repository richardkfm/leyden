import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDataset } from './data.ts';

const read = (f: string) => readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8');
const files = { sources: read('sources.csv'), countries: read('countries.csv'), world: read('world.csv'), fx: read('fx.csv'), companies: read('companies.csv'), capacity: read('company-capacity.csv'), companyCountries: read('company-countries.csv'), fundHoldings: read('fund-holdings.csv'), fundCountries: read('fund-countries.csv'), shares: read('company-shares.csv') };
/** For fixtures with a few countries only: country splits name countries the fixture lacks. */
const NO_SPLITS = files.companyCountries.split('\n')[0] + '\n';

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
		expect(() => buildDataset({ ...files, companyCountries: NO_SPLITS, countries: row(over) })).toThrow();
	});
	it('rejects duplicates', () => {
		const r = row({});
		expect(() => buildDataset({ ...files, countries: r + r.split('\n')[1] + '\n' })).toThrow(/duplicate/);
	});
	it('accepts a valid row', () => {
		expect(buildDataset({ ...files, companyCountries: NO_SPLITS, countries: row({}) }).countries['276'].values.built?.value).toBe(1);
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
		expect(() => buildDataset({ ...files, companyCountries: NO_SPLITS, countries: row(over) })).toThrow();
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

	it('numbers sources in the order /sources lists them: datasets, company reports, fund files, each in file order', () => {
		const sources = buildDataset(files).sources;
		expect(sources.map((s) => s.n)).toEqual(sources.map((_, i) => i + 1));
		const kinds = sources.map((s) => s.kind);
		expect(kinds).toEqual([...kinds].sort((a, b) => ['dataset', 'report', 'fund'].indexOf(a) - ['dataset', 'report', 'fund'].indexOf(b)));
		expect(new Set(kinds)).toEqual(new Set(['dataset', 'report', 'fund']));
		const fileOrder = files.sources.trim().split('\n').slice(1).map((l) => l.split(',')[0]);
		for (const k of ['dataset', 'report', 'fund']) {
			const ids = sources.filter((s) => s.kind === k).map((s) => s.id);
			expect(ids).toEqual(fileOrder.filter((id) => ids.includes(id)));
		}
		const byId = Object.fromEntries(sources.map((s) => [s.id, s]));
		expect(byId['natural-earth'].kind).toBe('dataset');
		expect(byId[buildDataset(files).funds.ICLN.sourceId].kind).toBe('fund');
	});

	it('keeps partial country data partial', () => {
		const c = buildDataset({ ...files, companyCountries: NO_SPLITS, countries: row({}) }).countries['276'];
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

describe('company capacity and fund holdings', () => {
	const ds = buildDataset(files);
	const capHead = 'ticker,metric,value,unit,as_of,source_id,basis,note\n';
	const cap = (row: string) => buildDataset({ ...files, capacity: capHead + row + '\n' });
	it('loads the committed figures with known sources', () => {
		const ids = new Set(ds.sources.map((s) => s.id));
		for (const figs of Object.values(ds.capacity)) for (const f of Object.values(figs)) expect(ids.has(f!.sourceId)).toBe(true);
		expect(ds.capacity.FSLR?.shipped_gw_per_year?.value).toBe(17.5);
	});
	it('reads the basis each figure states', () => {
		expect(ds.capacity.BEP?.owned_gw?.basis).toBe('consolidated');
		expect(ds.capacity.RWE?.owned_gw?.basis).toBe('pro_rata');
		expect(ds.capacity['1211']?.storage_gwh_per_year?.basis).toBe('lower_bound');
		expect(ds.capacity.FSLR?.shipped_gw_per_year?.basis).toBeNull();
		expect(() => cap('FSLR,shipped_gw_per_year,1,GW,2025-12-31,fslr-10k-2025,gross,x')).toThrow(/basis/);
	});
	it('tags a figure only where its note says so', () => {
		const said: Record<string, RegExp> = { consolidated: /consolidated|controlled|at 100%/, pro_rata: /pro rata|net ownership|attributable/, lower_bound: /lower bound/ };
		for (const figs of Object.values(ds.capacity))
			for (const f of Object.values(figs)) if (f!.basis) expect(f!.note).toMatch(said[f!.basis]);
	});

	it('rejects unsourced, unknown or malformed capacity rows', () => {
		expect(() => cap('FSLR,shipped_gw_per_year,1,GW,2025-12-31,nowhere,,x')).toThrow(/unknown source_id/);
		expect(() => cap('NOPE,shipped_gw_per_year,1,GW,2025-12-31,fslr-10k-2025,,x')).toThrow(/not a listed company/);
		expect(() => cap('ICLN,owned_gw,1,GW,2025-12-31,fslr-10k-2025,,x')).toThrow(/not a listed company/);
		expect(() => cap('FSLR,made_up,1,GW,2025-12-31,fslr-10k-2025,,x')).toThrow(/unknown metric/);
		expect(() => cap('FSLR,storage_gwh_per_year,1,GW,2025-12-31,fslr-10k-2025,,x')).toThrow(/unit/);
		expect(() => cap('FSLR,owned_gw,-1,GW,2025-12-31,fslr-10k-2025,,x')).toThrow(/value/);
		expect(() => cap('FSLR,owned_gw,1,GW,2025-13-45,fslr-10k-2025,,x')).toThrow(/as_of/);
		expect(() => cap('FSLR,owned_gw,1,GW,2025-12-31,fslr-10k-2025,,x\nFSLR,owned_gw,2,GW,2025-12-31,fslr-10k-2025,,x')).toThrow(/duplicate/);
	});
	it('loads company figures by country and checks them against the totals', () => {
		const head = 'ticker,iso_num,metric,value,unit,as_of,source_id,note\n';
		const split = (rows: string) => buildDataset({ ...files, companyCountries: head + rows + '\n' });
		const ok = split('ORSTED,208,owned_gw,2,GW,2025-12-31,orsted-ar-2025,x\nORSTED,826,owned_gw,3.5,GW,2025-12-31,orsted-ar-2025,x');
		expect(ok.countryFigures.ORSTED).toEqual([
			{ iso: '208', metric: 'owned_gw', value: 2, asOf: '2025-12-31', sourceId: 'orsted-ar-2025', note: 'x' },
			{ iso: '826', metric: 'owned_gw', value: 3.5, asOf: '2025-12-31', sourceId: 'orsted-ar-2025', note: 'x' }
		]);
		expect(() => split('ORSTED,208,owned_gw,2,GW,2025-12-31,nowhere,x')).toThrow(/unknown source_id/);
		expect(() => split('ICLN,840,owned_gw,2,GW,2025-12-31,orsted-ar-2025,x')).toThrow(/not a listed company/);
		const orsted = split('ORSTED,356,owned_gw,2,GW,2025-12-31,orsted-ar-2025,x').companies.find((c) => c.ticker === 'ORSTED')!;
		expect(orsted.countries).not.toContain('356');
		expect(orsted.figureCountries).toEqual(['356']);
		expect(() => split('ORSTED,IN,owned_gw,2,GW,2025-12-31,orsted-ar-2025,x')).toThrow(/iso_num/);
		expect(() => split('ORSTED,999,owned_gw,2,GW,2025-12-31,orsted-ar-2025,x')).toThrow(/iso_num/);
		expect(() => split('ORSTED,208,owned_gw,2,GWh,2025-12-31,orsted-ar-2025,x')).toThrow(/unit/);
		expect(() => split('ORSTED,208,storage_gwh_per_year,2,GWh,2025-12-31,orsted-ar-2025,x')).toThrow(/no storage_gwh_per_year/);
		expect(() => split('ORSTED,208,owned_gw,2,GW,2024-12-31,orsted-ar-2025,x')).toThrow(/as_of must match/);
		expect(() => split('ORSTED,208,owned_gw,2,GW,2025-12-31,orsted-ar-2025,x\nORSTED,208,owned_gw,1,GW,2025-12-31,orsted-ar-2025,x')).toThrow(/duplicate/);
		expect(() => split('ORSTED,208,owned_gw,6,GW,2025-12-31,orsted-ar-2025,x\nORSTED,826,owned_gw,6,GW,2025-12-31,orsted-ar-2025,x')).toThrow(/more than its total/);
	});
	it('rejects a row with an unquoted comma', () => {
		const head = files.sources.split('\n')[0];
		expect(() => buildDataset({ ...files, sources: files.sources + 'x,P,T,2026,L,https://a,https://a,one, two\n' })).toThrow(/9 fields, the header has 8/);
		expect(head.split(',')).toHaveLength(8);
	});
	it('loads fund holdings and country weights from the issuers', () => {
		const icln = ds.funds.ICLN!;
		expect(icln.holdings.length).toBeGreaterThan(0);
		expect(icln.holdings.reduce((s, h) => s + h.weight, 0)).toBeLessThanOrEqual(1);
		expect(Math.abs(icln.countries.reduce((s, c) => s + c.weight, 0) - 1)).toBeLessThan(0.02);
	});
	it('rejects fund rows that are not sourced or do not add up', () => {
		const h = 'fund,ticker,weight_pct,as_of,source_id\n';
		expect(() => buildDataset({ ...files, fundHoldings: h + 'ICLN,FSLR,7,2026-12-02,nowhere\n' })).toThrow(/unknown source_id/);
		expect(() => buildDataset({ ...files, fundHoldings: h + 'FSLR,IBE,7,2026-12-02,ishares-icln-holdings\n' })).toThrow(/not a listed fund/);
		expect(() => buildDataset({ ...files, fundHoldings: h + 'ICLN,FSLR,170,2026-12-02,ishares-icln-holdings\n' })).toThrow(/weight_pct/);
		const c = 'fund,iso_num,weight_pct,as_of,source_id\n';
		expect(() => buildDataset({ ...files, fundCountries: c + 'ICLN,840,50,2026-12-02,ishares-icln-holdings\n' })).toThrow(/100%/);
	});
});

describe('shares issued', () => {
	const ds = buildDataset(files);

	it('covers every company listed outside the US, where the provider rarely gives a market value', () => {
		const abroad = ds.companies.filter((c) => c.group !== 'fund' && c.currency !== 'USD').map((c) => c.ticker);
		expect(abroad.length).toBeGreaterThan(20);
		for (const t of abroad) expect(ds.shares[t], t).toBeDefined();
	});
	it.each([
		['an unknown company', 'XXX,1000000000,2025-12-31,orsted-ar-2025,n', /not a listed company/],
		['a fund', 'ICLN,1000000000,2025-12-31,orsted-ar-2025,n', /not a listed company/],
		['an unknown source', 'ORSTED,1000000000,2025-12-31,nope,n', /unknown source_id/],
		['a malformed date', 'ORSTED,1321197680,31.12.2025,orsted-ar-2025,n', /as_of/],
		['a small count', 'ORSTED,1321,2025-12-31,orsted-ar-2025,n', /whole number/],
		['separators', 'ORSTED,1.321.197.680,2025-12-31,orsted-ar-2025,n', /whole number/],
		['a duplicate', 'ORSTED,1000000000,2025-12-31,orsted-ar-2025,n\nORSTED,1000000000,2025-12-31,orsted-ar-2025,n', /duplicate ORSTED/]
	])('rejects %s', (_, row, error) => {
		expect(() => buildDataset({ ...files, shares: 'ticker,shares,as_of,source_id,note\n' + row + '\n' })).toThrow(error);
	});
	it('rejects an ISIN whose check digit is wrong, and one given to two companies', () => {
		expect(() => buildDataset({ ...files, companies: files.companies.replace('DK0060094928', 'DK0060094929') })).toThrow(/ISIN/);
		expect(() => buildDataset({ ...files, companies: files.companies.replace('DK0060094928', 'DK0061539921') })).toThrow(/duplicate ISIN/);
	});
});
