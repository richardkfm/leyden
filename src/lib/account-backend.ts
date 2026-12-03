// Storage for a signed-in user's portfolio: their account, through /api/portfolio.
// It does not write to localStorage, so nothing of the account's portfolio stays in the browser after sign-out.
import { loadFromAccount, saveToAccount, type SyncError } from './portfolio-sync.ts';
import type { Loaded, PortfolioBackend } from './portfolio-store.svelte.ts';
import type { Portfolio } from './portfolio.ts';

export type AccountStatus =
	| { kind: 'account' } // showing the portfolio saved in the account
	| { kind: 'from-browser' } // the account has none yet; showing this browser's copy until the first change
	| { kind: 'saving' }
	| { kind: 'saved' }
	| { kind: 'error'; error: SyncError };

export interface AccountBackendOptions {
	onStatus: (s: AccountStatus) => void;
	/** Read when the account has no portfolio yet (the signed-out copy in this browser). */
	fallback: PortfolioBackend;
	delayMs?: number;
	fetchFn?: typeof fetch;
	timers?: { set: (fn: () => void, ms: number) => unknown; clear: (t: unknown) => void };
}

/**
 * Saves are coalesced: save() returns at once and the latest portfolio is sent after delayMs without changes,
 * with at most one request in flight. The outcome is reported through onStatus.
 */
export function accountBackend(opts: AccountBackendOptions): PortfolioBackend & { flush(): Promise<void> } {
	const delay = opts.delayMs ?? 600;
	const timers = opts.timers ?? { set: (fn, ms) => setTimeout(fn, ms), clear: (t) => clearTimeout(t as ReturnType<typeof setTimeout>) };
	let pending: Portfolio | null = null;
	let timer: unknown = null;
	let inFlight: Promise<void> | null = null;
	// False until the account copy was read: never overwrite an account we could not read.
	let loaded = false;

	async function push() {
		timer = null;
		if (inFlight) await inFlight;
		const p = pending;
		if (!p) return;
		pending = null;
		opts.onStatus({ kind: 'saving' });
		inFlight = saveToAccount(p, opts.fetchFn).then((r) => {
			inFlight = null;
			// A newer change is waiting: its own push reports the outcome.
			if (pending) return;
			opts.onStatus(r.ok ? { kind: 'saved' } : { kind: 'error', error: r.error });
		});
		await inFlight;
	}

	return {
		async load(): Promise<Loaded> {
			const r = await loadFromAccount(opts.fetchFn);
			if (r.ok) loaded = true;
			if (r.ok && r.value) {
				opts.onStatus({ kind: 'account' });
				return { portfolio: r.value.portfolio, dropped: 0, unreadable: false };
			}
			if (!r.ok) opts.onStatus({ kind: 'error', error: r.error });
			const local = await opts.fallback.load();
			if (r.ok) opts.onStatus(local.portfolio?.holdings.length ? { kind: 'from-browser' } : { kind: 'account' });
			return local;
		},
		async save(p) {
			if (!loaded) {
				opts.onStatus({ kind: 'error', error: 'unavailable' });
				return;
			}
			pending = p;
			if (timer !== null) timers.clear(timer);
			timer = timers.set(() => void push(), delay);
		},
		async flush() {
			if (timer !== null) timers.clear(timer);
			await push();
		}
	};
}
