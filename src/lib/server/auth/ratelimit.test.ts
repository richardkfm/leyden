import { describe, expect, it } from 'vitest';
import { CooldownLimiter, RateLimiter } from './ratelimit.ts';

const S = 1000;
const MIN = 60 * S;

describe('RateLimiter', () => {
	it('allows limit hits per window, then refuses until the window resets', () => {
		const r = new RateLimiter(2, MIN);
		expect([r.take('a', 0), r.take('a', 1), r.take('a', 2)]).toEqual([true, true, false]);
		expect(r.take('b', 3)).toBe(true);
		expect(r.take('a', MIN)).toBe(true);
	});
});

describe('CooldownLimiter (per email: one per 60 s, ten per hour)', () => {
	const make = () => new CooldownLimiter(MIN, 10, 60 * MIN);

	it('allows one link per cooldown', () => {
		const r = make();
		expect(r.take('a@x', 0)).toBe(true);
		expect(r.take('a@x', 59 * S)).toBe(false);
		expect(r.take('a@x', 60 * S)).toBe(true);
	});

	it('refused attempts do not extend the cooldown', () => {
		const r = make();
		r.take('a@x', 0);
		for (let t = S; t < MIN; t += S) expect(r.take('a@x', t)).toBe(false);
		expect(r.take('a@x', MIN)).toBe(true);
	});

	it('caps at ten per hour, and frees a slot as soon as the oldest send is an hour old', () => {
		const r = make();
		for (let i = 0; i < 10; i++) expect(r.take('a@x', i * MIN)).toBe(true);
		expect(r.take('a@x', 10 * MIN)).toBe(false);
		expect(r.take('a@x', 59 * MIN)).toBe(false);
		expect(r.take('a@x', 60 * MIN + 1)).toBe(true);
	});

	it('keeps addresses apart', () => {
		const r = make();
		expect(r.take('a@x', 0)).toBe(true);
		expect(r.take('b@x', 0)).toBe(true);
	});
});
