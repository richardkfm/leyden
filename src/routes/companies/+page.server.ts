import { thin } from '#lib/chart.ts';
import { activeCountries, activeIn, shortName } from '#lib/domain/companies.ts';
import { dataset } from '#lib/server/dataset.ts';
import { allSnapshots, market, marketInfo } from '#lib/server/market/index.ts';

export async function load({ url }) {
	const all = dataset.companies;
	const countries = [...new Set(all.flatMap((c) => activeCountries(c)))]
		.map((iso) => ({ iso, name: dataset.countries[iso]?.name ?? iso }))
		.sort((a, b) => a.name.localeCompare(b.name));
	const asked = url.searchParams.get('country');
	const country = countries.some((c) => c.iso === asked) ? asked : null;
	const companies = activeIn(all, country);
	const [snapshots, sparks] = await Promise.all([
		allSnapshots(),
		Promise.all(companies.map(async (c) => [c.ticker, thin((await market.history(c, 253)).map((p) => p.close), 52)] as const))
	]);
	const countryNames = Object.values(dataset.countries).map((c) => c.name);
	return {
		companies,
		/** Short names for the scatter's labels. */
		shortNames: Object.fromEntries(companies.map((c) => [c.ticker, shortName(c.name, countryNames)])),
		snapshots,
		sparks: Object.fromEntries(sparks),
		countries,
		country,
		sources: dataset.sources,
		marketInfo
	};
}
