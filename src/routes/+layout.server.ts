import { accountsEnabled } from '#lib/server/db/index.ts';

export function load({ locals }) {
	return {
		// Only the handle reaches the browser.
		user: locals.user ? { handle: locals.user.handle } : null,
		accountUnreachable: locals.accountUnreachable,
		/** False without DATABASE_URL: sign-in and the ranking are left out of the menus. */
		accounts: accountsEnabled
	};
}
