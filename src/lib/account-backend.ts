// Storage for a signed-in user's portfolio: their account, through /api/portfolio.
// It does not write the account's portfolio to localStorage, so none of it stays in the browser after sign-out.
// This browser's own (signed-out) copy is never saved to the account on its own: it is only offered to the user.
import { loadFromAccount, saveToAccount, type SyncError } from './portfolio-sync.ts';
import type { Loaded, PortfolioBackend } from './portfolio-store.svelte.ts';
import type { Portfolio } from './portfolio.ts';

export type AccountStatus =
	| { kind: 'account' } // showing the portfolio saved in the account, or an empty one if none is saved
	| { kind: 'saving' }
	| { kind: 'saved' }
	| { kind: 'conflict' } // a change was refused because the account changed elsewhere; now showing the newer one
	| { kind: 'error'; error: SyncError };

/** This browser's own copy, offered because it has holdings and differs from the account's portfolio. */
export interface BrowserCopy {
	portfolio: Portfolio;
	/** Holdings saved in the account; null when the account has no portfolio yet. */
	accountHoldings: number | null;
}

/** Where a browser copy the user chose not to use is remembered, so it is not offered again until it changes. */
export const DECLINED_KEY = 'leyden-portfolio-declined';

/** The browser copy to offer, or null: there is none, it is empty, the same as the account's, or was declined. */
export function browserCopyToOffer(browser: Portfolio | null, account: Portfolio | null, declined: string | null): BrowserCopy | null {
	if (!browser?.holdings.length) return null;
	const key = JSON.stringify(browser);
	if (key === declined || (account && JSON.stringify(account) === key)) return null;
	return { portfolio: browser, accountHoldings: account ? account.holdings.length : null };
}

export interface AccountBackendOptions {
	onStatus: (s: AccountStatus) => void;
	/** This browser's signed-out copy: read to offer it when it differs from the account's, never saved on its own. */
	fallback: PortfolioBackend;
	/** Where a declined browser copy is remembered; localStorage by default. */
	storage?: () => Storage;
	/** Offer the browser copy even if it was declined: the account page, where the saved portfolio is managed. */
	ignoreDeclined?: boolean;
	delayMs?: number;
	fetchFn?: typeof fetch;
	timers?: { set: (fn: () => void, ms: number) => unknown; clear: (t: unknown) => void };
	/** Where to listen for the page becoming visible again, to pick up changes made on another device. */
	events?: () => EventTarget | undefined;
}

export interface AccountBackend extends PortfolioBackend {
	flush(): Promise<void>;
	/** Calls fn with the browser copy on offer, now and whenever that changes; returns a function that stops. */
	offers(fn: (c: BrowserCopy | null) => void): () => void;
	/** Saves the browser copy on offer to the account, replacing what is there; the page then reloads. */
	useBrowserCopy(): Promise<'saved' | SyncError>;
	/** Keeps the account's portfolio and stops offering this browser copy until it changes. */
	declineBrowserCopy(): void;
}

const EMPTY: Loaded = { portfolio: null, dropped: 0, unreadable: false };

/**
 * Saves are coalesced: save() returns at once and the latest portfolio is sent after delayMs without changes,
 * with at most one request in flight. Each save names the version it is based on, so a copy that is out of date
 * (another tab or device saved since) is refused instead of overwriting newer data; the page then reloads.
 */
export function accountBackend(opts: AccountBackendOptions): AccountBackend {
	const delay = opts.delayMs ?? 600;
	const storage = opts.storage ?? (() => localStorage);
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
	// This browser's copy as last read, and the offer made from it.
	let browser: Portfolio | null = null;
	let offer: BrowserCopy | null = null;
	const offerListeners = new Set<(c: BrowserCopy | null) => void>();

	function setOffer(c: BrowserCopy | null) {
		offer = c;
		for (const f of offerListeners) f(c);
	}
	/** Offers the browser copy if it differs from `account`, the account's portfolio as it now stands. */
	function compare(account: Portfolio | null) {
		let declined: string | null = null;
		try {
			if (!opts.ignoreDeclined) declined = storage().getItem(DECLINED_KEY);
		} catch {
			// Storage blocked: nothing was declined.
		}
		setOffer(browserCopyToOffer(browser, account, declined));
	}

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
		if (r.ok) {
			version = known = r.value.updatedAt;
			// The account changed, so an offer must say what it would now replace.
			if (offer) compare(p);
		} else if (r.error === 'conflict') return conflict();
		// Not sent: keep it, so the next change or reload sends it, unless a newer change is waiting.
		else if (r.error !== 'invalid' && !pending) pending = p;
		// A newer change is waiting: its own send reports the outcome.
		if (pending && pending !== p) return;
		opts.onStatus(r.ok ? { kind: 'saved' } : { kind: 'error', error: r.error });
	}

	/** Runs task on the chain once any change still waiting has been sent. */
	function queue(task: () => Promise<void>): Promise<void> {
		if (timer !== null) timers.clear(timer);
		timer = null;
		chain = chain.then(send, send).then(task, task);
		return chain;
	}
	const push = () => queue(async () => {});

	return {
		async load(): Promise<Loaded> {
			// Send what is waiting first, so a reload never drops the user's last change.
			await push();
			const r = await loadFromAccount(opts.fetchFn);
			if (!r.ok) {
				version = undefined;
				blocked = r.error;
				opts.onStatus({ kind: 'error', error: r.error });
				setOffer(null);
				return { ...EMPTY, keep: true };
			}
			blocked = null;
			const v = r.value ? r.value.updatedAt : null;
			// The page may not show this result (an edit came in meanwhile): then the version must stay the one its
			// portfolio is based on, so a later save is checked against what the server now holds.
			const commit = () => void (version = known = v);
			opts.onStatus({ kind: conflicted ? 'conflict' : 'account' });
			conflicted = false;
			browser = (await opts.fallback.load()).portfolio;
			compare(r.value?.portfolio ?? null);
			return r.value ? { portfolio: r.value.portfolio, dropped: 0, unreadable: false, commit } : { ...EMPTY, commit };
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
		offers(fn) {
			offerListeners.add(fn);
			fn(offer);
			return () => void offerListeners.delete(fn);
		},
		async useBrowserCopy() {
			const chosen = offer?.portfolio;
			if (!chosen) return 'failed';
			let outcome: 'saved' | SyncError = 'failed';
			await queue(async () => {
				if (version === undefined) {
					outcome = blocked ?? 'failed';
					return opts.onStatus({ kind: 'error', error: outcome });
				}
				opts.onStatus({ kind: 'saving' });
				const r = await saveToAccount(chosen, version, opts.fetchFn);
				if (!r.ok) {
					outcome = r.error;
					return r.error === 'conflict' ? conflict() : opts.onStatus({ kind: 'error', error: r.error });
				}
				version = known = r.value.updatedAt;
				outcome = 'saved';
				compare(chosen);
				opts.onStatus({ kind: 'saved' });
				for (const f of reloaders) f();
			});
			return outcome;
		},
		declineBrowserCopy() {
			if (!offer) return;
			try {
				storage().setItem(DECLINED_KEY, JSON.stringify(offer.portfolio));
			} catch {
				// Storage blocked: it is offered again next time.
			}
			setOffer(null);
		},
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
