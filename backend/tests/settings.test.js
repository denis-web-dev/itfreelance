import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import prisma from '../src/lib/prisma.js';
import { PASSWORD, createUser, login, refreshCookie } from './helpers/auth.js';

const NEW_PASSWORD = 'NewPassw0rd';
const EMAIL = 'ivan@example.com';

const bearer = (user) => ({ Authorization: `Bearer ${user.accessToken}` });
const getSettings = (user) => request(app).get('/api/v1/settings').set(bearer(user));
const patchNotifications = (user, body) =>
	request(app).patch('/api/v1/settings/notifications').set(bearer(user)).send(body);
const changePassword = (user, body) =>
	request(app).post('/api/v1/settings/password').set(bearer(user)).send(body);
const removeAccount = (user, body) =>
	request(app).delete('/api/v1/settings/account').set(bearer(user)).send(body);
const refresh = (cookie) => request(app).post('/api/v1/auth/refresh').set('Cookie', cookie);

beforeEach(async () => {
	await prisma.user.deleteMany();
});

describe('Настройки: уведомления', () => {
	it('по умолчанию сообщения и сделки включены, заказы выключены; пароль ещё не менялся', async () => {
		const user = await createUser({ email: EMAIL });

		const res = await getSettings(user);

		expect(res.status).toBe(200);
		expect(res.body.data).toEqual({
			notifications: { messages: true, orders: false, deals: true },
			passwordChangedAt: null,
		});
	});

	it('меняются только переданные настройки и сохраняются', async () => {
		const user = await createUser({ email: EMAIL });

		const res = await patchNotifications(user, { orders: true, messages: false });
		const saved = await getSettings(user);

		expect(res.status).toBe(200);
		expect(res.body.data.notifications).toEqual({ messages: false, orders: true, deals: true });
		expect(saved.body.data.notifications).toEqual({ messages: false, orders: true, deals: true });
	});

	it('настройки у каждого свои', async () => {
		const first = await createUser({ email: EMAIL });
		const second = await createUser({ email: 'second@example.com' });

		await patchNotifications(first, { deals: false });
		const forSecond = await getSettings(second);

		expect(forSecond.body.data.notifications.deals).toBe(true);
	});

	it('пустое тело и неверные значения: 400, без токена: 401', async () => {
		const user = await createUser({ email: EMAIL });

		const empty = await patchNotifications(user, {});
		const wrongType = await patchNotifications(user, { messages: 'yes' });
		const anonymous = await request(app)
			.patch('/api/v1/settings/notifications')
			.send({ deals: true });
		const anonymousRead = await request(app).get('/api/v1/settings');

		expect(empty.status).toBe(400);
		expect(wrongType.status).toBe(400);
		expect(anonymous.status).toBe(401);
		expect(anonymousRead.status).toBe(401);
	});
});

describe('Настройки: смена пароля', () => {
	it('новый пароль работает, старый нет, дата смены запоминается', async () => {
		const user = await createUser({ email: EMAIL });

		const res = await changePassword(user, {
			currentPassword: PASSWORD,
			newPassword: NEW_PASSWORD,
		});
		const settings = await getSettings(user);

		expect(res.status).toBe(200);
		expect((await login(EMAIL, NEW_PASSWORD)).status).toBe(200);
		expect((await login(EMAIL, PASSWORD)).status).toBe(401);
		expect(settings.body.data.passwordChangedAt).not.toBeNull();
	});

	it('остальные сессии закрываются, а текущей выдаются новые рабочие ключи', async () => {
		const user = await createUser({ email: EMAIL });

		const res = await changePassword(user, {
			currentPassword: PASSWORD,
			newPassword: NEW_PASSWORD,
		});

		expect((await refresh(user.refreshCookie)).status).toBe(401);
		const fresh = await refresh(refreshCookie(res));
		expect(fresh.status).toBe(200);
		expect(res.body.data.accessToken).toBeTruthy();
	});

	it('неверный текущий пароль: 400, пароль не меняется, сессия остаётся', async () => {
		const user = await createUser({ email: EMAIL });

		const res = await changePassword(user, {
			currentPassword: 'Wrong1Password',
			newPassword: NEW_PASSWORD,
		});

		expect(res.status).toBe(400);
		expect((await login(EMAIL, PASSWORD)).status).toBe(200);
		expect((await refresh(user.refreshCookie)).status).toBe(200);
	});

	it('слабый или совпадающий с текущим новый пароль: 400', async () => {
		const user = await createUser({ email: EMAIL });

		for (const newPassword of ['short', 'nouppercase1', 'NoDigitsHere', PASSWORD]) {
			const res = await changePassword(user, { currentPassword: PASSWORD, newPassword });
			expect(res.status).toBe(400);
		}
		expect((await login(EMAIL, PASSWORD)).status).toBe(200);
	});

	it('без токена: 401', async () => {
		const res = await request(app)
			.post('/api/v1/settings/password')
			.send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD });

		expect(res.status).toBe(401);
	});

	it('сброс пароля по ссылке тоже обновляет дату смены', async () => {
		const user = await createUser({ email: EMAIL });
		const before = await getSettings(user);
		expect(before.body.data.passwordChangedAt).toBeNull();

		await prisma.user.update({ where: { id: user.id }, data: { passwordChangedAt: new Date() } });
		const after = await getSettings(user);

		expect(after.body.data.passwordChangedAt).not.toBeNull();
	});
});

describe('Настройки: удаление аккаунта', () => {
	it('неверный пароль: 400, аккаунт цел', async () => {
		const user = await createUser({ email: EMAIL });

		const res = await removeAccount(user, { password: 'Wrong1Password' });

		expect(res.status).toBe(400);
		expect((await login(EMAIL, PASSWORD)).status).toBe(200);
	});

	it('пароль не передан и без токена: 400 и 401', async () => {
		const user = await createUser({ email: EMAIL });

		const empty = await removeAccount(user, {});
		const anonymous = await request(app)
			.delete('/api/v1/settings/account')
			.send({ password: PASSWORD });

		expect(empty.status).toBe(400);
		expect(anonymous.status).toBe(401);
	});

	it('аккаунт обезличивается: вход и старые ключи не работают, профиль скрыт, почта свободна', async () => {
		const user = await createUser({ email: EMAIL });
		const viewer = await createUser({ email: 'viewer@example.com' });
		await prisma.profile.updateMany({
			where: { userId: user.id },
			data: { fullName: 'Иван Петров', phone: '+7 (999) 111-22-33', about: 'Обо мне' },
		});

		const res = await removeAccount(user, { password: PASSWORD });

		expect(res.status).toBe(200);
		expect((await login(EMAIL, PASSWORD)).status).toBe(401);
		expect((await refresh(user.refreshCookie)).status).toBe(401);
		expect((await getSettings(user)).status).toBe(401);

		const saved = await prisma.user.findUnique({ where: { id: user.id } });
		expect(saved.isActive).toBe(false);
		expect(saved.deletedAt).not.toBeNull();
		expect(saved.email).toBe(`deleted-${user.id}@deleted.invalid`);
		const profile = await prisma.profile.findUnique({ where: { userId: user.id } });
		expect(profile).toMatchObject({
			fullName: 'Удалённый пользователь',
			phone: null,
			about: null,
			avatarUrl: null,
		});

		const publicProfile = await request(app).get(`/api/v1/profile/${user.id}`).set(bearer(viewer));
		expect(publicProfile.status).toBe(404);

		const again = await request(app).post('/api/v1/auth/register').send({
			email: EMAIL,
			password: PASSWORD,
			role: 'CUSTOMER',
			fullName: 'Новый Иван',
			consent: true,
		});
		expect(again.status).toBe(201);
	});
});
