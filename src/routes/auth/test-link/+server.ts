// Test-only: the last sign-in link sent to an address, for the Playwright specs. Answers 404
// unless the server runs with NODE_ENV=test.
import { error, json } from '@sveltejs/kit';
import { testLinks } from '#lib/server/auth/mail.ts';
import { isTest } from '#lib/server/auth/mode.ts';

export function GET({ url }) {
	if (!isTest()) error(404, 'Not found');
	const link = testLinks.get((url.searchParams.get('email') ?? '').trim().toLowerCase());
	if (!link) error(404, 'No link');
	return json({ link });
}
