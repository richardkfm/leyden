// Public data only. The portfolio never goes through this load: signed out it lives in the browser, signed in
// the page fetches it from /api/portfolio. Either way the look-through is computed in the browser.
import { marketSourceNumber } from '#lib/data.ts';
import { dataset } from '#lib/server/dataset.ts';
import { allSnapshots, marketInfo } from '#lib/server/market/index.ts';

export async function load() {
	const { companies, fx, world, sources } = dataset;
	const cite = (id: string) => sources.find((s) => s.id === id) ?? null;
	const population = world.population ?? null;
	return {
		companies,
		snapshots: await allSnapshots(),
		fx,
		target: world.target,
		population,
		sources: {
			target: cite(world.target.sourceId),
			population: population && cite(population.sourceId),
			fx: cite(fx.sourceId),
			companies: cite(companies[0]?.sourceId ?? '')
		},
		market: marketInfo,
		marketN: marketSourceNumber(sources)
	};
}
