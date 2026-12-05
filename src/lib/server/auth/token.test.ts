import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { RateLimiter } from './ratelimit.ts';
import {
	LOGIN_TOKEN_TTL_MS,
	SESSION_TTL_MS,
	expiresAt,
	hashSecret,
	isExpired,
	isWellFormedSecret,
	newSecret,
	maskEmail,
	normalizeEmail,
	rateLimitKey,
	sameBrowser
} from './token.ts';

describe('secrets', () => {
	it('are 32 random bytes in base64url', () => {
		const s = newSecret();
		expect(Buffer.from(s, 'base64url')).toHaveLength(32);
		expect(isWellFormedSecret(s)).toBe(true);
		expect(newSecret()).not.toBe(s);
	});

	it('hash to SHA-256 hex, never to the secret itself', () => {
		const s = newSecret();
		const h = hashSecret(s);
		expect(h).toMatch(/^[0-9a-f]{64}$/);
		expect(h).toBe(createHash('sha256').update(s).digest('hex'));
		expect(h).not.toContain(s);
		expect(hashSecret(s)).toBe(h);
		expect(hashSecret(newSecret())).not.toBe(h);
	});

	it.each([undefined, '', 'short', 'a'.repeat(44), 'a'.repeat(42) + '=', '../' + 'a'.repeat(40), 42])(
		'rejects malformed %s',
		(v) => expect(isWellFormedSecret(v)).toBe(false)
	);
});

describe('expiry', () => {
	const now = new Date('2026-12-03T12:00:00Z');

	it('login links last 15 minutes, sessions 30 days', () => {
		expect(LOGIN_TOKEN_TTL_MS).toBe(15 * 60 * 1000);
		expect(expiresAt(now, LOGIN_TOKEN_TTL_MS).toISOString()).toBe('2026-12-03T12:15:00.000Z');
		expect(expiresAt(now, SESSION_TTL_MS).toISOString()).toBe('2027-01-02T12:00:00.000Z');
	});

	it('is expired at and after the expiry time', () => {
		const exp = expiresAt(now, LOGIN_TOKEN_TTL_MS);
		expect(isExpired(exp, new Date(exp.getTime() - 1))).toBe(false);
		expect(isExpired(exp, exp)).toBe(true);
		expect(isExpired(exp, new Date(exp.getTime() + 1))).toBe(true);
	});
});

describe('normalizeEmail', () => {
	it('lower-cases and trims', () => expect(normalizeEmail('  Ana@Example.ORG ')).toBe('ana@example.org'));
	it.each(['', 'ana', 'ana@', 'ana@example', 'a b@example.org', 'x'.repeat(250) + '@e.org', null])('rejects %s', (v) =>
		expect(normalizeEmail(v)).toBeNull()
	);
});

describe('maskEmail', () => {
	it('keeps the first and last letter of the name and the whole domain', () => {
		expect(maskEmail('mallory@example.com')).toBe('m•••••y@example.com');
		expect(maskEmail('ana@example.org')).toBe('a•••a@example.org');
		expect(maskEmail('sebastian.siebert@example.org')).toBe('s•••••t@example.org');
	});
	it('never shows a short name whole', () => {
		expect(maskEmail('ab@x.org')).toBe('a•••@x.org');
		expect(maskEmail('a@x.org')).toBe('a•••@x.org');
	});
});

describe('sameBrowser', () => {
	const nonce = newSecret();
	it('matches only the nonce the link was asked for with', () => {
		expect(sameBrowser(hashSecret(nonce), nonce)).toBe(true);
		expect(sameBrowser(hashSecret(nonce), newSecret())).toBe(false);
	});
	it('refuses a missing cookie, a malformed one and a link stored without a browser', () => {
		expect(sameBrowser(hashSecret(nonce), undefined)).toBe(false);
		expect(sameBrowser(hashSecret('short'), 'short')).toBe(false);
		expect(sameBrowser(null, nonce)).toBe(false);
	});
});

describe('rateLimitKey', () => {
	it('drops a +tag, so tagged addresses share the limit of their inbox', () => {
		expect(rateLimitKey('ana+1@example.org')).toBe('ana@example.org');
		expect(rateLimitKey('ana+a+b@example.org')).toBe('ana@example.org');
		expect(rateLimitKey('ana@example.org')).toBe('ana@example.org');
	});
	it('is case-blind once the address is normalised', () => {
		expect(rateLimitKey(normalizeEmail(' Ana+News@Example.ORG ')!)).toBe('ana@example.org');
	});
});

describe('RateLimiter', () => {
	it('allows the limit per window, then refuses until the window ends', () => {
		const rl = new RateLimiter(2, 1000);
		expect(rl.take('a', 0)).toBe(true);
		expect(rl.take('a', 10)).toBe(true);
		expect(rl.take('a', 20)).toBe(false);
		expect(rl.take('b', 20)).toBe(true);
		expect(rl.take('a', 1000)).toBe(true);
	});
});
