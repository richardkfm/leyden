// The user's portfolio as reactive state, kept behind a storage backend.
// Pages edit the portfolio only through PortfolioStore and never touch storage themselves, so a
// server-synced backend for signed-in users can replace localBackend without changing any page.
// Signed-out portfolios stay in this browser: localBackend makes no network requests.
import { BACKUP_KEY, emptyPortfolio, parsePortfolio, salvagePortfolio, STORAGE_KEY, type Portfolio } from './portfolio.ts';

export interface Loaded {
	/** The stored portfolio, or null if there is none or nothing in it could be read. */
	portfolio: Portfolio | null;
	/** Holdings that could not be read and were left out. */
	dropped: number;
	/** True when stored data existed but none of it could be read. */
	unreadable: boolean;
	/** Nothing could be read just now (e.g. offline): keep showing what is on screen. */
	keep?: boolean;
	/** Called when the page shows this result; a backend records the version it was read at only then. */
	commit?: () => void;
}

export interface PortfolioBackend {
	load(): Promise<Loaded>;
	/** Rejects with StaleError when the stored portfolio changed elsewhere (another tab) since it was last loaded. */
	save(p: Portfolio): Promise<void>;
	/** Calls onChange when the stored portfolio changes elsewhere; returns a function that stops watching. */
	watch?(onChange: () => void): () => void;
}

/** The stored portfolio is newer than the one this save was based on. */
export class StaleError extends Error {
	constructor() {
		super('The stored portfolio changed elsewhere');
	}
}

export interface PortfolioStore {
	readonly portfolio: Portfolio;
	/** False until load() has finished; the page shows its editor only after that. */
	readonly ready: boolean;
	/** False when the last save failed, e.g. storage is full or blocked. */
	readonly saved: boolean;
	/** A message for the user about what happened to their stored data, or null. */
	readonly notice: string | null;
	load(): Promise<void>;
	/** Replaces the portfolio with fn(current) and saves it. */
	update(fn: (p: Portfolio) => Portfolio): void;
	/** Stops watching for changes from other tabs. */
	destroy(): void;
}

/**
 * Keeps the portfolio in localStorage as JSON. Reading is lenient (salvagePortfolio): bad rows are dropped and the
 * original text is kept under BACKUP_KEY. Writing first checks that no other tab wrote since this one last read.
 */
export function localBackend(storage: () => Storage = () => localStorage, events: () => EventTarget | undefined = () => globalThis.window): PortfolioBackend {
	// The stored text as this tab last read or wrote it; undefined before the first load.
	let known: string | null | undefined;
	return {
		async load() {
			const raw = storage().getItem(STORAGE_KEY);
			known = raw;
			if (!raw) return { portfolio: null, dropped: 0, unreadable: false };
			let parsed: unknown, ok = true;
			try {
				parsed = JSON.parse(raw);
			} catch {
				ok = false;
			}
			const res = ok ? salvagePortfolio(parsed) : null;
			if (!res || res.dropped) {
				try {
					storage().setItem(BACKUP_KEY, raw);
				} catch {
					// Storage full or blocked: the notice still tells the user.
				}
			}
			return res ? { portfolio: res.portfolio, dropped: res.dropped, unreadable: false } : { portfolio: null, dropped: 0, unreadable: true };
		},
		async save(p) {
			const s = storage();
			if (known !== undefined && s.getItem(STORAGE_KEY) !== known) throw new StaleError();
			const raw = JSON.stringify(p);
			s.setItem(STORAGE_KEY, raw);
			known = raw;
		},
		watch(onChange) {
			const target = events();
			if (!target) return () => {};
			const h = (e: Event) => {
				const key = (e as StorageEvent).key;
				// key is null when another tab cleared all storage.
				if (key === STORAGE_KEY || key === null) onChange();
			};
			target.addEventListener('storage', h);
			return () => target.removeEventListener('storage', h);
		}
	};
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function createPortfolioStore(backend: PortfolioBackend = localBackend()): PortfolioStore {
	let portfolio = $state<Portfolio>(emptyPortfolio());
	let ready = $state(false);
	let saved = $state(true);
	let notice = $state<string | null>(null);
	let unwatch: (() => void) | null = null;
	// Saves run in order, so a slow save never overwrites a newer one.
	let queue: Promise<void> = Promise.resolve();

	async function read(): Promise<Loaded> {
		try {
			return await backend.load();
		} catch {
			return { portfolio: null, dropped: 0, unreadable: true };
		}
	}
	function noticeFor(r: Loaded): string | null {
		if (r.unreadable) return 'Your saved portfolio could not be read, so this one starts empty. A copy of the old data was kept in this browser.';
		if (r.dropped) return `${plural(r.dropped, 'holding', 'holdings')} could not be read and ${r.dropped === 1 ? 'was' : 'were'} left out.`;
		return null;
	}
	// Counts update() calls, so a reload that finishes after an edit does not put back the copy without it.
	let edits = 0;
	async function reload(message: string | null, keepNotice = false) {
		const at = edits;
		const r = await read();
		if (edits !== at || r.keep) return;
		r.commit?.();
		portfolio = r.portfolio ?? emptyPortfolio();
		notice = message ?? noticeFor(r) ?? (keepNotice ? notice : null);
	}

	return {
		get portfolio() {
			return portfolio;
		},
		get ready() {
			return ready;
		},
		get saved() {
			return saved;
		},
		get notice() {
			return notice;
		},
		async load() {
			await reload(null);
			ready = true;
			unwatch ??= backend.watch?.(() => {
				// Wait for pending saves, then show what the other tab stored.
				queue = queue.then(() => reload(null, true));
			}) ?? null;
		},
		update(fn) {
			// Parse what we store, so the store never holds or saves a portfolio the format rejects.
			const next = parsePortfolio(fn($state.snapshot(portfolio)));
			if (!next) return;
			portfolio = next;
			edits++;
			notice = null;
			queue = queue.then(() => backend.save(next)).then(
				() => void (saved = true),
				(e) => {
					if (e instanceof StaleError) return reload('This portfolio was changed in another tab. Your last change was not saved; this is the newer version.');
					saved = false;
				}
			);
		},
		destroy() {
			unwatch?.();
			unwatch = null;
		}
	};
}
