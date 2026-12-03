// Owner-only account and portfolio operations. Every function takes the signed-in user's id from
// the session, never from the request.
import { eq } from 'drizzle-orm';
import { normalizeHandle } from '#lib/handle.ts';
import { parsePortfolio, type Portfolio } from '#lib/portfolio.ts';
import { db, isUniqueViolation } from '#lib/server/db/index.ts';
import { loginTokens, portfolios, users } from '#lib/server/db/schema.ts';
import { invalidateRanking } from '#lib/server/ranking.ts';

export interface AccountSettings {
	handle: string;
	isPublic: boolean;
	showMix: boolean;
}

export async function accountSettings(userId: string): Promise<AccountSettings | null> {
	const d = await db();
	const row = await d.query.users.findFirst({
		where: eq(users.id, userId),
		columns: { handle: true, isPublic: true, showMix: true }
	});
	return row ?? null;
}

export type HandleResult = 'ok' | 'invalid' | 'taken';

export async function changeHandle(userId: string, input: unknown): Promise<HandleResult> {
	const handle = normalizeHandle(input);
	if (!handle) return 'invalid';
	const d = await db();
	// Saying "taken" shows that the handle exists even if its owner is private; handles must be unique.
	const other = await d.query.users.findFirst({ where: eq(users.handle, handle), columns: { id: true } });
	if (other && other.id !== userId) return 'taken';
	try {
		await d.update(users).set({ handle }).where(eq(users.id, userId));
		invalidateRanking();
	} catch (e) {
		if (isUniqueViolation(e)) return 'taken';
		throw e;
	}
	return 'ok';
}

export async function setVisibility(userId: string, v: { isPublic?: boolean; showMix?: boolean }): Promise<void> {
	const d = await db();
	await d.update(users).set(v).where(eq(users.id, userId));
	invalidateRanking();
}

/** Deletes the account, its sessions, its saved portfolio and any pending sign-in links. */
export async function deleteAccount(userId: string): Promise<void> {
	const d = await db();
	await d.transaction(async (tx) => {
		const [u] = await tx.delete(users).where(eq(users.id, userId)).returning({ email: users.email });
		if (u) await tx.delete(loginTokens).where(eq(loginTokens.email, u.email));
	});
	invalidateRanking();
}

export async function loadPortfolio(userId: string): Promise<{ portfolio: Portfolio; updatedAt: Date } | null> {
	const d = await db();
	const row = await d.query.portfolios.findFirst({ where: eq(portfolios.userId, userId) });
	const portfolio = row ? parsePortfolio(row.data) : null;
	return row && portfolio ? { portfolio, updatedAt: row.updatedAt } : null;
}

/** Stores a portfolio after validating it. Returns false if it is not a valid portfolio. */
export async function savePortfolio(userId: string, input: unknown): Promise<boolean> {
	const portfolio = parsePortfolio(input);
	if (!portfolio) return false;
	const d = await db();
	const now = new Date();
	await d
		.insert(portfolios)
		.values({ userId, data: portfolio, updatedAt: now })
		.onConflictDoUpdate({ target: portfolios.userId, set: { data: portfolio, updatedAt: now } });
	invalidateRanking();
	return true;
}

export async function deletePortfolio(userId: string): Promise<void> {
	const d = await db();
	await d.delete(portfolios).where(eq(portfolios.userId, userId));
	invalidateRanking();
}
