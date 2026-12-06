import { describe, expect, it } from 'vitest';
import { homeQuery, parseHomeQuery, preHydrationCountry } from './home-url.ts';

const known = (iso: string) => ['156', '276'].includes(iso);

describe('parseHomeQuery', () => {
	it('reads a known country and layer', () => {
		expect(parseHomeQuery('?country=276&layer=added', known)).toEqual({ country: '276', layer: 'added', clean: true });
		expect(parseHomeQuery('', known)).toEqual({ country: null, layer: null, clean: true });
	});
	it('drops unknown codes and says the address needs rewriting', () => {
		expect(parseHomeQuery('?country=999&layer=added', known)).toEqual({ country: null, layer: 'added', clean: false });
		expect(parseHomeQuery('?country=276&layer=nope', known)).toEqual({ country: '276', layer: null, clean: false });
		expect(parseHomeQuery('?country=toString', known).country).toBeNull();
	});
});

describe('homeQuery', () => {
	it('leaves out the default layer and an unchosen country', () => {
		expect(homeQuery(null, 'built')).toBe('');
		expect(homeQuery('276', 'built')).toBe('?country=276');
		expect(homeQuery(null, 'demand')).toBe('?layer=demand');
		expect(homeQuery('276', 'added')).toBe('?country=276&layer=added');
	});
	it('round-trips through parseHomeQuery', () => {
		expect(parseHomeQuery(homeQuery('156', 'planned'), known)).toEqual({ country: '156', layer: 'planned', clean: true });
	});
});

describe('preHydrationCountry', () => {
	it('is null on the server', () => {
		expect(preHydrationCountry()).toBeNull();
	});
});
