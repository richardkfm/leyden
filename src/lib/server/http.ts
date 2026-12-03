/**
 * True when a request comes from this site's own pages. Browsers send Origin on every non-GET
 * fetch and Sec-Fetch-Site on all of them; a write without Origin is refused.
 */
export function isSameOrigin(request: Request, url: URL): boolean {
	const site = request.headers.get('sec-fetch-site');
	if (site && site !== 'same-origin' && site !== 'none') return false;
	const origin = request.headers.get('origin');
	if (origin) return origin === url.origin;
	return request.method === 'GET' || request.method === 'HEAD';
}
