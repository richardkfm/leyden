const ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;

/** The cell as an ISIN if it has the form of one, else null. The check digit is not tested: see validIsin. */
export function isinOf(cell: string): string | null {
	const s = cell.trim().toUpperCase();
	return ISIN.test(s) ? s : null;
}

/** True for an ISIN whose check digit is right (Luhn over the digits, with letters read as 10 to 35). */
export function validIsin(isin: string): boolean {
	if (!ISIN.test(isin)) return false;
	const digits = [...isin].map((c) => parseInt(c, 36)).join('');
	let sum = 0;
	[...digits].reverse().forEach((d, i) => {
		const n = Number(d) * (i % 2 ? 2 : 1);
		sum += n > 9 ? n - 9 : n;
	});
	return sum % 10 === 0;
}
