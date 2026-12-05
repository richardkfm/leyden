// Shared by the data scripts. A failed request or a source that suddenly returns far fewer rows stops the script,
// so it never writes a partial CSV.

export async function getText(url: string, init?: RequestInit): Promise<string> {
	const res = await fetch(url, init);
	if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
	return res.text();
}

export async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
	const text = await getText(url, init);
	try {
		return JSON.parse(text) as T;
	} catch {
		throw new Error(`${url}: not JSON (starts with ${JSON.stringify(text.slice(0, 40))})`);
	}
}

/** Returns the list if it has at least `min` entries; fewer means the source changed its format or failed. */
export function atLeast<T>(what: string, list: T[], min: number): T[] {
	if (list.length < min) throw new Error(`${what}: ${list.length} found, expected at least ${min}`);
	return list;
}
