export function load({ locals }) {
	return {
		// Only the handle reaches the browser.
		user: locals.user ? { handle: locals.user.handle } : null,
		accountUnreachable: locals.accountUnreachable
	};
}
