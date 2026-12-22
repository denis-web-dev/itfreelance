import { z } from 'zod';

const optionalComment = z
	.string()
	.trim()
	.max(1000, 'Комментарий не длиннее 1000 символов')
	.optional();

export const submitStageSchema = z.object({ comment: optionalComment });

export const revisionSchema = z.object({
	comment: z
		.string('Опишите, что нужно доработать')
		.trim()
		.min(1, 'Опишите, что нужно доработать')
		.max(1000, 'Комментарий не длиннее 1000 символов'),
});

// Прервать сделку: комментарий необязателен, но при сданном этапе («Отклонить») сервис потребует причину
export const cancelDealSchema = z.object({ comment: optionalComment });
