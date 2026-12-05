import type { Cookies } from '@sveltejs/kit';
import { isDevOrTest } from './mode.ts';
import { LOGIN_TOKEN_TTL_MS, SESSION_COOKIE, SESSION_TTL_MS, SIGNIN_COOKIE, isWellFormedSecret, newSecret } from './token.ts';

function options() {
	return {
		path: '/',
		httpOnly: true,
		sameSite: 'lax' as const,
		// Secure unless dev or test. Browsers accept Secure cookies on http://localhost too.
		secure: !isDevOrTest()
	};
}

export function setSessionCookie(cookies: Cookies, secret: string): void {
	cookies.set(SESSION_COOKIE, secret, { ...options(), maxAge: SESSION_TTL_MS / 1000 });
}

export function clearSessionCookie(cookies: Cookies): void {
	cookies.delete(SESSION_COOKIE, options());
}

// Only the sign-in pages need the nonce. Lax, not Strict: the link is opened from a mail client, a cross-site visit.
const SIGNIN_PATH = '/auth';

/** This browser's sign-in nonce: the one it has, so links it asked for earlier keep working, or a new one. */
export function signInNonce(cookies: Cookies): string {
	const existing = cookies.get(SIGNIN_COOKIE);
	const nonce = isWellFormedSecret(existing) ? existing : newSecret();
	cookies.set(SIGNIN_COOKIE, nonce, { ...options(), path: SIGNIN_PATH, maxAge: LOGIN_TOKEN_TTL_MS / 1000 });
	return nonce;
}

export function clearSignInCookie(cookies: Cookies): void {
	cookies.delete(SIGNIN_COOKIE, { ...options(), path: SIGNIN_PATH });
}
