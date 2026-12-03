import { parseCsvObjects } from './domain/csv.ts';
import { LENSES, type LensKey } from './domain/lenses.ts';

export interface Source {
	id: string;
	n: number;
	publisher: string;
	title: string;
	year: string;
	licence: string;
	licenceUrl: string;
	url: string;
	usedFor: string;
}

/**
 * Number of the market data provider in the Sources list. It comes after the entries of sources.csv, because the
 * provider is chosen at run time (MARKET_PROVIDER) rather than listed in the CSV.
 */
export const marketSourceNumber = (sources: Source[]) => sources.length + 1;

export interface Datum {
	value: number;
	year: number;
	unit: string;
	sourceId: string;
}

export interface Country {
	isoNum: string;
	iso3: string;
	name: string;
	values: Partial<Record<LensKey, Datum>>;
}

export type Group = 'own' | 'sol' | 'win' | 'sto' | 'grid' | 'fund';

export interface Company {
	ticker: string;
	name: string;
	exchange: string;
	currency: string;
	group: Group;
	role: string;
	/** ISO 3166 numeric codes of countries the company is active in. */
	countries: string[];
	sourceId: string;
}

export interface Dataset {
	sources: Source[];
	countries: Record<string, Country>;
	/** Single-value world figures, by metric. */
	world: Record<string, Datum>;
	/** World renewable capacity by year, oldest first. */
	history: Datum[];
	/** Units per euro, by ISO 4217 code, with EUR = 1. */
	fx: { perEur: Record<string, number>; date: string; sourceId: string };
	companies: Company[];
}

const WORLD_UNITS: [RegExp, string][] = [
	[/^(built|target|capacity)$/, 'TW'],
	[/^(mix|added)_[a-z]+$/, 'GW'],
	[/^[a-z_]+_growth$/, 'TWh'],
	[/^population$/, 'people']
];
export const GROUPS: Group[] = ['own', 'sol', 'win', 'sto', 'grid', 'fund'];

const METRICS: LensKey[] = ['built', 'added', 'planned', 'batteries', 'demand', 'gap'];

/** Parses and validates the CSVs in /data. Throws on any row that is not sourced or not well-formed. */
export function buildDataset(files: { sources: string; countries: string; world: string; fx: string; companies: string }): Dataset {
	const sources = parseCsvObjects(files.sources).map((r, i) => {
		if (!r.id || !r.publisher || !r.title) throw new Error(`sources.csv row ${i + 2}: id, publisher and title are required`);
		for (const k of ['url', 'licence_url'])
			if (!/^https:\/\//.test(r[k])) throw new Error(`sources.csv row ${i + 2}: ${k} must start with https://`);
		return { id: r.id, n: i + 1, publisher: r.publisher, title: r.title, year: r.year, licence: r.licence, licenceUrl: r.licence_url, url: r.url, usedFor: r.used_for };
	});
	const ids = new Set(sources.map((s) => s.id));
	if (ids.size !== sources.length) throw new Error('sources.csv: duplicate id');

	const datum = (r: Record<string, string>, where: string, unit: string): Datum => {
		if (!ids.has(r.source_id)) throw new Error(`${where}: unknown source_id "${r.source_id}"`);
		if (!/^-?\d+(\.\d+)?$/.test(r.value)) throw new Error(`${where}: value is not a number`);
		if (!/^\d{4}$/.test(r.year)) throw new Error(`${where}: year must have four digits`);
		if (r.unit !== unit) throw new Error(`${where}: unit must be "${unit}", got "${r.unit}"`);
		const value = Number(r.value), year = Number(r.year);
		return { value, year, unit: r.unit, sourceId: r.source_id };
	};

	const countries: Record<string, Country> = {};
	parseCsvObjects(files.countries).forEach((r, i) => {
		const where = `countries.csv row ${i + 2}`;
		if (!/^\d{3}$/.test(r.iso_num) || !/^[A-Z]{3}$/.test(r.iso3)) throw new Error(`${where}: bad country code`);
		if (!METRICS.includes(r.metric as LensKey)) throw new Error(`${where}: unknown metric "${r.metric}"`);
		const c = (countries[r.iso_num] ??= { isoNum: r.iso_num, iso3: r.iso3, name: r.name, values: {} });
		const key = r.metric as LensKey;
		if (c.values[key]) throw new Error(`${where}: duplicate ${r.metric} for ${r.iso3}`);
		c.values[key] = datum(r, where, LENSES.find((l) => l.key === key)!.unit);
	});

	const world: Record<string, Datum> = {};
	const history: Datum[] = [];
	parseCsvObjects(files.world).forEach((r, i) => {
		const where = `world.csv row ${i + 2}`;
		const unit = WORLD_UNITS.find(([re]) => re.test(r.metric))?.[1];
		if (!unit) throw new Error(`${where}: unknown metric "${r.metric}"`);
		const d = datum(r, where, unit);
		if (r.metric === 'capacity') {
			if (history.some((h) => h.year === d.year)) throw new Error(`${where}: duplicate capacity year ${d.year}`);
			history.push(d);
			return;
		}
		if (world[r.metric]) throw new Error(`${where}: duplicate metric ${r.metric}`);
		world[r.metric] = d;
	});
	for (const m of ['built', 'target']) if (!world[m]) throw new Error(`world.csv: missing ${m}`);
	history.sort((a, b) => a.year - b.year);

	const perEur: Record<string, number> = {};
	let fxDate = '', fxSource = '';
	parseCsvObjects(files.fx).forEach((r, i) => {
		const where = `fx.csv row ${i + 2}`;
		if (!ids.has(r.source_id)) throw new Error(`${where}: unknown source_id "${r.source_id}"`);
		if (!/^[A-Z]{3}$/.test(r.currency) || !(Number(r.per_eur) > 0)) throw new Error(`${where}: bad rate`);
		perEur[r.currency] = Number(r.per_eur);
		fxDate = r.date;
		fxSource = r.source_id;
	});
	if (perEur.EUR !== 1 || !perEur.USD) throw new Error('fx.csv: needs EUR = 1 and USD');

	const companies: Company[] = parseCsvObjects(files.companies).map((r, i) => {
		const where = `companies.csv row ${i + 2}`;
		if (!ids.has(r.source_id)) throw new Error(`${where}: unknown source_id "${r.source_id}"`);
		if (!GROUPS.includes(r.group as Group)) throw new Error(`${where}: unknown group "${r.group}"`);
		if (!perEur[r.currency]) throw new Error(`${where}: no exchange rate for ${r.currency}`);
		const cs = r.countries.split(' ').filter(Boolean);
		if (!cs.length || cs.some((c) => !/^\d{3}$/.test(c))) throw new Error(`${where}: bad countries`);
		return { ticker: r.ticker, name: r.name, exchange: r.exchange, currency: r.currency, group: r.group as Group, role: r.role, countries: cs, sourceId: r.source_id };
	});
	if (new Set(companies.map((c) => c.ticker)).size !== companies.length) throw new Error('companies.csv: duplicate ticker');

	return { sources, countries, world, history, fx: { perEur, date: fxDate, sourceId: fxSource }, companies };
}
