// The five transition areas and the five look-through regions. Kept apart from lookthrough.ts so capacity.ts and
// countrysplit.ts can use them without importing the look-through maths, which imports them in turn.
import type { Group } from '../data.ts';
import type { RegionKey } from '../market.ts';

export type Area = Exclude<Group, 'fund'>;

export const AREAS: Area[] = ['sol', 'win', 'sto', 'grid', 'own'];
export const REGIONS: RegionKey[] = ['156', '840', 'EU', '356', 'R'];

export const GROUP_LABELS: Record<Group, string> = {
	own: 'Builders and owners',
	sol: 'Solar',
	win: 'Wind',
	sto: 'Batteries and storage',
	grid: 'Grid',
	fund: 'Fund'
};

export const REGION_LABELS: Record<RegionKey, string> = { '156': 'China', '840': 'United States', EU: 'European Union', '356': 'India', R: 'Rest of world' };

/** EU member states among the countries companies report activity in (ISO numeric). */
const EU = new Set(['040', '056', '100', '191', '196', '203', '208', '233', '246', '250', '276', '300', '348', '372', '380', '428', '440', '442', '470', '528', '616', '620', '642', '703', '705', '724', '752']);

export function regionOf(isoNum: string): RegionKey {
	if (isoNum === '156' || isoNum === '840' || isoNum === '356') return isoNum;
	return EU.has(isoNum) ? 'EU' : 'R';
}
