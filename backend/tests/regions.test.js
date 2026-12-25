import { describe, expect, it } from 'vitest';
import { REGIONS } from '../src/constants/regions.js';
import { REGIONS as FRONTEND_REGIONS } from '../../frontend/src/constants/regions.js';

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
