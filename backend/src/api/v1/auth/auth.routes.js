import { Router } from 'express';
import { validate } from '../../../middleware/validate.js';
import {
	authRateLimiter,
	loginRateLimiter,
	passwordResetRateLimiter,
} from '../../../middleware/rateLimiter.js';
import {
	registerSchema,
	loginSchema,
	forgotPasswordSchema,
	resetPasswordSchema,
} from '../../../schemas/auth.schema.js';
import * as authController from './auth.controller.js';
import * as passwordResetController from './passwordReset.controller.js';

const router = Router();

// Регистрация
router.post('/register', authRateLimiter, validate(registerSchema), authController.register);

// Вход
router.post('/login', loginRateLimiter, validate(loginSchema), authController.login);

// Обновление токенов
router.post('/refresh', authController.refresh);

// Выход
router.post('/logout', authController.logout);

// Восстановление пароля
router.post(
	'/forgot-password',
	passwordResetRateLimiter,
	validate(forgotPasswordSchema),
	passwordResetController.forgotPassword,
);
router.post(
	'/reset-password',
	passwordResetRateLimiter,
	validate(resetPasswordSchema),
	passwordResetController.resetPassword,
);

export default router;
