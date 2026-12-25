import { z } from 'zod';
import { REGIONS } from '../constants/regions.js';
import { EXPERIENCE_LEVELS, FREELANCER_SPHERES } from '../constants/profileOptions.js';

const emptyToNull = (v) => (typeof v === 'string' ? v.trim() || null : v);

const text = (max) =>
	z.preprocess(emptyToNull, z.string().max(max, `Не более ${max} символов`).nullable().optional());

// Значение только из заданного списка (пустое очищает поле)
const oneOf = (list, message) =>
	z.preprocess(emptyToNull, z.enum(list, { error: message }).nullable().optional());

const phone = z.preprocess(
	emptyToNull,
	z
		.string()
		.regex(/^\+7\d{10}$/, 'Введите корректный телефон')
		.nullable()
		.optional(),
);

const httpUrl = z.preprocess(
	emptyToNull,
	z
		.string()
		.max(200, 'Не более 200 символов')
		.refine((value) => {
			try {
				return ['http:', 'https:'].includes(new URL(value).protocol);
			} catch {
				return false;
			}
		}, 'Введите корректную ссылку (http или https)')
		.nullable()
		.optional(),
);

const tags = z
	.array(z.string().trim().min(1).max(50, 'Не более 50 символов'))
	.max(30, 'Не более 30 элементов')
	.optional();

const intOrNull = (max) => z.number().int().min(0).max(max).nullable().optional();

// Общее для обеих ролей
const baseSchema = z.object({
	fullName: z.string().trim().min(2, 'Введите имя и фамилию').max(100).optional(),
	region: oneOf(REGIONS, 'Выберите регион из списка'),
	phone,
	about: text(500),
	site: httpUrl,
	telegram: text(64),
	vk: text(100),
	skills: tags,
	tools: tags,
	rate: intOrNull(1000000),
	companyName: text(150),
	marketYears: intOrNull(200),
});

// Исполнитель: сфера и опыт выбираются из списков
export const freelancerProfileSchema = baseSchema.extend({
	sphere: oneOf(FREELANCER_SPHERES, 'Выберите сферу деятельности из списка'),
	experience: oneOf(EXPERIENCE_LEVELS, 'Выберите опыт работы из списка'),
});

// Заказчик: сфера (его бизнес) пишется своими словами. Поле опыта сервис игнорирует
export const customerProfileSchema = baseSchema.extend({
	sphere: text(100),
	experience: text(100),
});
