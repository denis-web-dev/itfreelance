import { z } from 'zod';

export const submitStageSchema = z.object({
	comment: z.string().trim().max(1000, 'Комментарий не длиннее 1000 символов').optional(),
});

export const revisionSchema = z.object({
	comment: z
		.string('Опишите, что нужно доработать')
		.trim()
		.min(1, 'Опишите, что нужно доработать')
		.max(1000, 'Комментарий не длиннее 1000 символов'),
});
