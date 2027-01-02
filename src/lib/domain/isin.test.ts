import { describe, expect, it } from 'vitest';
import { isIsin } from './isin.ts';

describe('isIsin', () => {
	it.each(['DK0061539921', 'US65339F1012', 'DE000ENER6Y0', 'BMG162581083', 'CNE1000051F2'])('accepts %s', (s) => expect(isIsin(s)).toBe(true));
	it.each(['DK0061539922', 'US65339F1021', 'dk0061539921', 'DK006153992', '', 'VWS'])('rejects %j', (s) => expect(isIsin(s)).toBe(false));
});
