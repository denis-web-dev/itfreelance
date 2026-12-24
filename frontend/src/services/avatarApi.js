import { authRequest } from './authRequest';

// Фото уходит как multipart (поле avatar)
export const uploadAvatar = (file) => {
	const form = new FormData();
	form.append('avatar', file);
	return authRequest('/avatars/me', { method: 'PUT', body: form });
};

export const deleteAvatar = () => authRequest('/avatars/me', { method: 'DELETE' });
