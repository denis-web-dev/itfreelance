import { z } from 'zod';
import { MAX_TOPUP } from '../lib/payments.js';

export const topUpSchema = z.object({
	amount: z
		.number('Укажите сумму числом')
		.int('Сумма должна быть целым числом')
		.min(100, 'Минимальное пополнение 100 ₽')
		.max(MAX_TOPUP, 'Слишком большая сумма за один раз'),
});
export const withdrawSchema = z.object({
	amount: z
		.number('Укажите сумму числом')
		.int('Сумма должна быть целым числом')
		.min(100, 'Минимальный вывод 100 ₽')
		.max(MAX_TOPUP, 'Слишком большая сумма'),
});
