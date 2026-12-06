// Refreshes data/*.csv from free, openly licensed sources. Run: npm run fetch-data
// The app reads only the committed CSVs; it never calls these sources at runtime.
import { createRequire } from 'node:module';
import { parseCsvObjects, toCsv } from '../src/lib/domain/csv.ts';
import { fetchFunds } from './fetch-funds.ts';
import { atLeast, getJson, getText, writeAll } from './http.ts';

const require = createRequire(import.meta.url);
const countries = require('i18n-iso-countries');

const IRENA_TABLE =
	'https://pxweb.irena.org/api/v1/en/IRENASTAT/Power%20Capacity%20and%20Generation/';
const EMBER_CSV =
	'https://files.ember-energy.org/public-downloads/generation/outputs/release_generation_yearly_global.csv';
const YEAR = 2025;
/** The IRENA and Ember releases that hold YEAR, and the source ids of data/sources.csv they fill. */
const IRENA = { src: 'irena-stat-2026', country: 'Country_ELECSTAT_2026_H2_PX.px', region: 'Region_ELECSTAT_2026_H2_PX.px' };
const EMBER_SRC = 'ember-yearly-2026';

type PxVar = { code: string; values: string[]; valueTexts: string[] };

export async function px(table: string, pick: Record<string, (text: string) => boolean>) {
	const meta = await getJson<{ variables: PxVar[] }>(IRENA_TABLE + table);
	const query = meta.variables.map((v) => {
		const f = pick[v.code];
		const values = f ? v.values.filter((_, i) => f(v.valueTexts[i])) : v.values;
		if (!values.length) throw new Error(`IRENA ${table}: nothing matched for ${v.code}`);
		return { code: v.code, selection: { filter: 'item', values } };
	});
	const body = await getJson<{ data: { key: string[]; values: string[] }[] }>(IRENA_TABLE + table, {
		method: 'POST',
		body: JSON.stringify({ query, response: { format: 'json' } })
	});
	const text = (code: string, value: string) => {
		const v = meta.variables.find((x) => x.code === code)!;
		return v.valueTexts[v.values.indexOf(value)];
	};
	const codes = meta.variables.map((v) => v.code);
	return body.data.map((d) => ({
		codes: Object.fromEntries(codes.map((c, i) => [c, d.key[i]])),
		labels: Object.fromEntries(codes.map((c, i) => [c, text(c, d.key[i])])),
		value: Number(d.values[0])
	}));
}

const years = (t: string) => t === String(YEAR) || t === String(YEAR - 1);
const capacityFilter = {
	Technology: (t: string) => t === 'Total Renewable',
	'Data Type': (t: string) => t.startsWith('Electrical Installed Capacity'),
	'Grid connection': (t: string) => t === 'All',
	Year: years
};

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
const isoNum = (iso3: string): string | undefined => countries.alpha3ToNumeric(iso3);

/** Ember's yearly file: demand by country for YEAR and the year before, EU members, country names and world rows. */
export function readEmber(text: string) {
	const names = new Map<string, string>();
	const demand = new Map<string, Record<number, number>>();
	const eu = new Set<string>();
	const emberWorld: Record<string, string>[] = [];
	for (const r of parseCsvObjects(text)) {
		if (r['Area'] === 'World' && r['Year'] === String(YEAR)) emberWorld.push(r);
		if (r['EU member'] === 'True' && r['ISO 3 code']) eu.add(r['ISO 3 code']);
		if (r['Area type'] !== 'Country or economy' || !r['ISO 3 code']) continue;
		names.set(r['ISO 3 code'], r['Area']);
		if (r['Electricity source'] !== 'Demand') continue;
		const y = Number(r['Year']);
		if (y !== YEAR && y !== YEAR - 1) continue;
		const m = demand.get(r['ISO 3 code']) ?? {};
		m[y] = Number(r['Generation (TWh)']);
		demand.set(r['ISO 3 code'], m);
	}
	// About 90 countries have both years; an error page parses as a CSV without any.
	atLeast('Ember countries with demand', [...demand.values()].filter((m) => m[YEAR] && m[YEAR - 1]), 50);
	return { names, demand, eu, emberWorld };
}

async function main() {
	// Written together at the end, so a failed source leaves every file as it was.
	const files: Record<string, string> = {};
	const rows: (string | number)[][] = [];
	const { names, demand, eu, emberWorld } = readEmber(await getText(EMBER_CSV));

	// IRENA: renewable capacity by country
	const cap = await px(IRENA.country, capacityFilter);
	const byIso = new Map<string, { name: string; y: Record<number, number> }>();
	for (const c of cap) {
		if (!Number.isFinite(c.value)) continue;
		const iso3 = c.codes['Country/area'];
		const e = byIso.get(iso3) ?? { name: c.labels['Country/area'], y: {} };
		e.y[Number(c.labels.Year)] = c.value;
		byIso.set(iso3, e);
	}
	atLeast('IRENA countries', [...byIso.values()].filter((e) => e.y[YEAR] !== undefined), 150);

	const skipped: string[] = [];
	const add = (iso3: string, fallback: string, metric: string, value: number, unit: string, src: string) => {
		const num = isoNum(iso3);
		if (!num) return skipped.push(iso3);
		rows.push([iso3, num, names.get(iso3) ?? fallback, metric, YEAR, value, unit, src]);
	};
	for (const [iso3, e] of byIso) {
		const now = e.y[YEAR], prev = e.y[YEAR - 1];
		if (now === undefined) continue;
		add(iso3, e.name, 'built', round(now / 1000, 3), 'GW', IRENA.src);
		if (prev !== undefined) add(iso3, e.name, 'added', round((now - prev) / 1000, 3), 'GW', IRENA.src);
	}
	for (const [iso3, m] of demand) {
		if (!m[YEAR] || !m[YEAR - 1]) continue;
		add(iso3, iso3, 'demand', round((m[YEAR] / m[YEAR - 1] - 1) * 100, 2), '% a year', EMBER_SRC);
	}
	rows.sort((a, b) => String(a[2]).localeCompare(String(b[2])) || String(a[3]).localeCompare(String(b[3])));
	files['data/countries.csv'] = toCsv(['iso3', 'iso_num', 'name', 'metric', 'year', 'value', 'unit', 'source_id'], rows);

	// IRENA: world capacity by technology, 2015 to YEAR
	const TECH: Record<string, string> = { 'Total Renewable': 'total', 'Solar energy': 'solar', 'Wind energy': 'wind', 'Renewable hydropower': 'hydro' };
	const world = await px(IRENA.region, {
		Region: (t) => t === 'World',
		...capacityFilter,
		Technology: (t) => t in TECH,
		Year: (t) => Number(t) >= 2015 && Number(t) <= YEAR
	});
	const W = (tech: string, y: number) => world.find((r) => TECH[r.labels.Technology] === tech && Number(r.labels.Year) === y)?.value;
	const wTotal = W('total', YEAR), wPrev = W('total', YEAR - 1);
	if (wTotal === undefined || wPrev === undefined) throw new Error('IRENA world total missing');
	const wrows: (string | number)[][] = [
		['built', YEAR, round(wTotal / 1e6, 3), 'TW', IRENA.src],
		['target', 2030, 11.2, 'TW', 'irena-cop31-2026']
	];
	for (let y = 2015; y <= YEAR; y++) wrows.push(['capacity', y, round(W('total', y)! / 1e6, 3), 'TW', IRENA.src]);
	let named = 0;
	for (const t of ['solar', 'wind', 'hydro']) {
		const v = W(t, YEAR)!;
		named += v;
		wrows.push(['mix_' + t, YEAR, round(v / 1000, 1), 'GW', IRENA.src]);
	}
	wrows.push(['mix_other', YEAR, round((wTotal - named) / 1000, 1), 'GW', IRENA.src]);

	// Who added the capacity: China, EU, United States, India, rest of world (IRENA)
	const addedOf = (iso3: string) => {
		const e = byIso.get(iso3);
		return e && e.y[YEAR] !== undefined && e.y[YEAR - 1] !== undefined ? e.y[YEAR] - e.y[YEAR - 1] : 0;
	};
	const worldAdded = wTotal - wPrev;
	const euAdded = [...eu].reduce((s, iso) => s + addedOf(iso), 0);
	const parts: [string, number][] = [['added_china', addedOf('CHN')], ['added_eu', euAdded], ['added_usa', addedOf('USA')], ['added_india', addedOf('IND')]];
	for (const [m, v] of parts) wrows.push([m, YEAR, round(v / 1000, 1), 'GW', IRENA.src]);
	wrows.push(['added_rest', YEAR, round((worldAdded - parts.reduce((s, p) => s + p[1], 0)) / 1000, 1), 'GW', IRENA.src]);
	wrows.push(['added_world', YEAR, round(worldAdded / 1000, 1), 'GW', IRENA.src]);

	// Ember: the race between new demand and new clean generation
	const ew = (src: string) => emberWorld.find((r) => r['Electricity source'] === src);
	for (const [m, src] of [['demand_growth', 'Demand'], ['clean_growth', 'Clean'], ['wind_solar_growth', 'Wind and solar']] as const) {
		const r = ew(src);
		if (!r) throw new Error('Ember world ' + src + ' missing');
		wrows.push([m, YEAR, round(Number(r['Generation YoY change (TWh)']), 1), 'TWh', EMBER_SRC]);
	}
	// World Bank: world population, for the per-person share of the target
	const wb = await getJson<[unknown, { date: string; value: number }[]]>('https://api.worldbank.org/v2/country/WLD/indicator/SP.POP.TOTL?format=json&mrv=1');
	const pop = wb[1]?.[0];
	if (!pop?.value) throw new Error('World Bank population missing');
	wrows.push(['population', Number(pop.date), pop.value, 'people', 'worldbank-pop']);
	files['data/world.csv'] = toCsv(['metric', 'year', 'value', 'unit', 'source_id'], wrows);

	// ECB reference rates via Frankfurter
	const currencies = ['USD', 'DKK', 'CNY', 'HKD', 'INR', 'KRW'];
	const fx = await getJson<{ date: string; rates: Record<string, number> }>(`https://api.frankfurter.dev/v1/latest?base=EUR&symbols=${currencies.join(',')}`);
	const noRate = currencies.filter((c) => !(fx.rates?.[c] > 0));
	if (noRate.length) throw new Error(`Frankfurter: no rate for ${noRate.join(' ')}`);
	files['data/fx.csv'] = toCsv(['currency', 'per_eur', 'date', 'source_id'], [['EUR', 1, fx.date, 'ecb-fx'], ...Object.entries(fx.rates).map(([c, v]) => [c, v, fx.date, 'ecb-fx'])]);
	writeAll({ ...files, ...(await fetchFunds()) });
	console.log(`countries.csv: ${rows.length} rows. No ISO numeric code, skipped: ${[...new Set(skipped)].join(' ') || 'none'}`);
}

if (process.argv[1]?.endsWith('fetch-data.ts'))
	main().catch((e) => {
		console.error(e);
		process.exit(1);
	});
