import { redirect } from '@sveltejs/kit';
import { endSession } from '#lib/server/auth/index.ts';
import { clearSessionCookie, sessionSecret } from '#lib/server/auth/cookie.ts';
import { refererPath, signOutTarget } from '#lib/server/auth/next.ts';
import { accountsEnabled } from '#lib/server/db/index.ts';
import { logError } from '#lib/server/errorlog.ts';

export async function POST({ cookies, request, url }) {
	try {
		if (accountsEnabled) await endSession(sessionSecret(cookies).secret);
	} catch (e) {
		// The cookie goes anyway: the session row expires on its own, and "Sign out everywhere" ends it sooner.
		logError('[auth] ending a session failed', e);
	}
	clearSessionCookie(cookies);
	redirect(303, signOutTarget(refererPath(request.headers.get('referer'), url.origin)));
}
