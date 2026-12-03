import { error } from '@sveltejs/kit';
import { RANGES } from '#lib/domain/companies.ts';
import { dataset } from '#lib/server/dataset.ts';
import { market, marketInfo } from '#lib/server/market/index.ts';

export async function load({ params }) {
	const company = dataset.companies.find((c) => c.ticker === params.ticker);
	if (!company) error(404, `No listed company or fund with the ticker ${params.ticker}`);
	const longest = Math.max(...RANGES.map((r) => r.days));
	const [snapshot, history] = await Promise.all([market.snapshot(company), market.history(company, longest)]);
	const byTicker = Object.fromEntries(dataset.companies.map((c) => [c.ticker, c]));
	return {
		company,
		snapshot,
		history,
		countries: company.countries.map((iso) => ({ iso, name: dataset.countries[iso]?.name ?? iso, hasData: !!dataset.countries[iso] })),
		holdings: (snapshot.fund?.holdings ?? []).map((h) => ({ ...h, name: byTicker[h.ticker]?.name ?? h.ticker, listed: !!byTicker[h.ticker] })),
		sources: dataset.sources,
		marketInfo
	};
}
