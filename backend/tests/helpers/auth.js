import request from 'supertest';
import app from '../../src/app.js';

export const PASSWORD = 'Passw0rdX';

// Корректные данные регистрации; поля можно переопределить в конкретном тесте
export const validRegistration = (overrides = {}) => ({
	email: 'ivan@example.com',
	password: PASSWORD,
	role: 'FREELANCER',
	fullName: 'Иван Петров',
	consent: true,
	...overrides,
});

export const register = (overrides) =>
	request(app).post('/api/v1/auth/register').send(validRegistration(overrides));

export const login = (email, password = PASSWORD) =>
	request(app).post('/api/v1/auth/login').send({ email, password });

// 'refreshToken=...' из заголовка Set-Cookie, чтобы отправить обратно
export const refreshCookie = (res) =>
	res.headers['set-cookie']?.find((c) => c.startsWith('refreshToken='))?.split(';')[0];

export const authHeader = (token) => ({ Authorization: `Bearer ${token}` });
// Регистрирует пользователя и возвращает его id и токены
export const createUser = async (overrides) => {
	const res = await register(overrides);
	return {
		id: res.body.data.user.id,
		email: res.body.data.user.email,
		accessToken: res.body.data.tokens.accessToken,
		refreshCookie: refreshCookie(res),
	};
};
