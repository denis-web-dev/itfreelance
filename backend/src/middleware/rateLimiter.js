import rateLimit from 'express-rate-limit';

export const authRateLimiter = rateLimit({
	windowMs: 15 * 60 * 1000,
	max: 10,
	skip: () => process.env.NODE_ENV === 'test', // в тестах лимит отключён
	message: { success: false, message: 'Слишком много попыток. Попробуйте позже.' },
});
// Ограничение на загрузки: файлы обрабатываются дорого, поэтому лимит ниже общего
export const uploadRateLimiter = rateLimit({
	windowMs: 15 * 60 * 1000,
	max: 30,
	skip: () => process.env.NODE_ENV === 'test',
	message: { success: false, message: 'Слишком много загрузок. Попробуйте позже.' },
});

// Отправка сообщений: защита от спама
export const messageRateLimiter = rateLimit({
	windowMs: 60 * 1000,
	max: 30,
	skip: () => process.env.NODE_ENV === 'test',
	message: { success: false, message: 'Слишком много сообщений. Подождите минуту.' },
});

// Восстановление пароля: строгий лимит, чтобы не рассылать письма всем подряд
export const passwordResetRateLimiter = rateLimit({
	windowMs: 15 * 60 * 1000,
	max: 5,
	skip: () => process.env.NODE_ENV === 'test',
	message: { success: false, message: 'Слишком много попыток. Попробуйте позже.' },
});
// Смена пароля и удаление аккаунта: ограничиваем подбор текущего пароля при чужом доступе к сессии
export const accountActionRateLimiter = rateLimit({
	windowMs: 15 * 60 * 1000,
	max: 10,
	skip: () => process.env.NODE_ENV === 'test',
	message: { success: false, message: 'Слишком много попыток. Попробуйте позже.' },
});
// Общий лимит на весь API. Запас большой: открытый чат постоянно опрашивает сервер
export const apiRateLimiter = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 1500,
	skip: () => process.env.NODE_ENV === 'test',
	message: { success: false, message: 'Слишком много запросов. Попробуйте позже.' },
});

// Вход: считаем только неудачные попытки, то есть защищаемся именно от подбора пароля
export const loginRateLimiter = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 10,
	skipSuccessfulRequests: true,
	skip: () => process.env.NODE_ENV === 'test',
	message: { success: false, message: 'Слишком много попыток. Попробуйте позже.' },
});
