// Accounts, sign-in and saved portfolios. Tokens and session ids are stored only as SHA-256 hashes.
import { sql } from 'drizzle-orm';
import { boolean, check, index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const users = pgTable(
	'users',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		/** Always lower-cased before it is stored. Never shown to anyone. */
		email: text('email').notNull().unique(),
		handle: text('handle').notNull().unique(),
		isPublic: boolean('is_public').notNull().default(false),
		showMix: boolean('show_mix').notNull().default(false),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		check('users_email_lower', sql`${t.email} = lower(${t.email})`),
		check('users_handle_format', sql`${t.handle} ~ '^[a-z0-9_]{3,24}$'`)
	]
);

export const loginTokens = pgTable(
	'login_tokens',
	{
		tokenHash: text('token_hash').primaryKey(),
		email: text('email').notNull(),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		usedAt: timestamp('used_at', { withTimezone: true }),
		/** Hash of the nonce cookie of the browser that asked for the link; only that browser can use it. */
		browserHash: text('browser_hash')
	},
	(t) => [index('login_tokens_email_idx').on(t.email)]
);

export const sessions = pgTable(
	'sessions',
	{
		idHash: text('id_hash').primaryKey(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		/**
		 * Issued before the session cookie had the __Host- prefix. Only such a session is still accepted under the
		 * old cookie name (and then moved to the new one): a session issued since cannot be planted under it.
		 */
		legacyCookie: boolean('legacy_cookie').notNull().default(false)
	},
	(t) => [index('sessions_user_idx').on(t.userId)]
);

export const portfolios = pgTable('portfolios', {
	userId: uuid('user_id')
		.primaryKey()
		.references(() => users.id, { onDelete: 'cascade' }),
	/** Validated with parsePortfolio on every write and every read. */
	data: jsonb('data').notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export type User = typeof users.$inferSelect;
