// The signed-in user's own saved portfolio. Owner only, same origin only; the user comes from the
// session, never from the request.
import { json } from '@sveltejs/kit';
import { loadPortfolio, savePortfolio } from '#lib/server/account.ts';
import { accountsEnabled } from '#lib/server/db/index.ts';
import { isSameOrigin, NO_STORE, refuse } from '#lib/server/http.ts';
import { ACCOUNT_UNREACHABLE, NOT_SET_UP } from '#lib/site.ts';

const MAX_BODY_BYTES = 64 * 1024;

function guard(request: Request, url: URL, locals: App.Locals) {
	if (!accountsEnabled) return refuse(503, NOT_SET_UP);
	if (!isSameOrigin(request, url)) return refuse(403, 'Cross-origin requests are not allowed.');
	// Not "signed out": the session cookie is kept, and the client keeps the change to send once the database is back.
	if (locals.accountUnreachable) return refuse(503, ACCOUNT_UNREACHABLE);
	if (!locals.user) return refuse(401, 'Sign in first.');
	return null;
}

export async function GET({ request, url, locals }) {
	const no = guard(request, url, locals);
	if (no) return no;
	const saved = await loadPortfolio(locals.user!.id);
	// Never answer "none" for a row that exists: the client would then overwrite it.
	if (saved === 'unreadable') return refuse(409, 'The saved portfolio could not be read.');
	return json(
		saved === 'none' ? { portfolio: null, updatedAt: null } : { portfolio: saved.portfolio, updatedAt: saved.updatedAt.toISOString() },
		{ headers: NO_STORE }
	);
}

export async function PUT({ request, url, locals }) {
	const no = guard(request, url, locals);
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
	// The version the client based this save on: an ISO time, or "none" if it read no saved portfolio.
	const header = request.headers.get('x-portfolio-base');
	let base: Date | null | undefined;
	if (header === 'none') base = null;
	else if (header !== null) {
		base = new Date(header);
		if (Number.isNaN(base.getTime())) return refuse(400, 'Bad x-portfolio-base.');
	}
	const res = await savePortfolio(locals.user!.id, body, base);
	if (res === 'invalid') return refuse(400, 'Not a valid portfolio.');
	if (res === 'conflict') return refuse(409, 'The saved portfolio changed elsewhere.');
	return json({ ok: true, updatedAt: res.updatedAt.toISOString() }, { headers: NO_STORE });
}
