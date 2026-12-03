import type { Cookies } from '@sveltejs/kit';
import { isDevOrTest } from './mode.ts';
import { SESSION_COOKIE, SESSION_TTL_MS } from './token.ts';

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
