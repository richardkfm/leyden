/** True for a well-formed ISIN: two letters, nine letters or digits and a correct check digit (ISO 6166). */
export function isIsin(s: string): boolean {
	if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(s)) return false;
	// Letters become 10 to 35, then the Luhn sum over all digits.
	const digits = [...s].map((c) => parseInt(c, 36)).join('');
	let sum = 0;
	for (let i = 0; i < digits.length; i++) {
		const d = Number(digits[digits.length - 1 - i]) * (i % 2 ? 2 : 1);
		sum += d > 9 ? d - 9 : d;
	}
	return sum % 10 === 0;
}
