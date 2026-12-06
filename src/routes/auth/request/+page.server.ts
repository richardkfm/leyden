import { fail } from '@sveltejs/kit';
import { linkOrigin, requestLogin, type RequestResult } from '#lib/server/auth/index.ts';
import { signInNonce } from '#lib/server/auth/cookie.ts';
import { refererPath, safeNext } from '#lib/server/auth/next.ts';
import { accountsEnabled } from '#lib/server/db/index.ts';
import { logError } from '#lib/server/errorlog.ts';
import { NOT_SET_UP } from '#lib/site.ts';

export function load({ url, request }) {
	return { accountsEnabled, next: safeNext(url.searchParams.get('next')) ?? refererPath(request.headers.get('referer'), url.origin) };
}

const REFUSED: Record<Exclude<RequestResult, 'sent'>, [number, string]> = {
	invalid: [400, 'Enter a valid email address.'],
	'limited-network': [429, 'Too many sign-in requests from this network. Try again in 15 minutes.'],
	'limited-recent': [
		429,
		'A link was sent to this address less than a minute ago: check your inbox and spam folder. It works only in the browser you asked from. For a link that works in this browser, ask again in a minute.'
	],
	'limited-hour': [429, 'This address has had 10 sign-in links in the last hour. Try again later.']
};

export const actions = {
	default: async ({ request, url, cookies, getClientAddress }) => {
		const form = await request.formData();
		// Echoed back into the field, so an error never costs the user what they typed.
		const email = String(form.get('email') ?? '').slice(0, 254);
		const next = safeNext(form.get('next'));
		if (!accountsEnabled) return fail(503, { email, next, error: NOT_SET_UP });
		const origin = linkOrigin(url);
		if (!origin) {
			console.error('[auth] set ORIGIN (e.g. https://leyden.example.org) to send sign-in links.');
			return fail(503, { email, next, error: 'Sign-in is not configured on this server yet.' });
		}
		let result;
		try {
			result = await requestLogin(email, getClientAddress(), origin, signInNonce(cookies), next);
		} catch (e) {
			logError('[auth] sign-in request failed', e);
			return fail(503, { email, next, error: 'Sign-in is unavailable right now. Try again in a few minutes.' });
		}
		if (result !== 'sent') {
			const [status, error] = REFUSED[result];
			return fail(status, { email, next, error });
		}
		return { sent: true, email: email.trim(), next };
	}
};
