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

/**
 * Per-key cooldown plus a cap over a sliding window, counting only allowed hits. Refused attempts
 * do not extend anything, so someone requesting links for another person's address cannot keep
 * them locked out for longer than the cooldown, or the cap's window once the cap is reached.
 */
export class CooldownLimiter {
	private sent = new Map<string, number[]>();

	constructor(
		private readonly cooldownMs: number,
		private readonly max: number,
		private readonly windowMs: number
	) {}

	take(key: string, now = Date.now()): boolean {
		if (this.sent.size > 10_000) this.sweep(now);
		const times = (this.sent.get(key) ?? []).filter((t) => t > now - this.windowMs);
		const last = times.at(-1);
		if ((last !== undefined && now - last < this.cooldownMs) || times.length >= this.max) {
			this.sent.set(key, times);
			return false;
		}
		times.push(now);
		this.sent.set(key, times);
		return true;
	}

	private sweep(now: number) {
		for (const [k, times] of this.sent) if (!times.some((t) => t > now - this.windowMs)) this.sent.delete(k);
	}
}
