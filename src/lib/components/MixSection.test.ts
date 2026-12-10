import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import type { Datum, Source } from '../data.ts';
import MixSection from './MixSection.svelte';

const src: Source = { id: 's', n: 1, kind: 'dataset', publisher: 'P', title: 'T', year: '2026', licence: 'L', licenceUrl: 'https://l', url: 'https://u', usedFor: 'x' };
const d = (value: number, unit: string): Datum => ({ value, year: 2025, unit, sourceId: 's' });

describe('MixSection', () => {
	it('shows "No data" instead of failing when world rows are missing', () => {
		const { body } = render(MixSection, { props: { world: { mix_solar: d(100, 'GW') }, sources: [src] } });
		expect(body).toContain('No data');
		expect(body).toContain('Who added new capacity');
	});
	it('takes the unit of the race figures from the data', () => {
		const world = { demand_growth: d(500, 'PJ'), clean_growth: d(800, 'PJ') };
		const { body } = render(MixSection, { props: { world, sources: [src] } });
		expect(body).toContain('300.0\u00a0PJ to spare');
		expect(body).not.toContain('TWh');
	});
});
