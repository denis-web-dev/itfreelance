import { authRequest } from './authRequest';

export const getSettings = ({ signal } = {}) => authRequest('/settings', { signal });

export const updateNotifications = (patch) =>
	authRequest('/settings/notifications', { method: 'PATCH', body: patch });

// В ответе новые ключи входа: текущее устройство остаётся в системе
export const changePassword = ({ currentPassword, newPassword }) =>
	authRequest('/settings/password', { method: 'POST', body: { currentPassword, newPassword } });

export const deleteAccount = (password) =>
	authRequest('/settings/account', { method: 'DELETE', body: { password } });
