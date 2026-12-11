import { describe, expect, it } from 'vitest';
import { contrast } from '../../../tests/contrast.ts';
import { C, GROUP_COLORS, PROJECTION_COLORS } from './palette.ts';

describe('projection colours', () => {
	it('are a neutral ramp, no group colour and not the link navy, its darkest at least 3:1 on paper', () => {
		const ramp = [PROJECTION_COLORS.quick, PROJECTION_COLORS.long, PROJECTION_COLORS.steady];
		for (const c of ramp) expect([...Object.values(GROUP_COLORS), C.navy, C.slate, C.blue]).not.toContain(c);
		expect(Math.max(...ramp.map((c) => contrast(c, C.paper)))).toBeGreaterThanOrEqual(3);
	});
});
