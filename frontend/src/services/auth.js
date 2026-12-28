import { request } from './api';

export const registerUser = ({ email, password, role, fullName, consent }) =>
	request('/auth/register', {
		method: 'POST',
		body: { email, password, role, fullName, consent },
	});

export const loginUser = ({ email, password }) =>
	request('/auth/login', { method: 'POST', body: { email, password } });

export const refreshTokens = () => request('/auth/refresh', { method: 'POST' });

export const logoutUser = () => request('/auth/logout', { method: 'POST' });

export const forgotPassword = (email) =>
	request('/auth/forgot-password', { method: 'POST', body: { email } });

export const resetPassword = ({ token, password }) =>
	request('/auth/reset-password', { method: 'POST', body: { token, password } });
