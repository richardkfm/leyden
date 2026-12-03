import { describe, expect, it } from 'vitest';
import { describeError, logRequestError } from './errorlog.ts';

const EMAIL = 'alice.private@example.org';

function drizzleLikeError() {
	const cause = Object.assign(new Error(`duplicate key value violates unique constraint, Key (email)=(${EMAIL})`), {
		name: 'PostgresError',
		code: '23505',
		detail: `Key (email)=(${EMAIL}) already exists.`
	});
	return Object.assign(
		new Error(`Failed query: insert into "users" ("email") values ($1)\nparams: ${EMAIL},{"holdings":[{"amount":12000}]}`, {
			cause
		}),
		{ name: 'DrizzleQueryError', params: [EMAIL] }
	);
}

describe('server error log', () => {
	it('writes the name, the codes and the route id, but no message or parameters', () => {
		const lines: string[] = [];
		logRequestError(drizzleLikeError(), '/account', (l) => lines.push(l));
		expect(lines).toEqual(['[server] error on /account: DrizzleQueryError cause=PostgresError cause.code=23505']);
		expect(lines.join('\n')).not.toContain(EMAIL);
		expect(lines.join('\n')).not.toContain('12000');
	});

	it('ignores name or code fields that are not plain identifiers', () => {
		const e = Object.assign(new Error('x'), { name: `Error for ${EMAIL} `, code: `${EMAIL} ` });
		expect(describeError(e)).toBe('Error');
		expect(describeError(`thrown string with ${EMAIL}`)).toBe('non-error string');
	});

	it('keeps system codes such as ECONNREFUSED', () => {
		expect(describeError(Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:1'), { code: 'ECONNREFUSED' }))).toBe(
			'Error code=ECONNREFUSED'
		);
	});
});
