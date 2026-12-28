import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { prisma, resetDb } from './helpers/db.js';
import { authHeader, createUser, refreshCookie, register } from './helpers/auth.js';

const ORDERS = '/api/v1/orders';
const refresh = (cookie) => request(app).post('/api/v1/auth/refresh').set('Cookie', cookie);
const post = (user, url, body) =>
	request(app).post(`${ORDERS}${url}`).set(authHeader(user.accessToken)).send(body);
const get = (user, url) => request(app).get(`${ORDERS}${url}`).set(authHeader(user.accessToken));

beforeEach(resetDb);

describe('Обновление токенов', () => {
	const registered = async () => {
		const res = await register();
		return { user: res.body.data.user, cookie: refreshCookie(res) };
	};

	it('заблокированный пользователь не получает новые токены', async () => {
		const { user, cookie } = await registered();
		await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });

		const res = await refresh(cookie);

		expect(res.status).toBe(401);
		expect(await prisma.refreshToken.count()).toBe(0);
	});

	it('роль берётся из базы, а не из старого токена', async () => {
		const { user, cookie } = await registered();
		await prisma.user.update({ where: { id: user.id }, data: { role: 'CUSTOMER' } });

		const res = await refresh(cookie);

		const [, payload] = res.body.data.accessToken.split('.');
		expect(JSON.parse(Buffer.from(payload, 'base64url')).role).toBe('CUSTOMER');
	});

	it('из двух одновременных запросов с одним токеном проходит один', async () => {
		const { cookie } = await registered();

		const results = await Promise.all([refresh(cookie), refresh(cookie)]);

		expect(results.map((res) => res.status).sort()).toEqual([200, 401]);
	});
});

describe('Выбор исполнителя и видимость сделки', () => {
	const setup = async () => {
		const customer = await createUser({ email: 'c@example.com', role: 'CUSTOMER' });
		const chosen = await createUser({ email: 'a@example.com', role: 'FREELANCER' });
		const rejected = await createUser({ email: 'b@example.com', role: 'FREELANCER' });
		const order = await prisma.order.create({
			data: { customerId: customer.id, title: 'Заказ для проверки', budget: 40000 },
		});
		await post(chosen, `/${order.id}/respond`);
		await post(rejected, `/${order.id}/respond`);
		const response = await prisma.orderResponse.findFirst({
			where: { freelancerId: chosen.id },
		});
		const select = () => post(customer, `/${order.id}/responses/${response.id}/select`);
		return { customer, chosen, rejected, order, select };
	};

	it('до резерва средств выбранный исполнитель не узнаёт о выборе из API', async () => {
		const { customer, chosen, order, select } = await setup();
		await select();

		const forChosen = (await get(chosen, `/${order.id}`)).body.data.order;
		const forOwner = (await get(customer, `/${order.id}`)).body.data.order;

		expect(forChosen).toMatchObject({ status: 'OPEN', executorId: null, deal: null });
		expect(forChosen.myResponse.status).toBe('PENDING');
		expect(forOwner.deal.status).toBe('AWAITING_FUNDS');
	});

	it('отклонённый исполнитель не видит чужую сделку', async () => {
		const { rejected, order, select } = await setup();
		await select();

		const card = (await get(rejected, `/${order.id}`)).body.data.order;
		const list = (await get(rejected, '/rejected')).body.data.items;

		expect(card).toMatchObject({ executorId: null, deal: null });
		expect(list[0]).toMatchObject({ executorId: null, deal: null });
	});

	// Гонку нельзя воспроизвести гарантированно: тест проверяет, что суммы не расходятся
	it('сумма сделки совпадает с бюджетом при одновременном изменении', async () => {
		const { customer, order, select } = await setup();

		await Promise.all([
			request(app)
				.patch(`${ORDERS}/${order.id}`)
				.set(authHeader(customer.accessToken))
				.send({ budget: 90000 }),
			select(),
		]);

		const saved = await prisma.order.findUnique({ where: { id: order.id } });
		const deal = await prisma.deal.findUnique({ where: { orderId: order.id } });
		expect(deal.amount).toBe(saved.budget);
	});
});
