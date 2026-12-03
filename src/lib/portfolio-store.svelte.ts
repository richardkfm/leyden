// The user's portfolio as reactive state, kept behind a storage backend.
// Pages edit the portfolio only through PortfolioStore and never touch storage themselves, so a
// server-synced backend for signed-in users can replace localBackend without changing any page.
// Signed-out portfolios stay in this browser: localBackend makes no network requests.
import { emptyPortfolio, parsePortfolio, STORAGE_KEY, type Portfolio } from './portfolio.ts';

export interface PortfolioBackend {
	/** Returns the stored portfolio, or null if there is none or it is not valid. */
	load(): Promise<Portfolio | null>;
	save(p: Portfolio): Promise<void>;
}

export interface PortfolioStore {
	readonly portfolio: Portfolio;
	/** False until load() has finished; the page shows its editor only after that. */
	readonly ready: boolean;
	/** False when the last save failed, e.g. storage is full or blocked. */
	readonly saved: boolean;
	load(): Promise<void>;
	/** Replaces the portfolio with fn(current) and saves it. */
	update(fn: (p: Portfolio) => Portfolio): void;
}

/** Keeps the portfolio in localStorage, as JSON checked with parsePortfolio on the way in. */
export function localBackend(storage: () => Storage = () => localStorage): PortfolioBackend {
	return {
		async load() {
			const raw = storage().getItem(STORAGE_KEY);
			if (!raw) return null;
			try {
				return parsePortfolio(JSON.parse(raw));
			} catch {
				return null;
			}
		},
		async save(p) {
			storage().setItem(STORAGE_KEY, JSON.stringify(p));
		}
	};
}

export function createPortfolioStore(backend: PortfolioBackend = localBackend()): PortfolioStore {
	let portfolio = $state<Portfolio>(emptyPortfolio());
	let ready = $state(false);
	let saved = $state(true);
	// Saves run in order, so a slow save never overwrites a newer one.
	let queue: Promise<void> = Promise.resolve();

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
		async load() {
			try {
				portfolio = (await backend.load()) ?? emptyPortfolio();
			} catch {
				portfolio = emptyPortfolio();
			}
			ready = true;
		},
		update(fn) {
			// Parse what we store, so the store never holds or saves a portfolio the format rejects.
			const next = parsePortfolio(fn($state.snapshot(portfolio)));
			if (!next) return;
			portfolio = next;
			queue = queue.then(() => backend.save(next)).then(
				() => void (saved = true),
				() => void (saved = false)
			);
		}
	};
}
