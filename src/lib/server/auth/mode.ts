// Safety relaxations (links from the Host header, links in the log, cookies without Secure) apply
// only when the server is clearly not production: the Vite dev server, or NODE_ENV=test. A built
// server started any other way, with or without NODE_ENV, gets the strict behaviour.

type Env = Record<string, string | undefined>;

/** NODE_ENV=test, read at runtime on purpose, so a build does not freeze it. */
export function isTest(env: Env = process.env): boolean {
	return env['NODE_ENV'] === 'test';
}

export function isDevOrTest(env: Env = process.env, viteDev: boolean = import.meta.env.DEV): boolean {
	return viteDev || isTest(env);
}

/**
 * The origin for links in emails. It comes from ORIGIN. The request URL is only a fallback in dev
 * or test: it follows the Host header, which a stranger could set to their own site and so receive
 * the victim's link. Null means sign-in links cannot be sent.
 */
export function linkOrigin(url: URL, env: Env = process.env, viteDev: boolean = import.meta.env.DEV): string | null {
	const configured = env['ORIGIN'];
	if (configured) {
		try {
			return new URL(configured).origin;
		} catch {
			return null;
		}
	}
	return isDevOrTest(env, viteDev) ? url.origin : null;
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

function parse(value: string): URL | null {
	try {
		return new URL(value);
	} catch {
		return null;
	}
}

/**
 * True when ORIGIN is a loopback address (the compose default) but a request came in under another
 * host name or port: the site is served elsewhere while sign-in links and CSRF checks still use ORIGIN.
 */
export function localOriginServedElsewhere(origin: string | undefined, hostHeader: string | null): boolean {
	if (!origin || !hostHeader) return false;
	const configured = parse(origin);
	if (!configured || !LOOPBACK.has(configured.hostname)) return false;
	// Parsed with ORIGIN's scheme, so a default port reads the same with or without it.
	const requested = parse(`${configured.protocol}//${hostHeader}`);
	return requested !== null && (!LOOPBACK.has(requested.hostname) || requested.port !== configured.port);
}

/**
 * True when a production server's ORIGIN is plain http on a host other than loopback. Its sign-in and session
 * cookies are Secure with the __Host- prefix (cookie.ts), which browsers drop there, so sign-in cannot work.
 */
export function insecureOrigin(origin: string | undefined, env: Env = process.env, viteDev: boolean = import.meta.env.DEV): boolean {
	if (!origin || isDevOrTest(env, viteDev)) return false;
	const configured = parse(origin);
	return configured !== null && configured.protocol === 'http:' && !LOOPBACK.has(configured.hostname);
}
