import type { Company } from '#lib/data.ts';
import type { CompanySnapshot, PricePoint } from '#lib/market.ts';

/** Figures no market data provider has: capacity, pipeline, storage, plan and fund holdings. */
export type CapacityPart = Pick<CompanySnapshot, 'builtGw' | 'pipelineGw' | 'storageGwhPerYear' | 'plan' | 'fund' | 'capacitySourceIds'>;

/**
 * Source of prices, analyst figures and company fundamentals. Implementations must be
 * deterministic for a given day, so pages and tests are stable. Add a real provider as a
 * new implementation and select it in ./index.ts with MARKET_PROVIDER.
 */
export interface MarketDataProvider {
	readonly name: string;
	/** True when prices, market values and analyst figures are generated, not real. The UI labels them as mock. */
	readonly mock: boolean;
	/** True when capacity, pipeline, storage, plans and fund holdings are generated. */
	readonly capacityMock: boolean;
	readonly priceInterval: 'day' | 'week';
	readonly projection2030: boolean;
	/** False when there is no price source for the company's listing at all, so no price will arrive by itself. */
	covers(company: Company): boolean;
	/** Null when the provider has no price for the company: pages then show "No data". */
	snapshot(company: Company): Promise<CompanySnapshot | null>;
	/** Closes covering about `tradingDays` trading days, oldest first, the last one being the snapshot price. Empty without a history. */
	history(company: Company, tradingDays: number): Promise<PricePoint[]>;
}
