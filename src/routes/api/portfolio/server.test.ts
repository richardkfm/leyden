import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ enabled: true }));

vi.mock('#lib/server/db/index.ts', () => ({
	get accountsEnabled() {
		return state.enabled;
	}
}));
vi.mock('#lib/server/account.ts', () => ({
	loadPortfolio: async () => 'none',
	savePortfolio: async () => ({ updatedAt: new Date('2026-12-01T00:00:00Z') })
}));

const { GET, PUT } = await import('./+server.ts');
const URL_ = new URL('http://x/api/portfolio');

function call(handler: typeof GET, method: string, locals: App.Locals) {
	const request = new Request(URL_, { method, headers: { origin: URL_.origin, 'content-type': 'application/json' }, body: method === 'PUT' ? '{}' : undefined });
	return handler({ request, url: URL_, locals } as never);
}

beforeEach(() => {
	state.enabled = true;
});

describe('/api/portfolio with the database down', () => {
	for (const [method, handler] of [['GET', GET], ['PUT', PUT]] as const) {
		it(`${method} answers 503, not "signed out", when the session cannot be looked up`, async () => {
			const res = await call(handler, method, { user: null, accountUnreachable: true });
			expect(res.status).toBe(503);
		});
	}
});
