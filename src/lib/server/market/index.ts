import { ALPHAVANTAGE_API_KEY, ALPHAVANTAGE_DAILY_CALLS, MARKET_CACHE_FILE, MARKET_PROVIDER } from '$app/env/private';
import type { Company } from '#lib/data.ts';
import { companyCapacity, fundLookThrough } from '#lib/domain/capacity.ts';
import { dataset } from '#lib/server/dataset.ts';
import type { CompanySnapshot, MarketInfo } from '#lib/market.ts';
import { AlphaVantageProvider } from './alphavantage.ts';
import { MockProvider } from './mock.ts';
import type { CapacityPart, MarketDataProvider } from './provider.ts';

const byTicker = Object.fromEntries(dataset.companies.map((c) => [c.ticker, c]));

/** Capacity, pipeline, storage and fund holdings from data/*.csv, for real providers. Plans are not sourced yet. */
export function sourcedCapacity(c: Company): CapacityPart {
	const f = dataset.funds[c.ticker];
	const fund = f ? fundLookThrough(f, byTicker) : null;
	const { sourceIds, ...figs } = companyCapacity(c, dataset.capacity[c.ticker]);
	return { ...figs, plan: null, fund, capacitySourceIds: fund ? [fund.sourceId!] : sourceIds };
}

function create(): MarketDataProvider {
	const name = MARKET_PROVIDER;
	if (name === 'mock') return new MockProvider(dataset.fx.date);
	if (name === 'alphavantage') {
		if (!ALPHAVANTAGE_API_KEY) throw new Error('MARKET_PROVIDER=alphavantage needs ALPHAVANTAGE_API_KEY');
		const p = new AlphaVantageProvider(dataset.companies, {
			apiKey: ALPHAVANTAGE_API_KEY,
			cacheFile: MARKET_CACHE_FILE,
			dailyCalls: ALPHAVANTAGE_DAILY_CALLS,
			perEur: dataset.fx.perEur,
			capacity: sourcedCapacity
		});
		p.start();
		return p;
	}
	throw new Error(`Unknown MARKET_PROVIDER "${name}". Available: mock, alphavantage`);
}

export const market = create();

export const marketInfo: MarketInfo = { provider: market.name, mock: market.mock, capacityMock: market.capacityMock, priceInterval: market.priceInterval, projection2030: market.projection2030 };

/** Snapshots of the listed companies and funds the provider has data for, by ticker. Public market data only. */
export async function allSnapshots(): Promise<Record<string, CompanySnapshot>> {
	const list = await Promise.all(dataset.companies.map((c) => market.snapshot(c)));
	return Object.fromEntries(list.flatMap((s) => (s ? [[s.ticker, s]] : [])));
}
