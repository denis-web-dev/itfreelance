import * as settingsService from './settings.service.js';
import { setRefreshCookie, clearRefreshCookie } from '../../../utils/refreshCookie.js';

const handler = (action, successMessage) => async (req, res, next) => {
	try {
		const data = await action(req, res);
		res
			.status(200)
			.json({ success: true, ...(successMessage && { message: successMessage }), data });
	} catch (error) {
		next(error);
	}
};

export const get = handler((req) => settingsService.getSettings(req.user.id));

export const notifications = handler(
	async (req) => ({
		notifications: await settingsService.updateNotifications(req.user.id, req.body),
	}),
	'Настройки сохранены',
);

// После смены пароля новый refresh-токен кладём в cookie, а не в ответ
export const password = handler(async (req, res) => {
	const { accessToken, refreshToken } = await settingsService.changePassword(req.user.id, req.body);
	setRefreshCookie(res, refreshToken);
	return { accessToken };
}, 'Пароль изменён');

export const removeAccount = handler(async (req, res) => {
	await settingsService.deleteAccount(req.user.id, req.body);
	clearRefreshCookie(res);
	return null;
}, 'Аккаунт удалён');
