import { ALPHAVANTAGE_API_KEY, ALPHAVANTAGE_DAILY_CALLS, MARKET_CACHE_FILE, MARKET_PROVIDER, PRICE_FILES_DIR } from '$app/env/private';
import type { Company } from '#lib/data.ts';
import { companyCapacity, fundLookThrough } from '#lib/domain/capacity.ts';
import type { SourcedFigures } from '#lib/domain/lookthrough.ts';
import { companyByTicker, dataset } from '#lib/server/dataset.ts';
import type { CompanySnapshot, MarketInfo } from '#lib/market.ts';
import { AlphaVantageProvider } from './alphavantage.ts';
import { MockProvider } from './mock.ts';
import { PriceFiles } from './pricefiles.ts';
import type { CapacityPart, MarketDataProvider } from './provider.ts';

/** Capacity, pipeline, storage and fund holdings from data/*.csv, for real providers. Plans are not sourced yet. */
export function sourcedCapacity(c: Company): CapacityPart {
	const f = dataset.funds[c.ticker];
	const fund = f ? fundLookThrough(f, companyByTicker) : null;
	const { sourceIds, ...figs } = companyCapacity(c, dataset.capacity[c.ticker]);
	return { ...figs, plan: null, fund, capacitySourceIds: f ? [f.sourceId] : sourceIds };
}

function create(): MarketDataProvider {
	const name = MARKET_PROVIDER;
	if (name === 'mock') return new MockProvider(dataset.fx.date);
	if (name === 'alphavantage') {
		// Without a key the site still serves whatever the cache holds ("No data" for the rest) rather than failing every page.
		if (!ALPHAVANTAGE_API_KEY)
			console.error('[market] MARKET_PROVIDER=alphavantage but ALPHAVANTAGE_API_KEY is not set: showing cached market data only, no calls are made.');
		const p = new AlphaVantageProvider(dataset.companies, {
			apiKey: ALPHAVANTAGE_API_KEY ?? '',
			cacheFile: MARKET_CACHE_FILE,
			dailyCalls: ALPHAVANTAGE_API_KEY ? ALPHAVANTAGE_DAILY_CALLS : 0,
			perEur: dataset.fx.perEur,
			capacity: sourcedCapacity,
			shares: dataset.shares,
			prices: new PriceFiles(PRICE_FILES_DIR, dataset.companies)
		});
		if (ALPHAVANTAGE_API_KEY) p.start();
		return p;
	}
	throw new Error(`Unknown MARKET_PROVIDER "${name}". Available: mock, alphavantage`);
}

export const market = create();

/**
 * Sourced figures by ticker for the look-through (its `sourced` option), for listings the provider has no data for: a
 * fund's look-through from its issuer's files, and the pipeline and storage figures. Empty with mock figures, which
 * come with every snapshot.
 */
export const sourcedFigures: Record<string, SourcedFigures> = market.capacityMock
	? {}
	: Object.fromEntries(
			dataset.companies.map((c) => {
				const { fund, pipelineGw, storageGwhPerYear } = sourcedCapacity(c);
				return [c.ticker, { fund, pipelineGw, storageGwhPerYear }];
			})
		);

export const marketInfo: MarketInfo = { provider: market.name, mock: market.mock, capacityMock: market.capacityMock, priceInterval: market.priceInterval, projection2030: market.projection2030 };

/** Snapshots of the listed companies and funds the provider has data for, by ticker. Public market data only. */
export async function allSnapshots(): Promise<Record<string, CompanySnapshot>> {
	const list = await Promise.all(dataset.companies.map((c) => market.snapshot(c)));
	return Object.fromEntries(list.flatMap((s) => (s ? [[s.ticker, s]] : [])));
}
