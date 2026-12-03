import { fail } from '@sveltejs/kit';
import { linkOrigin, requestLogin } from '#lib/server/auth/index.ts';
import { accountsEnabled } from '#lib/server/db/index.ts';
import { logError } from '#lib/server/errorlog.ts';

export function load({ locals }) {
	return { accountsEnabled, signedIn: Boolean(locals.user) };
}

export const actions = {
	default: async ({ request, url, getClientAddress }) => {
		if (!accountsEnabled) return fail(503, { error: 'Accounts are not set up on this server.' });
		const origin = linkOrigin(url);
		if (!origin) {
			console.error('[auth] set ORIGIN (e.g. https://leyden.example.org) to send sign-in links.');
			return fail(503, { error: 'Sign-in is not configured on this server yet.' });
		}
		const form = await request.formData();
		let result;
		try {
			result = await requestLogin(form.get('email'), getClientAddress(), origin);
		} catch (e) {
			logError('[auth] sign-in request failed', e);
			return fail(503, { error: 'Sign-in is unavailable right now. Try again in a few minutes.' });
		}
		if (result === 'invalid') return fail(400, { error: 'Enter a valid email address.' });
		if (result === 'limited') return fail(429, { error: 'Too many sign-in requests. Wait a minute and try again; one address gets at most 10 links an hour.' });
		return { sent: true };
	}
};
