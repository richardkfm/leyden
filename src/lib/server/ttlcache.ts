/**
 * Caches the result of an async computation for ttlMs. Concurrent callers share one computation; a
 * failure is not cached. clear() makes the next call compute afresh.
 */
export function ttlCache<T>(ttlMs: number, compute: () => Promise<T>, clock: () => number = Date.now) {
	let entry: { at: number; value: Promise<T> } | null = null;
	return {
		get(): Promise<T> {
			const now = clock();
			if (entry && now - entry.at < ttlMs) return entry.value;
			const current = { at: now, value: compute() };
			entry = current;
			current.value.catch(() => {
				if (entry === current) entry = null;
			});
			return current.value;
		},
		clear(): void {
			entry = null;
		}
	};
}
