import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ deletePortfolio: [] as string[] }));

vi.mock('#lib/server/db/index.ts', () => ({ accountsEnabled: true }));
vi.mock('#lib/server/auth/index.ts', () => ({ endAllSessions: async () => {} }));
vi.mock('#lib/server/account.ts', () => ({
	accountSettings: async () => ({ handle: 'ana', isPublic: true, showMix: false }),
	changeHandle: async (_id: string, h: unknown) => (h === 'taken_name' ? 'taken' : 'ok'),
	deleteAccount: async () => {},
	deletePortfolio: async (id: string) => void calls.deletePortfolio.push(id),
	loadPortfolio: async () => 'none',
	setVisibility: async () => {}
}));

const { actions } = await import('./+page.server.ts');
const locals = { user: { id: 'u1', handle: 'ana' }, accountUnreachable: false };
const post = (fields: Record<string, string>) => {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	return { request: new Request('http://x/account', { method: 'POST', body }), locals } as never;
};

beforeEach(() => {
	calls.deletePortfolio = [];
});

describe('account actions', () => {
	it('a refused name comes back as typed, so the user can correct it', async () => {
		const r = (await actions.handle(post({ handle: 'taken_name' }))) as { status: number; data: { handle: string; handleError: string } };
		expect(r.status).toBe(409);
		expect(r.data).toEqual({ handle: 'taken_name', handleError: 'That name is taken.' });
	});

	it('removing the saved portfolio needs the box ticked', async () => {
		const r = (await actions.forgetPortfolio(post({}))) as { status: number; data: { forgetError: string } };
		expect(r.status).toBe(400);
		expect(r.data.forgetError).toBe('Tick the box to confirm.');
		expect(calls.deletePortfolio).toEqual([]);
	});

	it('removing it says so, and that a public user leaves the ranking', async () => {
		expect(await actions.forgetPortfolio(post({ confirm: 'yes' }))).toEqual({ forgotten: true, wasPublic: true });
		expect(calls.deletePortfolio).toEqual(['u1']);
	});
});
