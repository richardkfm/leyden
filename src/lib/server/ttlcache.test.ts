import { describe, expect, it } from 'vitest';
import { ttlCache } from './ttlcache.ts';

function setup() {
	let now = 0;
	let calls = 0;
	let fail = false;
	const cache = ttlCache(
		60_000,
		async () => {
			calls++;
			if (fail) throw new Error('down');
			return calls;
		},
		() => now
	);
	return {
		cache,
		calls: () => calls,
		advance: (ms: number) => (now += ms),
		failNext: (v: boolean) => (fail = v)
	};
}

describe('ttlCache', () => {
	it('computes once within the TTL, again after it', async () => {
		const t = setup();
		expect(await t.cache.get()).toBe(1);
		t.advance(59_999);
		expect(await t.cache.get()).toBe(1);
		t.advance(1);
		expect(await t.cache.get()).toBe(2);
	});

	it('shares one computation between concurrent callers', async () => {
		const t = setup();
		const [a, b] = await Promise.all([t.cache.get(), t.cache.get()]);
		expect([a, b, t.calls()]).toEqual([1, 1, 1]);
	});

	it('clear() forces a fresh computation', async () => {
		const t = setup();
		await t.cache.get();
		t.cache.clear();
		expect(await t.cache.get()).toBe(2);
	});

	it('does not cache failures', async () => {
		const t = setup();
		t.failNext(true);
		await expect(t.cache.get()).rejects.toThrow('down');
		t.failNext(false);
		expect(await t.cache.get()).toBe(2);
	});
});
