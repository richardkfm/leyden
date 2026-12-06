// The home page's address: ?country= (ISO numeric) and ?layer=, so a reload, Back or a shared link keeps the
// country and globe layer shown.
import { LENS_KEYS, type LensKey } from './domain/lenses.ts';

export const DEFAULT_LAYER: LensKey = 'built';

export const isLensKey = (k: string | null): k is LensKey => LENS_KEYS.includes(k as LensKey);

export interface HomeQuery {
	/** A country the page knows, or null. */
	country: string | null;
	/** A known layer, or null for the default. */
	layer: LensKey | null;
	/** False when the address names a country or layer the page does not know, so it should be rewritten. */
	clean: boolean;
}

/** What an address asks for. Unknown codes are dropped, and `clean` says the address needs rewriting. */
export function parseHomeQuery(search: string, knownCountry: (iso: string) => boolean): HomeQuery {
	const q = new URLSearchParams(search);
	const c = q.get('country'), l = q.get('layer');
	const country = c !== null && knownCountry(c) ? c : null;
	const layer = isLensKey(l) ? l : null;
	return { country, layer, clean: (c === null || country !== null) && (l === null || layer !== null) };
}

/** The search part for a country and layer: "", "?country=276", "?country=276&layer=added". The default layer is left out. */
export function homeQuery(country: string | null, layer: LensKey): string {
	const q = [country && `country=${country}`, layer !== DEFAULT_LAYER && `layer=${layer}`].filter(Boolean);
	return q.length ? '?' + q.join('&') : '';
}

/**
 * A country picked in the server-rendered list before the page became interactive. Hydration would reset the list to
 * the server's choice, so the page reads it before its template runs and applies it once mounted. Null on the server.
 */
export function preHydrationCountry(): string | null {
	if (typeof document === 'undefined') return null;
	return document.querySelector<HTMLSelectElement>('#map select[name="country"]')?.value ?? null;
}
