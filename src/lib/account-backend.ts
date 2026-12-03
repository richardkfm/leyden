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
	| { kind: 'conflict' } // a change was refused because the account changed elsewhere; now showing the newer one
	| { kind: 'error'; error: SyncError };

export interface AccountBackendOptions {
	onStatus: (s: AccountStatus) => void;
	/** Read when the account has no portfolio yet (the signed-out copy in this browser). */
	fallback: PortfolioBackend;
	delayMs?: number;
	fetchFn?: typeof fetch;
	timers?: { set: (fn: () => void, ms: number) => unknown; clear: (t: unknown) => void };
	/** Where to listen for the page becoming visible again, to pick up changes made on another device. */
	events?: () => EventTarget | undefined;
}

const EMPTY: Loaded = { portfolio: null, dropped: 0, unreadable: false };

/**
 * Saves are coalesced: save() returns at once and the latest portfolio is sent after delayMs without changes,
 * with at most one request in flight. Each save names the version it is based on, so a copy that is out of date
 * (another tab or device saved since) is refused instead of overwriting newer data; the page then reloads.
 */
export function accountBackend(opts: AccountBackendOptions): PortfolioBackend & { flush(): Promise<void> } {
	const delay = opts.delayMs ?? 600;
	const timers = opts.timers ?? { set: (fn, ms) => setTimeout(fn, ms), clear: (t) => clearTimeout(t as ReturnType<typeof setTimeout>) };
	let pending: Portfolio | null = null;
	let timer: unknown = null;
	// Every send and version check runs on this chain, one at a time, so two never overlap.
	let chain: Promise<void> = Promise.resolve();
	// The account version the portfolio on screen is based on: an ISO time, null for "none saved", undefined after a
	// failed read. Never write while undefined: an account we could not read must not be overwritten.
	let version: string | null | undefined;
	// The last version shown; kept through errors, to check nothing changed before saving again.
	let known: string | null | undefined;
	// Why the account could not be read, while it cannot.
	let blocked: SyncError | null = null;
	let conflicted = false;
	const reloaders = new Set<() => void>();

	function conflict() {
		pending = null;
		conflicted = true;
		for (const f of reloaders) f();
	}

	/**
	 * After a failed read: reads the account's version again. Saving resumes only if it is still the one this page
	 * shows; otherwise the page reloads, so a copy from before the outage never overwrites newer data.
	 */
	async function resync(): Promise<boolean> {
		if (blocked === 'unreadable') {
			opts.onStatus({ kind: 'error', error: 'unreadable' });
			return false;
		}
		const r = await loadFromAccount(opts.fetchFn);
		if (!r.ok) {
			opts.onStatus({ kind: 'error', error: r.error });
			return false;
		}
		blocked = null;
		const v = r.value ? r.value.updatedAt : null;
		if (known !== undefined && v === known) {
			version = v;
			return true;
		}
		conflict();
		return false;
	}

	async function send() {
		if (!pending) return;
		if (version === undefined && !(await resync())) return;
		const p = pending;
		if (!p) return;
		pending = null;
		opts.onStatus({ kind: 'saving' });
		const r = await saveToAccount(p, version, opts.fetchFn);
		if (r.ok) version = known = r.value.updatedAt;
		else if (r.error === 'conflict') return conflict();
		// Not sent: keep it, so the next change or reload sends it, unless a newer change is waiting.
		else if (r.error !== 'invalid' && !pending) pending = p;
		// A newer change is waiting: its own send reports the outcome.
		if (pending && pending !== p) return;
		opts.onStatus(r.ok ? { kind: 'saved' } : { kind: 'error', error: r.error });
	}

	function push(): Promise<void> {
		if (timer !== null) timers.clear(timer);
		timer = null;
		chain = chain.then(send, send);
		return chain;
	}

	return {
		async load(): Promise<Loaded> {
			// Send what is waiting first, so a reload never drops the user's last change.
			await push();
			const r = await loadFromAccount(opts.fetchFn);
			if (!r.ok) {
				version = undefined;
				blocked = r.error;
				opts.onStatus({ kind: 'error', error: r.error });
				return { ...EMPTY, keep: true };
			}
			blocked = null;
			const v = r.value ? r.value.updatedAt : null;
			// The page may not show this result (an edit came in meanwhile): then the version must stay the one its
			// portfolio is based on, so a later save is checked against what the server now holds.
			const commit = () => void (version = known = v);
			const status = (kind: 'account' | 'from-browser') => {
				opts.onStatus({ kind: conflicted ? 'conflict' : kind });
				conflicted = false;
			};
			if (r.value) {
				status('account');
				return { portfolio: r.value.portfolio, dropped: 0, unreadable: false, commit };
			}
			const local = await opts.fallback.load();
			status(local.portfolio?.holdings.length ? 'from-browser' : 'account');
			return { ...local, commit };
		},
		async save(p) {
			if (blocked === 'unreadable') {
				opts.onStatus({ kind: 'error', error: 'unreadable' });
				return;
			}
			pending = p;
			if (timer !== null) timers.clear(timer);
			timer = timers.set(() => void push(), delay);
		},
		flush: push,
		watch(onChange) {
			reloaders.add(onChange);
			const target = opts.events?.();
			const onVisible = () => {
				if ((target as Document | undefined)?.visibilityState === 'visible') onChange();
			};
			target?.addEventListener('visibilitychange', onVisible);
			return () => {
				reloaders.delete(onChange);
				target?.removeEventListener('visibilitychange', onVisible);
			};
		}
	};
}
