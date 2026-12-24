import { z } from 'zod';

const page = z.coerce.number().int().min(1).default(1);

export const listFreelancersQuerySchema = z.object({
	page,
	limit: z.coerce.number().int().min(1).max(50).default(12),
	experience: z.string().trim().max(100).optional(),
	region: z.string().trim().max(100).optional(),
	minRating: z.coerce.number().min(0).max(5).optional(),
	search: z.string().trim().max(100).optional(),
});

export const listFavoritesQuerySchema = z.object({
	page,
	limit: z.coerce.number().int().min(1).max(50).default(10),
});
