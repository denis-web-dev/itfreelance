import { describe, expect, it } from 'vitest';
import { CITIES } from '../src/constants/cities.js';
import { CITIES as FRONTEND_CITIES } from '../../frontend/src/constants/cities.js';

describe('Справочник городов', () => {
	it('в нём 1117 городов, без повторов и пустых названий', () => {
		expect(CITIES).toHaveLength(1117);
		expect(new Set(CITIES).size).toBe(1117);
		expect(CITIES.every((name) => name.trim() === name && name.length > 0)).toBe(true);
	});

	it('на сервере и на фронтенде список одинаковый', () => {
		expect(FRONTEND_CITIES).toEqual(CITIES);
	});
});
