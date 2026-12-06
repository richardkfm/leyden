import { fail, redirect } from '@sveltejs/kit';
import { checkLoginToken, consumeLoginToken, endSession, type TokenRefusal } from '#lib/server/auth/index.ts';
import { clearSignInCookie, currentSignInNonce, sessionSecret, setSessionCookie } from '#lib/server/auth/cookie.ts';
import { safeNext } from '#lib/server/auth/next.ts';
import { maskEmail } from '#lib/server/auth/token.ts';
import { accountsEnabled } from '#lib/server/db/index.ts';
import { logError } from '#lib/server/errorlog.ts';

/** Why a link cannot sign in here; the page words each case. */
export type Refusal = TokenRefusal | 'unavailable';

// GET only shows a button. Mail scanners open links in emails; signing in on GET would let them
// use up the token, or sign in on the recipient's behalf.
export async function load({ url, cookies, setHeaders }) {
	setHeaders({ 'cache-control': 'no-store', 'referrer-policy': 'same-origin' });
	const next = safeNext(url.searchParams.get('next'));
	const refuse = (refused: Refusal | null) => ({ accountsEnabled, token: null, email: null, refused, next });
	if (!accountsEnabled) return refuse(null);
	const token = url.searchParams.get('token');
	let check: Awaited<ReturnType<typeof checkLoginToken>>;
	try {
		check = await checkLoginToken(token, currentSignInNonce(cookies));
	} catch (e) {
		logError('[auth] checking a sign-in link failed', e);
		return refuse('unavailable');
	}
	if (typeof check === 'string') return refuse(check);
	return { accountsEnabled, token, email: maskEmail(check.email), refused: null, next };
}

export const actions = {
	default: async ({ request, cookies }) => {
		if (!accountsEnabled) return fail(503, { refused: 'unavailable' as const });
		const form = await request.formData();
		let result: Awaited<ReturnType<typeof consumeLoginToken>>;
		try {
			result = await consumeLoginToken(form.get('token'), currentSignInNonce(cookies));
			// A new sign-in replaces the session this browser had, so the old id stops working.
			if (typeof result !== 'string') await endSession(sessionSecret(cookies).secret);
		} catch (e) {
			logError('[auth] sign-in failed', e);
			return fail(503, { refused: 'unavailable' as const });
		}
		if (typeof result === 'string') return fail(result === 'invalid' ? 400 : 403, { refused: result });
		setSessionCookie(cookies, result.secret);
		clearSignInCookie(cookies);
		redirect(303, safeNext(form.get('next')) ?? '/account');
	}
};
