import type { Cookies } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mode = vi.hoisted(() => ({ devOrTest: false }));
vi.mock('./mode.ts', () => ({ isDevOrTest: () => mode.devOrTest }));

const { clearSessionCookie, currentSignInNonce, sessionSecret, setSessionCookie, signInNonce } = await import('./cookie.ts');

const SECRET = 'a'.repeat(43);

function jar(initial: Record<string, string> = {}) {
	const values = new Map(Object.entries(initial));
	const set: { name: string; opts: Record<string, unknown> }[] = [];
	const deleted: string[] = [];
	const cookies = {
		get: (name: string) => values.get(name),
		set: (name: string, value: string, opts: Record<string, unknown>) => {
			values.set(name, value);
			set.push({ name, opts });
		},
		delete: (name: string) => {
			values.delete(name);
			deleted.push(name);
		}
	} as unknown as Cookies;
	return { cookies, set, deleted };
}

describe('cookies in production', () => {
	beforeEach(() => void (mode.devOrTest = false));

	it('carry the __Host- prefix: Secure, Path=/, no Domain', () => {
		const j = jar();
		setSessionCookie(j.cookies, SECRET);
		signInNonce(j.cookies);
		expect(j.set.map((c) => c.name)).toEqual(['__Host-leyden_session', '__Host-leyden_signin']);
		for (const { opts } of j.set) {
			expect(opts).toMatchObject({ path: '/', secure: true, httpOnly: true, sameSite: 'lax' });
			expect(opts).not.toHaveProperty('domain');
		}
		expect(sessionSecret(j.cookies)).toEqual({ secret: SECRET, legacy: false });
		expect(currentSignInNonce(j.cookies)).toMatch(/^[\w-]{43}$/);
	});

	it('read a session from before the prefix as legacy, and move it on the next set', () => {
		const j = jar({ leyden_session: SECRET });
		expect(sessionSecret(j.cookies)).toEqual({ secret: SECRET, legacy: true });
		setSessionCookie(j.cookies, SECRET);
		expect(j.deleted).toEqual(['leyden_session']);
		expect(sessionSecret(j.cookies)).toEqual({ secret: SECRET, legacy: false });
	});

	it('prefer the prefixed session over an old one', () => {
		const j = jar({ '__Host-leyden_session': SECRET, leyden_session: 'b'.repeat(43) });
		expect(sessionSecret(j.cookies)).toEqual({ secret: SECRET, legacy: false });
	});

	it('clearing removes both names', () => {
		const j = jar({ '__Host-leyden_session': SECRET, leyden_session: SECRET });
		clearSessionCookie(j.cookies);
		expect(j.deleted).toEqual(['__Host-leyden_session', 'leyden_session']);
	});

	it('ignore the old sign-in nonce: it could have been planted', () => {
		expect(currentSignInNonce(jar({ leyden_signin: SECRET }).cookies)).toBeUndefined();
	});
});

describe('cookies in dev and test', () => {
	beforeEach(() => void (mode.devOrTest = true));

	it('keep the plain names, without Secure', () => {
		const j = jar({ leyden_session: SECRET });
		expect(sessionSecret(j.cookies)).toEqual({ secret: SECRET, legacy: false });
		setSessionCookie(j.cookies, SECRET);
		clearSessionCookie(j.cookies);
		expect(j.set).toEqual([{ name: 'leyden_session', opts: expect.objectContaining({ secure: false, path: '/' }) }]);
		expect(j.deleted).toEqual(['leyden_session']);
	});
});
