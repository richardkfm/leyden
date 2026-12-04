import { dataset } from '#lib/server/dataset.ts';

export function load() {
	return {
		...dataset
	};
}
