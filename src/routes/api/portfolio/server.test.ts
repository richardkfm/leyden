import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
	enabled: true,
	loaded: 'none' as unknown,
	saved: [] as { id: string; body: unknown; base: Date | null | undefined }[],
	saveResult: 'ok' as 'ok' | 'invalid' | 'conflict'
}));

vi.mock('#lib/server/db/index.ts', () => ({
	get accountsEnabled() {
		return state.enabled;
	}
}));
vi.mock('#lib/server/account.ts', () => ({
	loadPortfolio: async () => state.loaded,
	savePortfolio: async (id: string, body: unknown, base: Date | null | undefined) => {
		if (state.saveResult !== 'ok') return state.saveResult;
		state.saved.push({ id, body, base });
		return { updatedAt: new Date('2026-12-01T00:00:00Z') };
	}
}));

const { GET, PUT } = await import('./+server.ts');
const url = new URL('http://x/api/portfolio');
const signedIn: App.Locals = { user: { id: 'u1', handle: 'ana' }, accountUnreachable: false };

function get(locals: App.Locals = signedIn, headers: Record<string, string> = {}) {
	return GET({ request: new Request(url, { headers }), url, locals } as never);
}

function put(body: string, headers: Record<string, string> = {}, locals: App.Locals = signedIn) {
	const request = new Request(url, {
		method: 'PUT',
		headers: { origin: url.origin, 'content-type': 'application/json', ...headers },
		body
	});
	return PUT({ request, url, locals } as never);
}

const error = async (res: Response) => ((await res.json()) as { error: string }).error;

beforeEach(() => {
	state.enabled = true;
	state.loaded = 'none';
	state.saved = [];
	state.saveResult = 'ok';
});

describe('/api/portfolio guards, in order', () => {
	it('without accounts: 503 before anything else, even cross-origin and signed out', async () => {
		state.enabled = false;
		const res = await put('{}', { origin: 'http://evil.example' }, { user: null, accountUnreachable: false });
		expect(res.status).toBe(503);
		expect(await error(res)).toBe('Accounts are not set up on this server.');
		expect((await get({ user: null, accountUnreachable: false })).status).toBe(503);
	});

	it('cross-origin: 403 before the session is looked at', async () => {
		expect((await put('{}', { origin: 'http://evil.example' })).status).toBe(403);
		expect((await put('{}', { origin: 'http://evil.example' }, { user: null, accountUnreachable: true })).status).toBe(403);
		expect((await get(signedIn, { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
	});

	it('a write without Origin is refused', async () => {
		const request = new Request(url, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{}' });
		expect((await PUT({ request, url, locals: signedIn } as never)).status).toBe(403);
	});

	it('database down: 503 "could not reach", not 401, for GET and PUT', async () => {
		const down = { user: null, accountUnreachable: true };
		for (const res of [await get(down), await put('{}', {}, down)]) {
			expect(res.status).toBe(503);
			expect(await error(res)).toBe('Could not reach your account. Try again in a few minutes.');
		}
	});

	it('signed out: 401 for GET and PUT', async () => {
		const out = { user: null, accountUnreachable: false };
		expect((await get(out)).status).toBe(401);
		expect((await put('{}', {}, out)).status).toBe(401);
		expect(state.saved).toEqual([]);
	});
});

describe('GET /api/portfolio', () => {
	it('nothing saved: an explicit null, never cached', async () => {
		const res = await get();
		expect(res.status).toBe(200);
		expect(res.headers.get('cache-control')).toBe('no-store');
		expect(await res.json()).toEqual({ portfolio: null, updatedAt: null });
	});

	it('a saved portfolio with its version', async () => {
		const portfolio = { v: 2, currency: 'EUR', holdings: [], targets: null };
		state.loaded = { portfolio, updatedAt: new Date('2026-11-30T10:00:00Z') };
		expect(await (await get()).json()).toEqual({ portfolio, updatedAt: '2026-11-30T10:00:00.000Z' });
	});

	it('a saved portfolio that cannot be read: 409, never "none"', async () => {
		state.loaded = 'unreadable';
		expect((await get()).status).toBe(409);
	});
});

describe('PUT /api/portfolio', () => {
	it('not JSON: 415', async () => {
		expect((await put('{}', { 'content-type': 'text/plain' })).status).toBe(415);
	});

	it('over 64 KiB: 413, by the declared length and by the body itself', async () => {
		expect((await put('{}', { 'content-length': String(64 * 1024 + 1) })).status).toBe(413);
		expect((await put(JSON.stringify({ pad: 'x'.repeat(64 * 1024) }))).status).toBe(413);
		expect(state.saved).toEqual([]);
	});

	it('malformed JSON, a bad base header or an invalid portfolio: 400', async () => {
		expect(await error(await put('{'))).toBe('Not valid JSON.');
		expect(await error(await put('{}', { 'x-portfolio-base': 'yesterday' }))).toBe('Bad x-portfolio-base.');
		state.saveResult = 'invalid';
		const res = await put('{}');
		expect(res.status).toBe(400);
		expect(await error(res)).toBe('Not a valid portfolio.');
	});

	it('changed elsewhere since the base: 409', async () => {
		state.saveResult = 'conflict';
		expect((await put('{}', { 'x-portfolio-base': '2026-11-30T10:00:00.000Z' })).status).toBe(409);
	});

	it('saves for the session user only, with the base the client read', async () => {
		const res = await put('{"v":2}', { 'x-portfolio-base': 'none' });
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true, updatedAt: '2026-12-01T00:00:00.000Z' });
		await put('{"v":2}', { 'x-portfolio-base': '2026-11-30T10:00:00.000Z' });
		await put('{"v":2}');
		expect(state.saved).toEqual([
			{ id: 'u1', body: { v: 2 }, base: null },
			{ id: 'u1', body: { v: 2 }, base: new Date('2026-11-30T10:00:00.000Z') },
			{ id: 'u1', body: { v: 2 }, base: undefined }
		]);
	});
});
