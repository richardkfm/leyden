// WCAG contrast ratio between two colours, given as "#rrggbb" or [r, g, b]; shared by unit tests.
const rgb = (c: string | readonly number[]) => (typeof c === 'string' ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : c);
const lum = (c: string | readonly number[]) => {
	const [r, g, b] = rgb(c).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a: string | readonly number[], b: string | readonly number[]): number {
	const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
	return (x + 0.05) / (y + 0.05);
}
