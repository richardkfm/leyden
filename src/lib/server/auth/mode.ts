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

function hostname(value: string): string | null {
	try {
		return new URL(value).hostname;
	} catch {
		return null;
	}
}

/**
 * True when ORIGIN is a loopback address (the compose default) but a request came in under another
 * host name: the site is served elsewhere while sign-in links still point at localhost.
 */
export function localOriginServedElsewhere(origin: string | undefined, hostHeader: string | null): boolean {
	if (!origin || !hostHeader) return false;
	const configured = hostname(origin);
	const requested = hostname(`http://${hostHeader}`);
	return configured !== null && requested !== null && LOOPBACK.has(configured) && !LOOPBACK.has(requested);
}
