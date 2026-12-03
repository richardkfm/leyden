import type { Cookies } from '@sveltejs/kit';
import { nodeEnv } from './mail.ts';
import { SESSION_COOKIE, SESSION_TTL_MS } from './token.ts';

function options() {
	return {
		path: '/',
		httpOnly: true,
		sameSite: 'lax' as const,
		// Secure in production. Browsers accept Secure cookies on http://localhost too.
		secure: nodeEnv() === 'production'
	};
}

export function setSessionCookie(cookies: Cookies, secret: string): void {
	cookies.set(SESSION_COOKIE, secret, { ...options(), maxAge: SESSION_TTL_MS / 1000 });
}

export function clearSessionCookie(cookies: Cookies): void {
	cookies.delete(SESSION_COOKIE, options());
}
