// Labels and colours of the five areas, as in the design prototype.
import type { Area } from './domain/lookthrough.ts';

export const AREA_LABEL: Record<Area, string> = {
	sol: 'Solar',
	win: 'Wind',
	sto: 'Batteries and storage',
	grid: 'Grid',
	own: 'Builders and owners'
};

export const AREA_COLOUR: Record<Area, string> = {
	sol: '#B86E00',
	win: '#2A7F8E',
	sto: '#4E7A1F',
	grid: '#7A4E8C',
	own: '#12324F'
};

// A neutral mid grey, about 2:1 on paper, so the bar stays visible and reads as grey.
export const PRIVATE_MIX_COLOUR = '#ABABAB';
