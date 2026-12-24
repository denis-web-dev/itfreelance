import * as settingsService from './settings.service.js';

const handler = (action, successMessage) => async (req, res, next) => {
	try {
		const data = await action(req);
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

export const password = handler(
	(req) => settingsService.changePassword(req.user.id, req.body),
	'Пароль изменён',
);

export const removeAccount = handler(async (req) => {
	await settingsService.deleteAccount(req.user.id, req.body);
	return null;
}, 'Аккаунт удалён');
