// The signed-in user's own saved portfolio. Owner only, same origin only; the user comes from the
// session, never from the request.
import { json } from '@sveltejs/kit';
import { loadPortfolio, savePortfolio } from '#lib/server/account.ts';
import { accountsEnabled } from '#lib/server/db/index.ts';
import { isSameOrigin } from '#lib/server/http.ts';

const MAX_BODY_BYTES = 64 * 1024;
const NO_STORE = { 'cache-control': 'no-store' };

function refuse(status: number, message: string) {
	return json({ error: message }, { status, headers: NO_STORE });
}

function guard(request: Request, url: URL, user: App.Locals['user']) {
	if (!accountsEnabled) return refuse(503, 'Accounts are not set up on this server.');
	if (!isSameOrigin(request, url)) return refuse(403, 'Cross-origin requests are not allowed.');
	if (!user) return refuse(401, 'Sign in first.');
	return null;
}

export async function GET({ request, url, locals }) {
	const no = guard(request, url, locals.user);
	if (no) return no;
	const saved = await loadPortfolio(locals.user!.id);
	return json(
		saved ? { portfolio: saved.portfolio, updatedAt: saved.updatedAt.toISOString() } : { portfolio: null, updatedAt: null },
		{ headers: NO_STORE }
	);
}

export async function PUT({ request, url, locals }) {
	const no = guard(request, url, locals.user);
	if (no) return no;
	if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return refuse(415, 'Send JSON.');
	if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return refuse(413, 'Portfolio too large.');
	const text = await request.text();
	if (Buffer.byteLength(text) > MAX_BODY_BYTES) return refuse(413, 'Portfolio too large.');
	let body: unknown;
	try {
		body = JSON.parse(text);
	} catch {
		return refuse(400, 'Not valid JSON.');
	}
	if (!(await savePortfolio(locals.user!.id, body))) return refuse(400, 'Not a valid portfolio.');
	return json({ ok: true, updatedAt: new Date().toISOString() }, { headers: NO_STORE });
}
