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

export interface Dataset {
	sources: Source[];
	countries: Record<string, Country>;
	world: Record<string, Datum>;
}

const METRICS: LensKey[] = ['built', 'added', 'planned', 'batteries', 'demand', 'gap'];

/** Parses and validates the CSVs in /data. Throws on any row that is not sourced or not well-formed. */
export function buildDataset(files: { sources: string; countries: string; world: string }): Dataset {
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
	parseCsvObjects(files.world).forEach((r, i) => {
		const where = `world.csv row ${i + 2}`;
		if (world[r.metric]) throw new Error(`${where}: duplicate metric ${r.metric}`);
		world[r.metric] = datum(r, where, 'TW');
	});
	for (const m of ['built', 'target']) if (!world[m]) throw new Error(`world.csv: missing ${m}`);

	return { sources, countries, world };
}
