import { redirect } from '@sveltejs/kit';
import { endSession } from '#lib/server/auth/index.ts';
import { clearSessionCookie } from '#lib/server/auth/cookie.ts';
import { SESSION_COOKIE } from '#lib/server/auth/token.ts';
import { accountsEnabled } from '#lib/server/db/index.ts';

export async function POST({ cookies }) {
	if (accountsEnabled) await endSession(cookies.get(SESSION_COOKIE));
	clearSessionCookie(cookies);
	redirect(303, '/');
}
