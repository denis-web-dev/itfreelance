import { describe, expect, it } from 'vitest';
import { REGIONS } from '../src/constants/regions.js';
import { CITIES } from '../src/constants/cities.js';
import { PLACES } from '../src/constants/places.js';
import { EXPERIENCE_LEVELS, FREELANCER_SPHERES } from '../src/constants/profileOptions.js';
import { REGIONS as FRONTEND_REGIONS } from '../../frontend/src/constants/regions.js';
import { CITIES as FRONTEND_CITIES } from '../../frontend/src/constants/cities.js';
import { PLACES as FRONTEND_PLACES } from '../../frontend/src/constants/places.js';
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

describe('Список городов', () => {
	it('1117 городов без повторов, у каждого регион из справочника', () => {
		expect(CITIES).toHaveLength(1117);
		expect(new Set(CITIES).size).toBe(CITIES.length);
		for (const entry of CITIES) {
			const region = entry.includes(', ') ? entry.slice(entry.indexOf(', ') + 2) : entry;
			expect(REGIONS).toContain(region);
		}
	});

	it('на сервере и на фронтенде список одинаковый', () => {
		expect(FRONTEND_CITIES).toEqual(CITIES);
	});
});

describe('Что можно выбрать в поле «Город»', () => {
	it('города и регионы без повторов, все регионы на месте', () => {
		expect(new Set(PLACES).size).toBe(PLACES.length);
		for (const name of [...CITIES, ...REGIONS]) expect(PLACES).toContain(name);

		// Москва, Санкт-Петербург и Севастополь есть и среди городов, и среди регионов
		const overlap = REGIONS.filter((name) => CITIES.includes(name));
		expect(overlap).toEqual(['Москва', 'Санкт-Петербург', 'Севастополь']);
		expect(PLACES).toHaveLength(CITIES.length + REGIONS.length - overlap.length);
	});

	it('на сервере и на фронтенде одинаково', () => {
		expect(FRONTEND_PLACES).toEqual(PLACES);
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
