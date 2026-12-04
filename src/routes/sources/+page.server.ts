import { dataset } from '#lib/server/dataset.ts';
import { marketInfo } from '#lib/server/market/index.ts';

export function load() {
	return {
		sources: dataset.sources,
		builtYear: dataset.world.built.year,
		marketInfo
	};
}
