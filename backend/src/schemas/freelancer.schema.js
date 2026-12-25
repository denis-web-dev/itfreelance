import { z } from 'zod';
import { EXPERIENCE_LEVELS, FREELANCER_SPHERES } from '../constants/profileOptions.js';

const page = z.coerce.number().int().min(1).default(1);

export const listFreelancersQuerySchema = z.object({
	page,
	limit: z.coerce.number().int().min(1).max(50).default(12),
	experience: z.enum(EXPERIENCE_LEVELS, { error: 'Неизвестное значение опыта' }).optional(),
	sphere: z.enum(FREELANCER_SPHERES, { error: 'Неизвестная сфера деятельности' }).optional(),
	minRating: z.coerce.number().min(0).max(5).optional(),
	search: z.string().trim().max(100).optional(),
});

export const listFavoritesQuerySchema = z.object({
	page,
	limit: z.coerce.number().int().min(1).max(50).default(10),
});
