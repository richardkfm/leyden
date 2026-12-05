// Secrets for sign-in links and sessions. Only their SHA-256 hashes are stored, so a copy of the
// database cannot be used to sign in.
import { createHash, randomBytes } from 'node:crypto';

export const LOGIN_TOKEN_TTL_MS = 15 * 60 * 1000;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_COOKIE = 'leyden_session';
/** A random nonce set by the browser that asks for a sign-in link; the link works only there. */
export const SIGNIN_COOKIE = 'leyden_signin';

/** 32 random bytes, base64url: safe in URLs and cookies. */
export function newSecret(): string {
	return randomBytes(32).toString('base64url');
}

export function hashSecret(secret: string): string {
	return createHash('sha256').update(secret, 'utf8').digest('hex');
}

/** A token from a link or a cookie must look like newSecret() output before it is hashed and looked up. */
export function isWellFormedSecret(value: unknown): value is string {
	return typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
}

export function expiresAt(now: Date, ttlMs: number): Date {
	return new Date(now.getTime() + ttlMs);
}

export function isExpired(expires: Date, now: Date): boolean {
	return expires.getTime() <= now.getTime();
}

/** Lower-cased email if it is plausible and of sane length, else null. */
export function normalizeEmail(input: unknown): string | null {
	if (typeof input !== 'string') return null;
	const e = input.trim().toLowerCase();
	if (e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return null;
	return e;
}

/** The key the per-address limit counts under. "a+1@x" reaches the same inbox as "a@x", so the tag is dropped. */
export function rateLimitKey(email: string): string {
	const at = email.lastIndexOf('@');
	return email.slice(0, at).replace(/\+.*$/, '') + email.slice(at);
}

/**
 * "mallory@example.com" -> "m•••••y@example.com": enough to recognise one's own address, or to see a stranger's.
 * Three to five dots, so a long name does not run off a phone screen.
 */
export function maskEmail(email: string): string {
	const at = email.lastIndexOf('@');
	const local = email.slice(0, at);
	const last = local.length > 2 ? local.at(-1) : '';
	return local[0] + '•'.repeat(Math.min(5, Math.max(3, local.length - 2))) + last + email.slice(at);
}

/** True when the browser's nonce cookie is the one the link was requested with. */
export function sameBrowser(storedHash: string | null, nonce: string | undefined): boolean {
	return storedHash !== null && isWellFormedSecret(nonce) && hashSecret(nonce) === storedHash;
}
