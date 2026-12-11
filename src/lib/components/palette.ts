// Chart colours, from the design prototype.
import type { Group } from '#lib/data.ts';

export const GROUP_COLORS: Record<Group, string> = {
	own: '#12324F',
	sol: '#B86E00',
	win: '#2A7F8E',
	sto: '#4E7A1F',
	grid: '#7A4E8C',
	fund: '#6B6B6B'
};

export const C = {
	navy: '#12324F',
	blue: '#3E6C96',
	pale: '#A9BED1',
	teal: '#2A7F8E',
	rust: '#A43A0C',
	grey: '#8A8A8A',
	grid: '#E4E1DA',
	track: '#ECE9E2',
	up: '#1C6B3C',
	down: '#B3261E',
	muted: '#5A5A5A',
	slate: '#4D7396',
	sand: '#DAD6CC',
	ink: '#121212',
	paper: '#FBFAF7'
};

// A neutral mid grey, about 2:1 on paper, so the bar stays visible and reads as grey.
export const PRIVATE_MIX_COLOR = '#ABABAB';

/**
 * The projections bar: a neutral sand ramp with no group colour, so no label reads as a signal; the darkest is 3.5:1
 * on paper. Holdings outside Leyden's list are hatched on the track colour.
 */
export const PROJECTION_COLORS = {
	quick: '#8C8577',
	long: '#B5AE9F',
	steady: '#DAD6CC',
	other: `repeating-linear-gradient(135deg, ${C.grey} 0 1px, ${C.track} 1px 4px)`
};
