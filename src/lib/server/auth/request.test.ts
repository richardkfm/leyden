import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ dbUp: true, sendFails: false, sent: [] as string[] }));

vi.mock('#lib/server/db/index.ts', () => ({
	isUniqueViolation: () => false,
	db: async () => {
		if (!state.dbUp) throw Object.assign(new Error('down'), { code: 'ECONNREFUSED' });
		const chain = { where: async () => [], values: async () => [] };
		return { delete: () => chain, insert: () => chain };
	}
}));
vi.mock('./mail.ts', () => ({
	sendLoginLink: async (email: string) => {
		if (state.sendFails) throw new Error('smtp');
		state.sent.push(email);
	}
}));

const { requestLogin } = await import('./index.ts');
const ORIGIN = 'http://localhost:4173';
const NONCE = 'n'.repeat(43);
let ip = 0;
const nextIp = () => `10.0.0.${++ip}`;

beforeEach(() => {
	state.dbUp = true;
	state.sendFails = false;
	state.sent = [];
});

describe('requestLogin and the per-address limit', () => {
	it('a request the database refused does not count: the retry is sent', async () => {
		state.dbUp = false;
		await expect(requestLogin('db.down@example.org', nextIp(), ORIGIN, NONCE)).rejects.toThrow();
		state.dbUp = true;
		expect(await requestLogin('db.down@example.org', nextIp(), ORIGIN, NONCE)).toBe('sent');
	});

	it('a link the mail server refused does not count either', async () => {
		state.sendFails = true;
		await expect(requestLogin('smtp.down@example.org', nextIp(), ORIGIN, NONCE)).rejects.toThrow();
		state.sendFails = false;
		expect(await requestLogin('smtp.down@example.org', nextIp(), ORIGIN, NONCE)).toBe('sent');
	});

	it('a sent link starts the cooldown, for every +tag and case of the address', async () => {
		expect(await requestLogin('carol@example.org', nextIp(), ORIGIN, NONCE)).toBe('sent');
		expect(await requestLogin('carol@example.org', nextIp(), ORIGIN, NONCE)).toBe('limited-recent');
		expect(await requestLogin('Carol+2@Example.org', nextIp(), ORIGIN, NONCE)).toBe('limited-recent');
		expect(state.sent).toEqual(['carol@example.org']);
	});

	it('the per-network limit is reported apart from the per-address one', async () => {
		const shared = nextIp();
		for (let i = 0; i < 30; i++) await requestLogin(`n${i}@example.org`, shared, ORIGIN, NONCE);
		expect(await requestLogin('fresh@example.org', shared, ORIGIN, NONCE)).toBe('limited-network');
	});
});
