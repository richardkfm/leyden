import { fail, redirect } from '@sveltejs/kit';
import { consumeLoginToken, endSession } from '#lib/server/auth/index.ts';
import { setSessionCookie } from '#lib/server/auth/cookie.ts';
import { SESSION_COOKIE, isWellFormedSecret } from '#lib/server/auth/token.ts';
import { accountsEnabled } from '#lib/server/db/index.ts';
import { logError } from '#lib/server/errorlog.ts';

// GET only shows a button. Mail scanners open links in emails; signing in on GET would let them
// use up the token, or sign in on the recipient's behalf.
export function load({ url, setHeaders }) {
	setHeaders({ 'cache-control': 'no-store', 'referrer-policy': 'same-origin' });
	return { accountsEnabled, token: isWellFormedSecret(url.searchParams.get('token')) ? url.searchParams.get('token') : null };
}

export const actions = {
	default: async ({ request, cookies }) => {
		if (!accountsEnabled) return fail(503, { error: 'Accounts are not set up on this server.' });
		const form = await request.formData();
		let secret: string | null;
		try {
			secret = await consumeLoginToken(form.get('token'));
			// A new sign-in replaces the session this browser had, so the old id stops working.
			if (secret) await endSession(cookies.get(SESSION_COOKIE));
		} catch (e) {
			logError('[auth] sign-in failed', e);
			return fail(503, { error: 'Sign-in is unavailable right now. Try the link again in a few minutes.' });
		}
		if (!secret) return fail(400, { error: 'This sign-in link is invalid, already used or expired. Ask for a new one.' });
		setSessionCookie(cookies, secret);
		redirect(303, '/account');
	}
};
