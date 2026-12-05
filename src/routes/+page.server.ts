import { dataset } from '#lib/server/dataset.ts';

export function load() {
	const { sources, countries, world, history, companies, countryFigures } = dataset;
	return { sources, countries, world, history, companies, countryFigures };
}
