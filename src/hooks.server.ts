import { building } from '$app/env';
import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { sessionUser } from '#lib/server/auth/index.ts';
import { clearSessionCookie, sessionSecret } from '#lib/server/auth/cookie.ts';
import { insecureOrigin, localOriginServedElsewhere } from '#lib/server/auth/mode.ts';
import { accountsEnabled, ensureMigrated } from '#lib/server/db/index.ts';
import { logError, logRequestError } from '#lib/server/errorlog.ts';

export const init: ServerInit = async () => {
	if (building || !accountsEnabled) return;
	if (insecureOrigin(process.env['ORIGIN']))
		console.warn(
			`[config] ORIGIN is ${process.env['ORIGIN']}: browsers drop the Secure sign-in and session cookies over plain http, ` +
				'so sign-in will fail. Serve the site over HTTPS and set ORIGIN to its https:// URL.'
		);
	try {
		await ensureMigrated();
	} catch (e) {
		// Not fatal: the rest of the site works, and the next request that needs the database retries.
		logError('[db] migrations could not be applied yet', e);
	}
};

let warnedOrigin = false;

export const handle: Handle = async ({ event, resolve }) => {
	if (!warnedOrigin && localOriginServedElsewhere(process.env['ORIGIN'], event.request.headers.get('host'))) {
		warnedOrigin = true;
		console.warn(
			`[config] ORIGIN is ${process.env['ORIGIN']}, but requests arrive under another host name or port. ` +
				'Sign-in links and CSRF checks use ORIGIN: set it to the public URL of this site.'
		);
	}
	event.locals.user = null;
	event.locals.accountUnreachable = false;
	const secret = sessionSecret(event.cookies);
	if (accountsEnabled && secret) {
		try {
			event.locals.user = await sessionUser(secret);
			if (!event.locals.user) clearSessionCookie(event.cookies);
		} catch (e) {
			logError('[auth] session lookup failed', e);
			// The cookie stays: the session is likely fine once the database is back. Pages say so meanwhile.
			event.locals.accountUnreachable = true;
		}
	}
	const response = await resolve(event);
	try {
		response.headers.set('x-content-type-options', 'nosniff');
		if (!response.headers.has('referrer-policy')) response.headers.set('referrer-policy', 'same-origin');
		// Pages for a signed-in user carry their handle: keep shared caches from storing them.
		if (event.locals.user && !response.headers.has('cache-control')) response.headers.set('cache-control', 'private, no-store');
	} catch {
		// Immutable headers (a proxied response): leave them.
	}
	return response;
};

// Replaces SvelteKit's default, which logs the full error: database errors carry their parameters.
export const handleError: HandleServerError = ({ kind, error, event }) => {
	if (kind === 'unknown') logRequestError(error, event.route.id);
};
