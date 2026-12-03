import { building } from '$app/env';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { sessionUser } from '#lib/server/auth/index.ts';
import { clearSessionCookie } from '#lib/server/auth/cookie.ts';
import { SESSION_COOKIE } from '#lib/server/auth/token.ts';
import { accountsEnabled, ensureMigrated } from '#lib/server/db/index.ts';

export const init: ServerInit = async () => {
	if (building || !accountsEnabled) return;
	try {
		await ensureMigrated();
	} catch (e) {
		// Not fatal: the rest of the site works, and the next request that needs the database retries.
		console.error('[db] migrations could not be applied yet:', e instanceof Error ? e.message : e);
	}
};

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = null;
	const secret = event.cookies.get(SESSION_COOKIE);
	if (accountsEnabled && secret) {
		try {
			event.locals.user = await sessionUser(secret);
			if (!event.locals.user) clearSessionCookie(event.cookies);
		} catch (e) {
			console.error('[auth] session lookup failed:', e instanceof Error ? e.message : e);
		}
	}
	return resolve(event);
};
