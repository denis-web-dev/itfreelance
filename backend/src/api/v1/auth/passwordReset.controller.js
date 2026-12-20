import * as passwordResetService from './passwordReset.service.js';

export const forgotPassword = async (req, res, next) => {
	try {
		const email = String(req.body.email).trim().toLowerCase();
		await passwordResetService.requestPasswordReset(email);
		res.status(200).json({
			success: true,
			message:
				'Если аккаунт с таким e-mail существует, мы отправили на него ссылку для восстановления пароля',
		});
	} catch (error) {
		next(error);
	}
};

export const resetPassword = async (req, res, next) => {
	try {
		await passwordResetService.resetPassword(req.body);
		res.status(200).json({ success: true, message: 'Пароль изменён. Войдите с новым паролем' });
	} catch (error) {
		next(error);
	}
};
