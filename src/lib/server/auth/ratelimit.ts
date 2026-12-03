// Fixed-window rate limiter kept in memory. Enough for one server process; resets on restart.
export class RateLimiter {
	private hits = new Map<string, { count: number; resetAt: number }>();

	constructor(
		private readonly limit: number,
		private readonly windowMs: number
	) {}

	/** Counts a hit for key and returns false once the key is over the limit for this window. */
	take(key: string, now = Date.now()): boolean {
		if (this.hits.size > 10_000) this.sweep(now);
		const h = this.hits.get(key);
		if (!h || h.resetAt <= now) {
			this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
			return true;
		}
		h.count++;
		return h.count <= this.limit;
	}

	private sweep(now: number) {
		for (const [k, h] of this.hits) if (h.resetAt <= now) this.hits.delete(k);
	}
}
