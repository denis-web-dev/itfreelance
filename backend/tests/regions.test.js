import { describe, expect, it } from 'vitest';
import { REGIONS } from '../src/constants/regions.js';
import { EXPERIENCE_LEVELS, FREELANCER_SPHERES } from '../src/constants/profileOptions.js';
import { REGIONS as FRONTEND_REGIONS } from '../../frontend/src/constants/regions.js';
import {
	EXPERIENCE_LEVELS as FRONTEND_EXPERIENCE,
	FREELANCER_SPHERES as FRONTEND_SPHERES,
} from '../../frontend/src/constants/profileOptions.js';

describe('Справочник регионов', () => {
	it('в нём 89 субъектов России, без повторов и пустых названий', () => {
		expect(REGIONS).toHaveLength(89);
		expect(new Set(REGIONS).size).toBe(89);
		expect(REGIONS.every((name) => name.trim() === name && name.length > 0)).toBe(true);
	});

	it('на сервере и на фронтенде список одинаковый', () => {
		expect(FRONTEND_REGIONS).toEqual(REGIONS);
	});
});

describe('Списки опыта и сфер деятельности', () => {
	it('без повторов и пустых значений', () => {
		for (const list of [EXPERIENCE_LEVELS, FREELANCER_SPHERES]) {
			expect(new Set(list).size).toBe(list.length);
			expect(list.every((name) => name.trim() === name && name.length > 0)).toBe(true);
		}
	});

	it('на сервере и на фронтенде списки одинаковые', () => {
		expect(FRONTEND_EXPERIENCE).toEqual(EXPERIENCE_LEVELS);
		expect(FRONTEND_SPHERES).toEqual(FREELANCER_SPHERES);
	});
});
