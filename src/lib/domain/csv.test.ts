import { describe, expect, it } from 'vitest';
import { parseCsv, parseCsvObjects, toCsv } from './csv.ts';

describe('parseCsv', () => {
	it('keeps empty fields and skips blank lines', () => {
		expect(parseCsv('a,,c\n\n1,2,\n')).toEqual([['a', '', 'c'], ['1', '2', '']]);
	});
	it('keeps CRLF inside quoted fields', () => {
		expect(parseCsv('"x\r\ny",z')).toEqual([['x\r\ny', 'z']]);
	});
	it('returns nothing for empty input', () => {
		expect(parseCsv('')).toEqual([]);
	});
	it('handles CRLF and a missing final newline', () => {
		expect(parseCsv('a,b\r\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
	});
	it('round-trips quoted fields through toCsv', () => {
		const rows = [['a', 'b,c', 'say "hi"', 'x\ny']];
		expect(parseCsv(toCsv(['h1', 'h2', 'h3', 'h4'], rows)).slice(1)).toEqual(rows);
	});
});

describe('parseCsvObjects', () => {
	it('maps rows by header and fills short rows with empty strings', () => {
		expect(parseCsvObjects('a,b\n1\n')).toEqual([{ a: '1', b: '' }]);
	});
	it('returns nothing for a header-only or empty file', () => {
		expect(parseCsvObjects('a,b\n')).toEqual([]);
		expect(parseCsvObjects('')).toEqual([]);
	});
});

describe('toCsv', () => {
	it('quotes only cells that need it', () => {
		expect(toCsv(['a', 'b'], [[1, 'x,y']])).toBe('a,b\n1,"x,y"\n');
	});
});
