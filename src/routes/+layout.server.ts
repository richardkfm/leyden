export function load({ locals }) {
	return {
		today: new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }),
		// Only the handle reaches the browser.
		user: locals.user ? { handle: locals.user.handle } : null
	};
}
