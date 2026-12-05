import { fail, redirect } from '@sveltejs/kit';
import {
	accountSettings,
	changeHandle,
	deleteAccount,
	deletePortfolio,
	loadPortfolio,
	setVisibility
} from '#lib/server/account.ts';
import { clearSessionCookie } from '#lib/server/auth/cookie.ts';
import { endAllSessions } from '#lib/server/auth/index.ts';
import { refererPath, safeNext } from '#lib/server/auth/next.ts';
import { accountsEnabled } from '#lib/server/db/index.ts';

export async function load({ locals, url, request, setHeaders }) {
	setHeaders({ 'cache-control': 'no-store' });
	if (!accountsEnabled) return { enabled: false, account: null, deleted: false, unreachable: false, signedOut: null, next: null };
	const deleted = url.searchParams.has('deleted');
	const signedOut = url.searchParams.get('signedout') === 'all' ? 'all' : url.searchParams.has('signedout') ? 'here' : null;
	// After signing in, back to the page the user came from (an explicit ?next= wins), else this page.
	const from = safeNext(url.searchParams.get('next')) ?? refererPath(request.headers.get('referer'), url.origin);
	const next = from?.split(/[?#]/)[0] === '/account' ? null : from;
	const unreachable = locals.accountUnreachable;
	const user = locals.user;
	const settings = user ? await accountSettings(user.id) : null;
	if (!user || !settings) return { enabled: true, account: null, deleted, unreachable, signedOut, next };
	const saved = await loadPortfolio(user.id);
	return {
		enabled: true,
		deleted,
		unreachable,
		signedOut: null,
		next: null,
		account: {
			...settings,
			saved: typeof saved === 'object' ? { holdings: saved.portfolio.holdings.length, updatedAt: saved.updatedAt.toISOString() } : null,
			unreadable: saved === 'unreadable'
		}
	};
}

/** One shape for every action result, so the page can read any field. */
interface Msg {
	handleError?: string;
	/** The name as typed, shown again after an error. */
	handle?: string;
	handleSaved?: boolean;
	visibilityError?: string;
	deleteError?: string;
	forgetError?: string;
	forgotten?: boolean;
	wasPublic?: boolean;
}
const msg = (m: Msg): Msg => m;

function signedIn(locals: App.Locals) {
	if (!accountsEnabled) return null;
	return locals.user;
}

export const actions = {
	handle: async ({ request, locals }) => {
		const user = signedIn(locals);
		if (!user) return fail(401, msg({ handleError: 'Sign in first.' }));
		const input = (await request.formData()).get('handle');
		const handle = String(input ?? '').slice(0, 64);
		const result = await changeHandle(user.id, input);
		if (result === 'invalid') return fail(400, msg({ handle, handleError: 'Use 3 to 24 lower-case letters, digits or underscores.' }));
		if (result === 'taken') return fail(409, msg({ handle, handleError: 'That name is taken.' }));
		return msg({ handleSaved: true });
	},
	visibility: async ({ request, locals }) => {
		const user = signedIn(locals);
		if (!user) return fail(401, msg({ visibilityError: 'Sign in first.' }));
		const v = (await request.formData()).get('public');
		if (v !== '0' && v !== '1') return fail(400, msg({ visibilityError: 'Choose Private or Public.' }));
		await setVisibility(user.id, { isPublic: v === '1' });
		return msg({});
	},
	mix: async ({ request, locals }) => {
		const user = signedIn(locals);
		if (!user) return fail(401, msg({ visibilityError: 'Sign in first.' }));
		await setVisibility(user.id, { showMix: (await request.formData()).get('show_mix') === 'on' });
		return msg({});
	},
	forgetPortfolio: async ({ request, locals }) => {
		const user = signedIn(locals);
		if (!user) return fail(401, msg({ forgetError: 'Sign in first.' }));
		if ((await request.formData()).get('confirm') !== 'yes') return fail(400, msg({ forgetError: 'Tick the box to confirm.' }));
		const wasPublic = (await accountSettings(user.id))?.isPublic ?? false;
		await deletePortfolio(user.id);
		return msg({ forgotten: true, wasPublic });
	},
	signOutEverywhere: async ({ locals, cookies }) => {
		const user = signedIn(locals);
		if (!user) return fail(401, msg({}));
		await endAllSessions(user.id);
		clearSessionCookie(cookies);
		redirect(303, '/account?signedout=all');
	},
	delete: async ({ request, locals, cookies }) => {
		const user = signedIn(locals);
		if (!user) return fail(401, msg({ deleteError: 'Sign in first.' }));
		if ((await request.formData()).get('confirm') !== 'yes') return fail(400, msg({ deleteError: 'Tick the box to confirm.' }));
		await deleteAccount(user.id);
		clearSessionCookie(cookies);
		redirect(303, '/account?deleted');
	}
};
