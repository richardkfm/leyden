// Refreshes data/*.csv from free, openly licensed sources. Run: npm run fetch-data
// The app reads only the committed CSVs; it never calls these sources at runtime.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parseCsvObjects, toCsv } from '../src/lib/domain/csv.ts';

const require = createRequire(import.meta.url);
const countries = require('i18n-iso-countries');

const IRENA_TABLE =
	'https://pxweb.irena.org/api/v1/en/IRENASTAT/Power%20Capacity%20and%20Generation/';
const EMBER_CSV =
	'https://files.ember-energy.org/public-downloads/generation/outputs/release_generation_yearly_global.csv';
const YEAR = 2025;

type PxVar = { code: string; values: string[]; valueTexts: string[] };

async function px(table: string, pick: Record<string, (text: string) => boolean>) {
	const meta = (await (await fetch(IRENA_TABLE + table)).json()) as { variables: PxVar[] };
	const query = meta.variables.map((v) => {
		const f = pick[v.code];
		const values = f ? v.values.filter((_, i) => f(v.valueTexts[i])) : v.values;
		if (!values.length) throw new Error(`IRENA ${table}: nothing matched for ${v.code}`);
		return { code: v.code, selection: { filter: 'item', values } };
	});
	const res = await fetch(IRENA_TABLE + table, {
		method: 'POST',
		body: JSON.stringify({ query, response: { format: 'json' } })
	});
	if (!res.ok) throw new Error(`IRENA ${table}: HTTP ${res.status}`);
	const body = (await res.json()) as { data: { key: string[]; values: string[] }[] };
	const text = (code: string, value: string) => {
		const v = meta.variables.find((x) => x.code === code)!;
		return v.valueTexts[v.values.indexOf(value)];
	};
	const codes = meta.variables.map((v) => v.code);
	return body.data.map((d) => ({
		...Object.fromEntries(codes.map((c, i) => [c, d.key[i]])),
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

async function main() {
	const rows: (string | number)[][] = [];
	const names = new Map<string, string>();

	// Ember: demand growth, and preferred country names
	const ember = parseCsvObjects(await (await fetch(EMBER_CSV)).text());
	const demand = new Map<string, Record<number, number>>();
	for (const r of ember) {
		if (r['Area type'] !== 'Country or economy' || !r['ISO 3 code']) continue;
		names.set(r['ISO 3 code'], r['Area']);
		if (r['Electricity source'] !== 'Demand') continue;
		const y = Number(r['Year']);
		if (y !== YEAR && y !== YEAR - 1) continue;
		const m = demand.get(r['ISO 3 code']) ?? {};
		m[y] = Number(r['Generation (TWh)']);
		demand.set(r['ISO 3 code'], m);
	}

	// IRENA: renewable capacity by country
	const cap = await px('Country_ELECSTAT_2026_H2_PX.px', capacityFilter);
	const byIso = new Map<string, { name: string; y: Record<number, number> }>();
	for (const c of cap) {
		if (!Number.isFinite(c.value)) continue;
		const iso3 = c['Country/area'];
		const e = byIso.get(iso3) ?? { name: c.labels['Country/area'], y: {} };
		e.y[Number(c.labels.Year)] = c.value;
		byIso.set(iso3, e);
	}

	const skipped: string[] = [];
	const add = (iso3: string, fallback: string, metric: string, value: number, unit: string, src: string) => {
		const num = isoNum(iso3);
		if (!num) return skipped.push(iso3);
		rows.push([iso3, num, names.get(iso3) ?? fallback, metric, YEAR, value, unit, src]);
	};
	for (const [iso3, e] of byIso) {
		const now = e.y[YEAR], prev = e.y[YEAR - 1];
		if (now === undefined) continue;
		add(iso3, e.name, 'built', round(now / 1000, 3), 'GW', 'irena-stat-2026');
		if (prev !== undefined) add(iso3, e.name, 'added', round((now - prev) / 1000, 3), 'GW', 'irena-stat-2026');
	}
	for (const [iso3, m] of demand) {
		if (!m[YEAR] || !m[YEAR - 1]) continue;
		add(iso3, iso3, 'demand', round((m[YEAR] / m[YEAR - 1] - 1) * 100, 2), '% a year', 'ember-yearly-2026');
	}
	rows.sort((a, b) => String(a[2]).localeCompare(String(b[2])) || String(a[3]).localeCompare(String(b[3])));
	writeFileSync(
		'data/countries.csv',
		toCsv(['iso3', 'iso_num', 'name', 'metric', 'year', 'value', 'unit', 'source_id'], rows)
	);

	// IRENA: world total
	const world = await px('Region_ELECSTAT_2026_H2_PX.px', {
		Region: (t) => t === 'World',
		...capacityFilter,
		Year: (t) => t === String(YEAR)
	});
	if (world.length !== 1) throw new Error('IRENA world total: expected one row');
	writeFileSync(
		'data/world.csv',
		toCsv(
			['metric', 'year', 'value', 'unit', 'source_id'],
			[
				['built', YEAR, round(world[0].value / 1e6, 3), 'TW', 'irena-stat-2026'],
				['target', 2030, 11.2, 'TW', 'irena-cop31-2026']
			]
		)
	);
	console.log(`countries.csv: ${rows.length} rows. No ISO numeric code, skipped: ${[...new Set(skipped)].join(' ') || 'none'}`);
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
