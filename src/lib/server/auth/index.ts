// Email magic-link sign-in and sessions.
import { randomBytes } from 'node:crypto';
import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import { randomHandle } from '#lib/handle.ts';
import { db, isUniqueViolation } from '#lib/server/db/index.ts';
import { loginTokens, sessions, users } from '#lib/server/db/schema.ts';
import { sendLoginLink } from './mail.ts';
import { CooldownLimiter, RateLimiter } from './ratelimit.ts';
import {
	LOGIN_TOKEN_TTL_MS,
	SESSION_TTL_MS,
	expiresAt,
	hashSecret,
	isWellFormedSecret,
	newSecret,
	normalizeEmail,
	rateLimitKey,
	sameBrowser
} from './token.ts';

/** The signed-in user as pages see it. Nothing else about the account goes into locals. */
export interface SessionUser {
	id: string;
	handle: string;
}

// Per address: one link a minute, ten an hour. Gentle on purpose, as anyone can trigger it for any
// address; the links it lets through still reach the owner, who can use them.
const perEmail = new CooldownLimiter(60 * 1000, 10, 60 * 60 * 1000);
const perIp = new RateLimiter(30, 15 * 60 * 1000);

/** limited-network: too many requests from this client address; limited-recent: a link went to the address
 * less than a minute ago; limited-hour: the address had ten links this hour. */
export type RequestResult = 'sent' | 'invalid' | 'limited-network' | 'limited-recent' | 'limited-hour';

export { linkOrigin } from './mode.ts';

/**
 * Emails a sign-in link. Returns 'sent' whether or not an account exists, so the reply does not
 * reveal who has one. The token itself is never stored, only its hash. Throws when the link could
 * not be stored or sent; it then does not count against the address. `next` (checked with safeNext)
 * goes into the link, so the user returns to the page they started from.
 */
export async function requestLogin(
	input: unknown,
	ip: string,
	origin: string,
	browserNonce: string,
	next: string | null = null
): Promise<RequestResult> {
	const email = normalizeEmail(input);
	if (!email) return 'invalid';
	// The address limiter only sees requests the client-address limiter let through.
	if (!perIp.take(ip)) return 'limited-network';
	const key = rateLimitKey(email);
	const at = Date.now();
	const slot = perEmail.take(key, at);
	if (slot !== 'ok') return slot === 'cooldown' ? 'limited-recent' : 'limited-hour';

	try {
		const d = await db();
		const token = newSecret();
		const now = new Date();
		await d.delete(loginTokens).where(lt(loginTokens.expiresAt, new Date(now.getTime() - 24 * 3600 * 1000)));
		await d.insert(loginTokens).values({
			tokenHash: hashSecret(token),
			email,
			expiresAt: expiresAt(now, LOGIN_TOKEN_TTL_MS),
			browserHash: hashSecret(browserNonce)
		});
		const link = new URL('/auth/verify', origin);
		link.searchParams.set('token', token);
		if (next) link.searchParams.set('next', next);
		await sendLoginLink(email, link.href);
	} catch (e) {
		perEmail.release(key, at);
		throw e;
	}
	return 'sent';
}

export type TokenRefusal = 'invalid' | 'other-browser';

/** An unused, unexpired token; null if there is none. */
async function pendingToken(token: string, now: Date) {
	const d = await db();
	const row = await d.query.loginTokens.findFirst({
		where: and(eq(loginTokens.tokenHash, hashSecret(token)), isNull(loginTokens.usedAt), gt(loginTokens.expiresAt, now)),
		columns: { email: true, browserHash: true }
	});
	return row ?? null;
}

/**
 * Checks a sign-in token without using it, for the confirm page. Returns the address it signs in to only to the
 * browser that asked for the link.
 */
export async function checkLoginToken(token: unknown, browserNonce: string | undefined): Promise<{ email: string } | TokenRefusal> {
	if (!isWellFormedSecret(token)) return 'invalid';
	const row = await pendingToken(token, new Date());
	if (!row) return 'invalid';
	return sameBrowser(row.browserHash, browserNonce) ? { email: row.email } : 'other-browser';
}

/**
 * Consumes a sign-in token (single use, unexpired, and only in the browser that asked for it) and opens a session.
 * Creates the account on the first sign-in, with a random handle. Returns the session secret for the cookie.
 * A link opened in another browser is refused and left unused: whoever sent it cannot sign someone else in to
 * their account, and the owner can still use it where they asked for it.
 */
export async function consumeLoginToken(token: unknown, browserNonce: string | undefined): Promise<{ secret: string } | TokenRefusal> {
	if (!isWellFormedSecret(token)) return 'invalid';
	const now = new Date();
	if (!isWellFormedSecret(browserNonce)) return (await pendingToken(token, now)) ? 'other-browser' : 'invalid';
	const d = await db();
	const [row] = await d
		.update(loginTokens)
		.set({ usedAt: now })
		.where(
			and(
				eq(loginTokens.tokenHash, hashSecret(token)),
				isNull(loginTokens.usedAt),
				gt(loginTokens.expiresAt, now),
				eq(loginTokens.browserHash, hashSecret(browserNonce))
			)
		)
		.returning({ email: loginTokens.email });
	if (!row) return (await pendingToken(token, now)) ? 'other-browser' : 'invalid';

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
	if (!user) return 'invalid';

	const secret = newSecret();
	await d.delete(sessions).where(lt(sessions.expiresAt, now));
	await d.insert(sessions).values({ idHash: hashSecret(secret), userId: user.id, expiresAt: expiresAt(now, SESSION_TTL_MS) });
	return { secret };
}

/** legacy: the secret came under the cookie name from before the __Host- prefix (see sessions.legacyCookie). */
export async function sessionUser(secret: string | undefined, legacy = false): Promise<SessionUser | null> {
	if (!isWellFormedSecret(secret)) return null;
	const d = await db();
	const [row] = await d
		.select({ id: users.id, handle: users.handle })
		.from(sessions)
		.innerJoin(users, eq(users.id, sessions.userId))
		.where(
			and(eq(sessions.idHash, hashSecret(secret)), gt(sessions.expiresAt, new Date()), legacy ? eq(sessions.legacyCookie, true) : undefined)
		)
		.limit(1);
	return row ?? null;
}

export async function endSession(secret: string | undefined): Promise<void> {
	if (!isWellFormedSecret(secret)) return;
	const d = await db();
	await d.delete(sessions).where(eq(sessions.idHash, hashSecret(secret)));
}

/** Ends every session of the user, on all devices. */
export async function endAllSessions(userId: string): Promise<void> {
	const d = await db();
	await d.delete(sessions).where(eq(sessions.userId, userId));
}
