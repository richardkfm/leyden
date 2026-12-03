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
	let inFlight: Promise<void> | null = null;
	// The account version this tab last read or wrote: an ISO time, null for "none saved", undefined before a
	// successful read. Never write while undefined: an account we could not read must not be overwritten.
	let version: string | null | undefined;
	// The last version read successfully; kept through errors, to check nothing changed before saving again.
	let known: string | null | undefined;
	// Why the account could not be read, while it cannot.
	let blocked: SyncError | null = null;
	let conflicted = false;
	const reloaders = new Set<() => void>();

	async function push() {
		if (timer !== null) timers.clear(timer);
		timer = null;
		while (inFlight) await inFlight;
		if (!pending) return;
		if (version === undefined && !(await resync())) return;
		const p = pending;
		if (!p) return;
		pending = null;
		opts.onStatus({ kind: 'saving' });
		inFlight = saveToAccount(p, version, opts.fetchFn).then((r) => {
			inFlight = null;
			if (r.ok) version = known = r.value.updatedAt;
			if (!r.ok && r.error === 'conflict') {
				pending = null;
				conflicted = true;
				for (const f of reloaders) f();
				return;
			}
			// Not sent: keep it, so the next change or reload sends it, unless a newer change is waiting.
			if (!r.ok && r.error !== 'invalid' && !pending) pending = p;
			// A newer change is waiting: its own push reports the outcome.
			if (pending && pending !== p) return;
			opts.onStatus(r.ok ? { kind: 'saved' } : { kind: 'error', error: r.error });
		});
		await inFlight;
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
		pending = null;
		conflicted = true;
		for (const f of reloaders) f();
		return false;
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
			version = known = r.value ? r.value.updatedAt : null;
			const status = (kind: 'account' | 'from-browser') => {
				opts.onStatus({ kind: conflicted ? 'conflict' : kind });
				conflicted = false;
			};
			if (r.value) {
				status('account');
				return { portfolio: r.value.portfolio, dropped: 0, unreadable: false };
			}
			const local = await opts.fallback.load();
			status(local.portfolio?.holdings.length ? 'from-browser' : 'account');
			return local;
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
