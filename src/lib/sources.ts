// Links into the numbered list on /sources, for footnotes and source notes.
import { resolve } from '$app/paths';
import type { Source } from './data.ts';

export const sourceHref = (n: number | undefined) => `${resolve('/sources')}#src-${n}`;

/**
 * Number of the market data provider in the Sources list. It comes after the entries of sources.csv, because the
 * provider is chosen at run time (MARKET_PROVIDER) rather than listed in the CSV.
 */
export const marketSourceNumber = (sources: Source[]) => sources.length + 1;
