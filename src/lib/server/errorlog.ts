// Server error logging without personal data. Error messages from the database driver carry the
// query and its parameters (email addresses, portfolios), so only the error's class, its Postgres
// or system code and the route id are ever written: never a message, a stack or parameters.

const IDENT = /^[A-Za-z0-9_.-]{1,64}$/;

function ident(v: unknown): string | null {
	return typeof v === 'string' && IDENT.test(v) ? v : null;
}

/** "Name code=… cause=Name cause.code=…", built only from short identifier-like fields. */
export function describeError(e: unknown): string {
	if (!(e instanceof Error)) return `non-error ${typeof e}`;
	const { code, cause } = e as Error & { code?: unknown; cause?: unknown };
	const parts = [ident(e.name) ?? 'Error'];
	if (ident(code)) parts.push(`code=${code as string}`);
	if (cause && typeof cause === 'object') {
		const c = cause as { name?: unknown; code?: unknown };
		if (ident(c.name)) parts.push(`cause=${c.name as string}`);
		if (ident(c.code)) parts.push(`cause.code=${c.code as string}`);
	}
	return parts.join(' ');
}

export function logError(context: string, e: unknown, log: (line: string) => void = console.error): void {
	log(`${context}: ${describeError(e)}`);
}

/** Route ids come from the app's own route tree, never from the request. */
export function logRequestError(e: unknown, routeId: string | null, log: (line: string) => void = console.error): void {
	logError(`[server] error on ${routeId ?? 'an unmatched route'}`, e, log);
}
