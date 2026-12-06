import type { Cookies } from '@sveltejs/kit';
import { isDevOrTest } from './mode.ts';
import { LOGIN_TOKEN_TTL_MS, SESSION_COOKIE, SESSION_TTL_MS, SIGNIN_COOKIE, isWellFormedSecret, newSecret } from './token.ts';

// In production both cookies carry the __Host- prefix: a browser then accepts them only from this exact host, Secure
// and with Path=/, so another site under the same parent domain cannot plant its own session or sign-in nonce.
// Dev and test keep the plain names, as the prefix needs Secure.
const prefixed = () => !isDevOrTest();
const named = (name: string) => (prefixed() ? `__Host-${name}` : name);

function options() {
	return {
		path: '/',
		httpOnly: true,
		// Lax, not Strict: the sign-in link is opened from a mail client, a cross-site visit.
		sameSite: 'lax' as const,
		// Browsers accept Secure cookies on http://localhost too.
		secure: prefixed()
	};
}

/** This browser's session secret. In production a cookie under the plain name is ignored: it could have been planted. */
export function sessionSecret(cookies: Cookies): string | undefined {
	return cookies.get(named(SESSION_COOKIE));
}

export function setSessionCookie(cookies: Cookies, secret: string): void {
	cookies.set(named(SESSION_COOKIE), secret, { ...options(), maxAge: SESSION_TTL_MS / 1000 });
}

export function clearSessionCookie(cookies: Cookies): void {
	cookies.delete(named(SESSION_COOKIE), options());
}

/** The sign-in nonce this browser has, if any. */
export function currentSignInNonce(cookies: Cookies): string | undefined {
	return cookies.get(named(SIGNIN_COOKIE));
}

/** This browser's sign-in nonce: the one it has, so links it asked for earlier keep working, or a new one. */
export function signInNonce(cookies: Cookies): string {
	const existing = currentSignInNonce(cookies);
	const nonce = isWellFormedSecret(existing) ? existing : newSecret();
	cookies.set(named(SIGNIN_COOKIE), nonce, { ...options(), maxAge: LOGIN_TOKEN_TTL_MS / 1000 });
	return nonce;
}

export function clearSignInCookie(cookies: Cookies): void {
	cookies.delete(named(SIGNIN_COOKIE), options());
}
