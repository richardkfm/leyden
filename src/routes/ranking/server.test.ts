import { describe, expect, it, vi } from 'vitest';

vi.mock('#lib/server/db/index.ts', () => ({ accountsEnabled: true, db: async () => ({}) }));
vi.mock('#lib/server/account.ts', () => ({
	accountSettings: async (id: string) => ({ handle: id === 'u1' ? 'ana' : 'bo', isPublic: id === 'u1', showMix: false }),
	loadPortfolio: async () => ({
		portfolio: { currency: 'EUR', holdings: [{ ticker: 'NEE', amount: 1000 }, { ticker: 'VWS', amount: 3000 }], targets: null },
		updatedAt: new Date()
	})
}));
vi.mock('#lib/server/market/index.ts', () => ({
	marketInfo: { provider: 'test', mock: false, capacityMock: false, priceInterval: 'week', projection2030: false },
	sourcedCapacity: () => ({ capacitySourceIds: [] }),
	sourcedFigures: {},
	allSnapshots: async () => ({
		NEE: { ticker: 'NEE', currency: 'USD', price: 1, priceYearAgo: 1, asOf: '2026-12-01', marketCapUsdBn: 150, marketValueAsOf: '2026-12-01', marketValueTooOld: false, builtGw: 40, pipelineGw: 30, storageGwhPerYear: 0, plan: null, consensus: null, gain2030Pct: null, fund: null, capacitySourceIds: [] }
	})
}));
vi.mock('#lib/server/ranking.ts', async (original) => ({
	...(await original<typeof import('#lib/server/ranking.ts')>()),
	publicRanking: async () => [{ handle: 'ana', wattsPer1000Eur: 50, mix: null }]
}));

const { load } = await import('./+page.server.ts');
const view = async (id: string) => ((await load({ locals: { user: { id, handle: '' } } } as never)) as { viewer: { noMarketValue: number | null } }).viewer;

describe('ranking page', () => {
	it("tells a ranked viewer the share of their portfolio without a market value, and no one else", async () => {
		// Vestas has no snapshot: €3,000 of €4,000.
		expect((await view('u1')).noMarketValue).toBeCloseTo(0.75);
		expect((await view('u2')).noMarketValue).toBeNull();
	});
});
