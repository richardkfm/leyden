import { dataset } from '#lib/server/dataset.ts';

export function load() {
	return {
		...dataset,
		today: new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
	};
}
