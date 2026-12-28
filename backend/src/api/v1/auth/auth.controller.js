import * as authService from './auth.service.js';
import ApiError from '../../../utils/ApiError.js';
import { setRefreshCookie, clearRefreshCookie } from '../../../utils/refreshCookie.js';

// refresh-токен уходит в cookie, в тело ответа только access-токен
const sendSession = (res, status, message, { user, tokens }) => {
	setRefreshCookie(res, tokens.refreshToken);
	res.status(status).json({
		success: true,
		message,
		data: { user, tokens: { accessToken: tokens.accessToken } },
	});
};

export const register = async (req, res, next) => {
	try {
		const result = await authService.registerUser(req.body);
		sendSession(res, 201, 'Регистрация прошла успешно', result);
	} catch (error) {
		next(error);
	}
};

export const login = async (req, res, next) => {
	try {
		const result = await authService.loginUser(req.body);
		sendSession(res, 200, 'Вход выполнен успешно', result);
	} catch (error) {
		next(error);
	}
};

export const refresh = async (req, res, next) => {
	try {
		const token = req.cookies.refreshToken;
		if (!token) throw ApiError.unauthorized('Требуется вход');

		const { accessToken, refreshToken } = await authService.refreshTokens(token);
		setRefreshCookie(res, refreshToken);
		res.status(200).json({ success: true, data: { accessToken } });
	} catch (error) {
		next(error);
	}
};

export const logout = async (req, res, next) => {
	try {
		await authService.logoutUser(req.cookies.refreshToken);
		clearRefreshCookie(res);
		res.status(200).json({ success: true, message: 'Выход выполнен успешно' });
	} catch (error) {
		next(error);
	}
};
