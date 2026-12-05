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
			await POST({ cookies } as never);
		} catch (e) {
			thrown = e;
		}
		expect(isRedirect(thrown)).toBe(true);
		expect(deleted).toEqual(['leyden_session']);
		expect(log).toHaveBeenCalledWith('[auth] ending a session failed: Error code=ECONNREFUSED');
		log.mockRestore();
	});
});
