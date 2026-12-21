import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import prisma from '../src/lib/prisma.js';
import { outbox } from '../src/lib/mailer.js';
import { PASSWORD, createUser, login } from './helpers/auth.js';

const NEW_PASSWORD = 'NewPassw0rd';
const EMAIL = 'ivan@example.com';

const forgot = (email) => request(app).post('/api/v1/auth/forgot-password').send({ email });
const reset = (token, password) =>
	request(app).post('/api/v1/auth/reset-password').send({ token, password });
const refresh = (refreshToken) => request(app).post('/api/v1/auth/refresh').send({ refreshToken });

const lastToken = () => new URL(outbox.at(-1).link).searchParams.get('token');

beforeEach(async () => {
	outbox.length = 0;
	await prisma.user.deleteMany();
});

describe('POST /auth/forgot-password', () => {
	it('для существующего адреса отправляет ссылку, в базе только хэш токена', async () => {
		await createUser({ email: EMAIL });

		const res = await forgot(EMAIL);

		expect(res.status).toBe(200);
		expect(outbox).toHaveLength(1);
		expect(outbox[0].to).toBe(EMAIL);
		const token = lastToken();
		expect(token.length).toBeGreaterThan(20);
		const saved = await prisma.passwordResetToken.findFirst();
		expect(saved.tokenHash).not.toBe(token);
		expect(JSON.stringify(saved)).not.toContain(token);
	});

	it('для неизвестного адреса ответ тот же, письма и записей нет', async () => {
		await createUser({ email: EMAIL });
		const known = await forgot(EMAIL);
		outbox.length = 0;
		await prisma.passwordResetToken.deleteMany();

		const unknown = await forgot('nobody@example.com');

		expect(unknown.status).toBe(200);
		expect(unknown.body).toEqual(known.body);
		expect(outbox).toHaveLength(0);
		expect(await prisma.passwordResetToken.count()).toBe(0);
	});

	it('для заблокированного пользователя письма нет, ответ тот же', async () => {
		const user = await createUser({ email: EMAIL });
		await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });

		const res = await forgot(EMAIL);

		expect(res.status).toBe(200);
		expect(outbox).toHaveLength(0);
	});

	it('адрес в другом регистре находит пользователя', async () => {
		await createUser({ email: EMAIL });

		await forgot('IVAN@Example.com');

		expect(outbox).toHaveLength(1);
	});

	it('новый запрос отменяет прежнюю ссылку', async () => {
		await createUser({ email: EMAIL });
		await forgot(EMAIL);
		const oldToken = lastToken();
		await forgot(EMAIL);

		const res = await reset(oldToken, NEW_PASSWORD);

		expect(res.status).toBe(400);
		expect(await prisma.passwordResetToken.count()).toBe(1);
	});

	it('некорректный e-mail: 400', async () => {
		const res = await forgot('not-an-email');

		expect(res.status).toBe(400);
	});
});

describe('POST /auth/reset-password', () => {
	it('меняет пароль: новый работает, старый нет, старые сессии закрыты', async () => {
		const user = await createUser({ email: EMAIL });
		await forgot(EMAIL);

		const res = await reset(lastToken(), NEW_PASSWORD);

		expect(res.status).toBe(200);
		expect((await login(EMAIL, NEW_PASSWORD)).status).toBe(200);
		expect((await login(EMAIL, PASSWORD)).status).toBe(401);
		expect((await refresh(user.refreshToken)).status).toBe(401);
	});

	it('ссылка работает один раз', async () => {
		await createUser({ email: EMAIL });
		await forgot(EMAIL);
		const token = lastToken();
		await reset(token, NEW_PASSWORD);

		const again = await reset(token, 'AnotherPassw0rd');

		expect(again.status).toBe(400);
		expect((await login(EMAIL, NEW_PASSWORD)).status).toBe(200);
	});

	it('просроченная ссылка: 400, пароль не меняется', async () => {
		await createUser({ email: EMAIL });
		await forgot(EMAIL);
		const token = lastToken();
		await prisma.passwordResetToken.updateMany({
			data: { expiresAt: new Date(Date.now() - 1000) },
		});

		const res = await reset(token, NEW_PASSWORD);

		expect(res.status).toBe(400);
		expect((await login(EMAIL, PASSWORD)).status).toBe(200);
	});

	it('выдуманная ссылка: 400', async () => {
		const res = await reset('x'.repeat(43), NEW_PASSWORD);

		expect(res.status).toBe(400);
	});

	it('слабый пароль: 400, а ссылка остаётся рабочей', async () => {
		await createUser({ email: EMAIL });
		await forgot(EMAIL);
		const token = lastToken();

		const weak = await reset(token, 'short');
		const strong = await reset(token, NEW_PASSWORD);

		expect(weak.status).toBe(400);
		expect(strong.status).toBe(200);
	});

	it('после смены пароля остальные ссылки пользователя удалены', async () => {
		await createUser({ email: EMAIL });
		await forgot(EMAIL);
		await reset(lastToken(), NEW_PASSWORD);

		expect(await prisma.passwordResetToken.count({ where: { usedAt: null } })).toBe(0);
	});
});
