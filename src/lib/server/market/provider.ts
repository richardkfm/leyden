import type { Company } from '#lib/data.ts';
import type { CompanySnapshot, PricePoint } from '#lib/market.ts';

/**
 * Source of prices, analyst figures and company fundamentals. Implementations must be
 * deterministic for a given day, so pages and tests are stable. Add a real provider as a
 * new implementation and select it in ./index.ts with MARKET_PROVIDER.
 */
export interface MarketDataProvider {
	readonly name: string;
	/** True when figures are generated, not real. The UI labels them as mock. */
	readonly mock: boolean;
	snapshot(company: Company): Promise<CompanySnapshot>;
	/** Daily closes, oldest first, the last one being the snapshot price. */
	history(company: Company, tradingDays: number): Promise<PricePoint[]>;
}
