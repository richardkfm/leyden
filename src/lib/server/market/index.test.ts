import { describe, expect, it } from 'vitest';
import { companyByTicker, dataset } from '#lib/server/dataset.ts';
import { sourcedCapacity } from './index.ts';

describe('sourcedCapacity', () => {
	it("cites a company's own report for its figures", () => {
		const c = sourcedCapacity(companyByTicker.NEE);
		expect(c.builtGw).toBe(dataset.capacity.NEE.owned_gw!.value);
		expect(c.fund).toBeNull();
		expect(c.capacitySourceIds).toEqual([...new Set([dataset.capacity.NEE.owned_gw!.sourceId, dataset.capacity.NEE.pipeline_gw!.sourceId])]);
	});
	it("cites a fund's holdings file, not its holdings' reports", () => {
		const c = sourcedCapacity(companyByTicker.ICLN);
		expect(c.fund?.source).toEqual({ asOf: dataset.funds.ICLN.asOf, id: dataset.funds.ICLN.sourceId });
		expect(c.capacitySourceIds).toEqual([dataset.funds.ICLN.sourceId]);
	});
	it('gives "No data" (null) and no source for a company without sourced figures, and no plan', () => {
		const c = sourcedCapacity(companyByTicker.IBE);
		expect(c).toMatchObject({ builtGw: null, pipelineGw: null, plan: null, fund: null, capacitySourceIds: [] });
	});
});
