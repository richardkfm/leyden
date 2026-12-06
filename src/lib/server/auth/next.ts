// Where to send the user after signing in or out: back to the page they were on, never to another site.

/**
 * A path on this site, or null. Only "/..." passes: no "//" or "/\" (other hosts to a browser), no backslash,
 * whitespace or control characters (browsers drop or rewrite them, so "/\t/evil.example" would become
 * "//evil.example"), and nothing under /auth, which would loop back into sign-in.
 */
export function safeNext(value: unknown): string | null {
	if (typeof value !== 'string' || value.length > 512) return null;
	if (!/^\/(?![/\\])/.test(value) || /[\\\s\p{Cc}]/u.test(value)) return null;
	const base = 'http://leyden.invalid';
	let url: URL;
	try {
		url = new URL(value, base);
	} catch {
		return null;
	}
	// Checked again after normalising: dot segments collapse, so "/.//evil.example" becomes "//evil.example".
	if (url.origin !== base || url.pathname.startsWith('//') || url.pathname === '/auth' || url.pathname.startsWith('/auth/')) return null;
	if (url.searchParams.has('signedout')) url.searchParams.delete('signedout');
	return url.pathname + url.search + url.hash;
}

/** The page a same-origin Referer names, as a safe path; null for another site or none. */
export function refererPath(referer: string | null, origin: string): string | null {
	if (!referer) return null;
	try {
		const url = new URL(referer);
		return url.origin === origin ? safeNext(url.pathname + url.search) : null;
	} catch {
		return null;
	}
}

// Pages that say what signing out did to the portfolio shown.
const SAY_SIGNED_OUT = new Set(['/account', '/portfolio']);

/** Back to the page signed out from; /account and /portfolio get "?signedout" so they can say what changed. */
export function signOutTarget(from: string | null): string {
	if (!from) return '/';
	const path = from.split(/[?#]/)[0];
	return SAY_SIGNED_OUT.has(path) ? `${path}?signedout` : from;
}
