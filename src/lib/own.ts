/**
 * Looks up a key that came from outside (URL, storage, a file) in a plain record.
 * Only own keys count, so "toString", "constructor" or "__proto__" never find something from Object.prototype.
 */
export function own<T>(record: Record<string, T>, key: string | null | undefined): T | undefined {
	return key != null && Object.hasOwn(record, key) ? record[key] : undefined;
}
