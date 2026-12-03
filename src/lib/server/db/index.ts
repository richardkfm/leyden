// Database connection. Optional: without DATABASE_URL the app runs without accounts or ranking.
import { resolve } from 'node:path';
import { DATABASE_URL } from '$app/env/private';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import * as schema from './schema.ts';

export type Db = PostgresJsDatabase<typeof schema>;

let client: Db | null = null;
let pool: postgres.Sql | null = null;
let migrated: Promise<void> | null = null;

/** True when this server has a database, so accounts and the ranking exist. */
export const accountsEnabled = Boolean(DATABASE_URL);

function connect(): Db {
	if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');
	if (!client) {
		pool = postgres(DATABASE_URL, { max: 10, idle_timeout: 60, onnotice: () => {} });
		client = drizzle(pool, { schema });
		// adapter-node emits this on SIGTERM/SIGINT; open connections would otherwise keep the process alive.
		(process as NodeJS.EventEmitter).once('sveltekit:shutdown', () => void pool?.end({ timeout: 5 }));
	}
	return client;
}

/**
 * Applies the migrations in drizzle/ once per process. A failure (database not up yet) is not
 * cached, so the next request tries again.
 */
export function ensureMigrated(): Promise<void> {
	migrated ??= migrate(connect(), { migrationsFolder: resolve(process.cwd(), 'drizzle') }).catch((e: unknown) => {
		migrated = null;
		throw e;
	});
	return migrated;
}

/** Postgres error 23505; drizzle wraps driver errors, so look at the cause too. */
export function isUniqueViolation(e: unknown): boolean {
	const err = e as { code?: string; cause?: { code?: string } } | null;
	return err?.code === '23505' || err?.cause?.code === '23505';
}

/** The migrated database. Throws when accounts are not enabled; check accountsEnabled first. */
export async function db(): Promise<Db> {
	await ensureMigrated();
	return connect();
}
