import { fail, redirect } from '@sveltejs/kit';
import { checkLoginToken, consumeLoginToken, endSession, type TokenRefusal } from '#lib/server/auth/index.ts';
import { clearSignInCookie, setSessionCookie } from '#lib/server/auth/cookie.ts';
import { safeNext } from '#lib/server/auth/next.ts';
import { SESSION_COOKIE, SIGNIN_COOKIE, maskEmail } from '#lib/server/auth/token.ts';
import { accountsEnabled } from '#lib/server/db/index.ts';
import { logError } from '#lib/server/errorlog.ts';
import { NOT_SET_UP } from '#lib/site.ts';

const REFUSED: Record<TokenRefusal | 'unavailable', string> = {
	invalid: 'This sign-in link is invalid, already used or expired. Ask for a new one.',
	'other-browser':
		'This link was asked for in another browser or on another device, so it does not work here. This keeps anyone from signing you in to their account with a link they send you. Open it in the browser you asked from, or ask for a new link here.',
	unavailable: 'Sign-in is unavailable right now. Try the link again in a few minutes.'
};

// GET only shows a button. Mail scanners open links in emails; signing in on GET would let them
// use up the token, or sign in on the recipient's behalf.
export async function load({ url, cookies, setHeaders }) {
	setHeaders({ 'cache-control': 'no-store', 'referrer-policy': 'same-origin' });
	const next = safeNext(url.searchParams.get('next'));
	if (!accountsEnabled) return { accountsEnabled, token: null, email: null, refused: null, next };
	const token = url.searchParams.get('token');
	let check: Awaited<ReturnType<typeof checkLoginToken>>;
	try {
		check = await checkLoginToken(token, cookies.get(SIGNIN_COOKIE));
	} catch (e) {
		logError('[auth] checking a sign-in link failed', e);
		return { accountsEnabled, token: null, email: null, refused: REFUSED.unavailable, next };
	}
	if (typeof check === 'string') return { accountsEnabled, token: null, email: null, refused: REFUSED[check], next };
	return { accountsEnabled, token, email: maskEmail(check.email), refused: null, next };
}

export const actions = {
	default: async ({ request, cookies }) => {
		if (!accountsEnabled) return fail(503, { error: NOT_SET_UP });
		const form = await request.formData();
		let result: Awaited<ReturnType<typeof consumeLoginToken>>;
		try {
			result = await consumeLoginToken(form.get('token'), cookies.get(SIGNIN_COOKIE));
			// A new sign-in replaces the session this browser had, so the old id stops working.
			if (typeof result !== 'string') await endSession(cookies.get(SESSION_COOKIE));
		} catch (e) {
			logError('[auth] sign-in failed', e);
			return fail(503, { error: REFUSED.unavailable });
		}
		if (typeof result === 'string') return fail(result === 'invalid' ? 400 : 403, { error: REFUSED[result] });
		setSessionCookie(cookies, result.secret);
		clearSignInCookie(cookies);
		redirect(303, safeNext(form.get('next')) ?? '/account');
	}
};
