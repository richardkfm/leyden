// Public names. Shared by the account form (browser) and the server.
export const HANDLE_PATTERN = '^[a-z0-9_]{3,24}$';
const HANDLE_RE = new RegExp(HANDLE_PATTERN);

/** Lower-cases and trims input, then returns it if it is a valid handle, else null. */
export function normalizeHandle(input: unknown): string | null {
	if (typeof input !== 'string') return null;
	const h = input.trim().toLowerCase();
	return HANDLE_RE.test(h) ? h : null;
}

/** True for a handle randomHandle could have made, i.e. one the user has not chosen. */
export function isRandomHandle(handle: string): boolean {
	return /^member_[a-z0-9]{6}$/.test(handle);
}

/** A random handle such as "member_k3x9q2", given random bytes (at least 6). */
export function randomHandle(bytes: Uint8Array): string {
	const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
	let s = '';
	for (let i = 0; i < 6; i++) s += alphabet[bytes[i] % alphabet.length];
	return `member_${s}`;
}
