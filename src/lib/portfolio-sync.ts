// Browser side of /api/portfolio: lets a signed-in user keep their portfolio in their account.
// Signed-out portfolios never go through here; they stay in localStorage.
import { parsePortfolio, type Portfolio } from './portfolio.ts';

/** conflict: the account changed elsewhere since it was read. unreadable: a saved portfolio exists but cannot be read. */
export type SyncError = 'signed-out' | 'unavailable' | 'invalid' | 'failed' | 'conflict' | 'unreadable';
export type SyncResult<T> = { ok: true; value: T } | { ok: false; error: SyncError };

export interface SavedPortfolio {
	portfolio: Portfolio;
	updatedAt: string;
}

const ENDPOINT = '/api/portfolio';

function errorFor(status: number): SyncError {
	if (status === 401) return 'signed-out';
	if (status === 503) return 'unavailable';
	if (status === 400 || status === 413 || status === 415) return 'invalid';
	return 'failed';
}

/** The portfolio saved in the account, or null if none is saved yet. */
export async function loadFromAccount(fetchFn: typeof fetch = fetch): Promise<SyncResult<SavedPortfolio | null>> {
	let res: Response;
	try {
		res = await fetchFn(ENDPOINT, { credentials: 'same-origin', headers: { accept: 'application/json' } });
	} catch {
		return { ok: false, error: 'failed' };
	}
	if (res.status === 409) return { ok: false, error: 'unreadable' };
	if (!res.ok) return { ok: false, error: errorFor(res.status) };
	const body = (await res.json().catch(() => null)) as { portfolio?: unknown; updatedAt?: unknown } | null;
	// Only an explicit null means "nothing saved"; any other reply (an HTML page from a proxy) must not, or the
	// client would go on to overwrite the account.
	if (!body || typeof body !== 'object') return { ok: false, error: 'invalid' };
	if (body.portfolio === null) return { ok: true, value: null };
	const portfolio = parsePortfolio(body.portfolio);
	if (!portfolio || typeof body.updatedAt !== 'string') return { ok: false, error: 'invalid' };
	return { ok: true, value: { portfolio, updatedAt: body.updatedAt } };
}

/**
 * Saves the portfolio to the account. `base` is the updatedAt last read (null: none was saved); the server then
 * refuses with 'conflict' if the account changed since. Without `base` the save replaces whatever is there.
 */
export async function saveToAccount(portfolio: Portfolio, base?: string | null, fetchFn: typeof fetch = fetch): Promise<SyncResult<{ updatedAt: string }>> {
	const valid = parsePortfolio(portfolio);
	if (!valid) return { ok: false, error: 'invalid' };
	let res: Response;
	try {
		res = await fetchFn(ENDPOINT, {
			method: 'PUT',
			// Lets a save started just before the page closes finish.
			keepalive: true,
			credentials: 'same-origin',
			headers: {
				'content-type': 'application/json',
				accept: 'application/json',
				...(base === undefined ? {} : { 'x-portfolio-base': base ?? 'none' })
			},
			body: JSON.stringify(valid)
		});
	} catch {
		return { ok: false, error: 'failed' };
	}
	if (res.status === 409) return { ok: false, error: 'conflict' };
	if (!res.ok) return { ok: false, error: errorFor(res.status) };
	const body = (await res.json().catch(() => null)) as { updatedAt?: unknown } | null;
	if (typeof body?.updatedAt !== 'string') return { ok: false, error: 'invalid' };
	return { ok: true, value: { updatedAt: body.updatedAt } };
}
