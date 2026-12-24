import { z } from 'zod';
import { password } from './auth.schema.js';

export const notificationsSchema = z
	.object({
		messages: z.boolean('Значение должно быть true или false').optional(),
		orders: z.boolean('Значение должно быть true или false').optional(),
		deals: z.boolean('Значение должно быть true или false').optional(),
	})
	.refine((data) => Object.keys(data).length > 0, 'Передайте хотя бы одну настройку');

export const changePasswordSchema = z
	.object({
		currentPassword: z.string().min(1, 'Введите текущий пароль'),
		newPassword: password,
	})
	.refine((data) => data.currentPassword !== data.newPassword, {
		message: 'Новый пароль должен отличаться от текущего',
		path: ['newPassword'],
	});

export const deleteAccountSchema = z.object({
	password: z.string().min(1, 'Введите пароль'),
});
