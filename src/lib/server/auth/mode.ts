// Safety relaxations (links from the Host header, links in the log, cookies without Secure) apply
// only when the server is clearly not production: the Vite dev server, or NODE_ENV=test. A built
// server started any other way, with or without NODE_ENV, gets the strict behaviour.

type Env = Record<string, string | undefined>;

/** Read at runtime on purpose, so a build does not freeze NODE_ENV. */
export function isDevOrTest(env: Env = process.env, viteDev: boolean = import.meta.env.DEV): boolean {
	return viteDev || env['NODE_ENV'] === 'test';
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
