// Owner-only account and portfolio operations. Every function takes the signed-in user's id from
// the session, never from the request.
import { and, eq, sql } from 'drizzle-orm';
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

export type StoredPortfolio = { portfolio: Portfolio; updatedAt: Date } | 'none' | 'unreadable';

/** The saved portfolio; 'unreadable' when a row exists that no longer parses, so callers never mistake it for none. */
export async function loadPortfolio(userId: string): Promise<StoredPortfolio> {
	const d = await db();
	const row = await d.query.portfolios.findFirst({ where: eq(portfolios.userId, userId) });
	if (!row) return 'none';
	const portfolio = parsePortfolio(row.data);
	return portfolio ? { portfolio, updatedAt: row.updatedAt } : 'unreadable';
}

/**
 * Stores a portfolio after validating it. `base` is the updatedAt the client last read (null: it read none);
 * when given, the write happens only if the stored version still matches, so an older copy never overwrites a
 * newer one from another tab or device. Without `base` the write is unconditional.
 */
export async function savePortfolio(
	userId: string,
	input: unknown,
	base?: Date | null
): Promise<{ updatedAt: Date } | 'invalid' | 'conflict'> {
	const portfolio = parsePortfolio(input);
	if (!portfolio) return 'invalid';
	const d = await db();
	const now = new Date();
	let written: unknown[];
	if (base === undefined) {
		written = await d
			.insert(portfolios)
			.values({ userId, data: portfolio, updatedAt: now })
			.onConflictDoUpdate({ target: portfolios.userId, set: { data: portfolio, updatedAt: now } })
			.returning({ userId: portfolios.userId });
	} else if (base === null) {
		written = await d.insert(portfolios).values({ userId, data: portfolio, updatedAt: now }).onConflictDoNothing().returning({ userId: portfolios.userId });
	} else {
		written = await d
			.update(portfolios)
			.set({ data: portfolio, updatedAt: now })
			// Postgres keeps microseconds and JavaScript milliseconds, so compare at milliseconds.
			.where(and(eq(portfolios.userId, userId), sql`date_trunc('milliseconds', ${portfolios.updatedAt}) = ${base.toISOString()}::timestamptz`))
			.returning({ userId: portfolios.userId });
	}
	if (written.length === 0) return 'conflict';
	invalidateRanking();
	return { updatedAt: now };
}

export async function deletePortfolio(userId: string): Promise<void> {
	const d = await db();
	await d.delete(portfolios).where(eq(portfolios.userId, userId));
	invalidateRanking();
}
