import { isRedirect } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';

vi.mock('#lib/server/db/index.ts', () => ({ accountsEnabled: true }));
vi.mock('#lib/server/auth/index.ts', () => ({
	endSession: vi.fn(async () => {
		throw Object.assign(new Error('connect'), { code: 'ECONNREFUSED' });
	})
}));

const { POST } = await import('./+server.ts');

describe('POST /auth/signout', () => {
	it('clears the cookie and redirects even when the database is down', async () => {
		const deleted: string[] = [];
		const cookies = { get: () => 'x'.repeat(43), delete: (name: string) => deleted.push(name) };
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		let thrown: unknown;
		try {
			const request = new Request('http://localhost:4173/auth/signout', { method: 'POST', headers: { referer: 'http://localhost:4173/portfolio' } });
			await POST({ cookies, request, url: new URL(request.url) } as never);
		} catch (e) {
			thrown = e;
		}
		expect(isRedirect(thrown) && thrown.location).toBe('/portfolio?signedout');
		expect(deleted).toEqual(['leyden_session']);
		expect(log).toHaveBeenCalledWith('[auth] ending a session failed: Error code=ECONNREFUSED');
		log.mockRestore();
	});
});
