// Links into the numbered list on /sources, for footnotes and source notes.
import { resolve } from '$app/paths';
import type { Source } from './data.ts';

/** Link to entry `n`. Takes a number only, so a caller must decide what to show when a source is missing. */
export const sourceHref = (n: number) => `${resolve('/sources')}#src-${n}`;

export const sourceById = (sources: Source[], id: string): Source | undefined => sources.find((s) => s.id === id);

/** The source's number in the list on /sources, or undefined when the id is not listed. */
export const sourceNumber = (sources: Source[], id: string): number | undefined => sourceById(sources, id)?.n;

/**
 * Number of the market data provider in the Sources list. It comes after the entries of sources.csv, because the
 * provider is chosen at run time (MARKET_PROVIDER) rather than listed in the CSV.
 */
export const marketSourceNumber = (sources: Source[]) => sources.length + 1;
