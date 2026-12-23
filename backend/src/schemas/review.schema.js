import { z } from 'zod';

export const createReviewSchema = z.object({
	rating: z
		.number('Поставьте оценку от 1 до 5')
		.int('Оценка должна быть целым числом')
		.min(1, 'Поставьте оценку от 1 до 5')
		.max(5, 'Поставьте оценку от 1 до 5'),
	text: z.string().trim().max(1000, 'Отзыв не длиннее 1000 символов').optional(),
});

export const listReviewsQuerySchema = z.object({
	page: z.coerce.number().int().min(1).default(1),
	limit: z.coerce.number().int().min(1).max(50).default(10),
});
