import { redirect } from '@sveltejs/kit';
import { endSession } from '#lib/server/auth/index.ts';
import { clearSessionCookie } from '#lib/server/auth/cookie.ts';
import { refererPath, signOutTarget } from '#lib/server/auth/next.ts';
import { SESSION_COOKIE } from '#lib/server/auth/token.ts';
import { accountsEnabled } from '#lib/server/db/index.ts';
import { logError } from '#lib/server/errorlog.ts';

export async function POST({ cookies, request, url }) {
	try {
		if (accountsEnabled) await endSession(cookies.get(SESSION_COOKIE));
	} catch (e) {
		// The cookie goes anyway: the session row expires on its own, and "Sign out everywhere" ends it sooner.
		logError('[auth] ending a session failed', e);
	}
	clearSessionCookie(cookies);
	redirect(303, signOutTarget(refererPath(request.headers.get('referer'), url.origin)));
}
