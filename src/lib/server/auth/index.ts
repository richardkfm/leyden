// Email magic-link sign-in and sessions.
import { randomBytes } from 'node:crypto';
import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import { randomHandle } from '#lib/handle.ts';
import { db, isUniqueViolation } from '#lib/server/db/index.ts';
import { loginTokens, sessions, users } from '#lib/server/db/schema.ts';
import { nodeEnv, sendLoginLink } from './mail.ts';
import { RateLimiter } from './ratelimit.ts';
import {
	LOGIN_TOKEN_TTL_MS,
	SESSION_TTL_MS,
	expiresAt,
	hashSecret,
	isWellFormedSecret,
	newSecret,
	normalizeEmail
} from './token.ts';

/** The signed-in user as pages see it. Nothing else about the account goes into locals. */
export interface SessionUser {
	id: string;
	handle: string;
}

const perEmail = new RateLimiter(5, 15 * 60 * 1000);
const perIp = new RateLimiter(30, 15 * 60 * 1000);

export type RequestResult = 'sent' | 'invalid' | 'limited';

/**
 * The origin for links in emails. Without ORIGIN, the URL comes from the request's Host header,
 * which a stranger could set to their own site and so receive the victim's link; production
 * therefore requires ORIGIN.
 */
export function linkOrigin(url: URL): string | null {
	if (nodeEnv() === 'production' && !process.env['ORIGIN']) return null;
	return url.origin;
}

/**
 * Emails a sign-in link. Returns 'sent' whether or not an account exists, so the reply does not
 * reveal who has one. The token itself is never stored, only its hash.
 */
export async function requestLogin(input: unknown, ip: string, origin: string): Promise<RequestResult> {
	const email = normalizeEmail(input);
	if (!email) return 'invalid';
	// Both limiters count every attempt, so neither can be probed separately.
	const ipOk = perIp.take(ip);
	const emailOk = perEmail.take(email);
	if (!ipOk || !emailOk) return 'limited';

	const d = await db();
	const token = newSecret();
	const now = new Date();
	await d.delete(loginTokens).where(lt(loginTokens.expiresAt, new Date(now.getTime() - 24 * 3600 * 1000)));
	await d.insert(loginTokens).values({ tokenHash: hashSecret(token), email, expiresAt: expiresAt(now, LOGIN_TOKEN_TTL_MS) });
	const link = new URL('/auth/verify', origin);
	link.searchParams.set('token', token);
	try {
		await sendLoginLink(email, link.href);
	} catch (e) {
		// No address or link in the log.
		console.error('[auth] sending a sign-in email failed:', e instanceof Error ? e.message : e);
	}
	return 'sent';
}

/**
 * Consumes a sign-in token (single use, unexpired) and opens a session. Creates the account on the
 * first sign-in, with a random handle. Returns the session secret for the cookie, or null.
 */
export async function consumeLoginToken(token: unknown): Promise<string | null> {
	if (!isWellFormedSecret(token)) return null;
	const d = await db();
	const now = new Date();
	const [row] = await d
		.update(loginTokens)
		.set({ usedAt: now })
		.where(and(eq(loginTokens.tokenHash, hashSecret(token)), isNull(loginTokens.usedAt), gt(loginTokens.expiresAt, now)))
		.returning({ email: loginTokens.email });
	if (!row) return null;

	let user = await d.query.users.findFirst({ where: eq(users.email, row.email), columns: { id: true } });
	for (let attempt = 0; !user && attempt < 5; attempt++) {
		try {
			const [created] = await d
				.insert(users)
				.values({ email: row.email, handle: randomHandle(randomBytes(6)) })
				.onConflictDoNothing({ target: users.email })
				.returning({ id: users.id });
			user = created ?? (await d.query.users.findFirst({ where: eq(users.email, row.email), columns: { id: true } }));
		} catch (e) {
			if (!isUniqueViolation(e)) throw e; // handle taken: try another
		}
	}
	if (!user) return null;

	const secret = newSecret();
	await d.delete(sessions).where(lt(sessions.expiresAt, now));
	await d.insert(sessions).values({ idHash: hashSecret(secret), userId: user.id, expiresAt: expiresAt(now, SESSION_TTL_MS) });
	return secret;
}

export async function sessionUser(secret: string | undefined): Promise<SessionUser | null> {
	if (!isWellFormedSecret(secret)) return null;
	const d = await db();
	const [row] = await d
		.select({ id: users.id, handle: users.handle })
		.from(sessions)
		.innerJoin(users, eq(users.id, sessions.userId))
		.where(and(eq(sessions.idHash, hashSecret(secret)), gt(sessions.expiresAt, new Date())))
		.limit(1);
	return row ?? null;
}

export async function endSession(secret: string | undefined): Promise<void> {
	if (!isWellFormedSecret(secret)) return;
	const d = await db();
	await d.delete(sessions).where(eq(sessions.idHash, hashSecret(secret)));
}
