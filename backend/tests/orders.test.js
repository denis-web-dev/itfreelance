import { beforeEach, describe, expect, afterAll, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { prisma, resetDb } from './helpers/db.js';
import { authHeader, createUser } from './helpers/auth.js';
import os from 'node:os';
import path from 'node:path';
import { readdir, rm } from 'node:fs/promises';
import sharp from 'sharp';
import { hashPassword } from '../src/utils/hash.js';

const KNOWN_PASSWORD = 'Known1Password';
// Ставим известный пароль: помощники тестов создают пользователей со своим
const setKnownPassword = async (user) =>
	prisma.user.update({
		where: { id: user.id },
		data: { passwordHash: await hashPassword(KNOWN_PASSWORD) },
	});
const deleteAccountReq = (token, password = KNOWN_PASSWORD) =>
	request(app).delete('/api/v1/settings/account').set(authHeader(token)).send({ password });

// Файлы чата в тестах пишутся во временную папку и удаляются в конце
const attachmentsDir = path.join(os.tmpdir(), `itfreelance-attachments-${process.pid}`);
process.env.ATTACHMENTS_DIR = attachmentsDir;
const uploadsDir = path.join(os.tmpdir(), `itfreelance-uploads-${process.pid}`);
process.env.UPLOADS_DIR = uploadsDir;
afterAll(() => rm(uploadsDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
afterAll(() =>
	rm(attachmentsDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }),
);

const ORDERS = '/api/v1/orders';

const validOrder = (overrides = {}) => ({
	title: 'Разработка лендинга для магазина',
	description: 'Нужен адаптивный лендинг с формой заявки и интеграцией с CRM.',
	budget: 40000,
	tools: ['React', 'Node.js'],
	...overrides,
});

const createCustomer = (email = 'customer@example.com') =>
	createUser({ email, role: 'CUSTOMER', fullName: 'Анна Заказчикова' });
const createFreelancer = (email = 'freelancer@example.com') =>
	createUser({ email, role: 'FREELANCER' });

const postOrder = (token, body) => request(app).post(ORDERS).set(authHeader(token)).send(body);
const listOrders = (token, query = {}) =>
	request(app).get(ORDERS).set(authHeader(token)).query(query);
const getOrder = (token, id) => request(app).get(`${ORDERS}/${id}`).set(authHeader(token));
const patchOrder = (token, id, body) =>
	request(app).patch(`${ORDERS}/${id}`).set(authHeader(token)).send(body);
const cancelOrder = (token, id) =>
	request(app).post(`${ORDERS}/${id}/cancel`).set(authHeader(token));

const putFavorite = (token, id) =>
	request(app).put(`${ORDERS}/${id}/favorite`).set(authHeader(token));
const deleteFavorite = (token, id) =>
	request(app).delete(`${ORDERS}/${id}/favorite`).set(authHeader(token));
const listFavorites = (token, query = {}) =>
	request(app).get(`${ORDERS}/favorites`).set(authHeader(token)).query(query);

const topUp = (token, amount) =>
	request(app).post('/api/v1/wallet/demo-topup').set(authHeader(token)).send({ amount });
const walletOf = (token) => request(app).get('/api/v1/wallet').set(authHeader(token));
const freezeDeal = (token, orderId) =>
	request(app).post(`${ORDERS}/${orderId}/deal/freeze`).set(authHeader(token));
const beginDeal = (token, orderId) =>
	request(app).post(`${ORDERS}/${orderId}/deal/start`).set(authHeader(token));
const dealOf = (token, orderId) =>
	request(app).get(`${ORDERS}/${orderId}/deal`).set(authHeader(token));

// Пополняет демо-счёт заказчика и резервирует средства под сделку
const fundDeal = async (customer, orderId) => {
	await topUp(customer.accessToken, 1_000_000);
	const res = await freezeDeal(customer.accessToken, orderId);
	expect(res.status).toBe(200);
	return res;
};

// Рейтинг заказчика в базе (в продакшене он будет считаться из отзывов)
const setRating = (userId, ratingAvg, ratingCount = 5) =>
	prisma.profile.update({ where: { userId }, data: { ratingAvg, ratingCount } });

// Создаёт заказ напрямую в базе, минуя API
const insertOrder = (customerId, overrides = {}) =>
	prisma.order.create({ data: { customerId, ...validOrder(), ...overrides } });

// Имена полей из ошибок валидации без номеров элементов (tools.0 -> tools)
const errorFields = (res) => res.body.errors.map((error) => error.field.split('.')[0]);

beforeEach(resetDb);

describe('POST /orders: создание', () => {
	it('заказчик создаёт заказ: он открыт и привязан к автору', async () => {
		const customer = await createCustomer();

		const res = await postOrder(customer.accessToken, validOrder());

		expect(res.status).toBe(201);
		expect(res.body.data.order).toMatchObject({
			title: 'Разработка лендинга для магазина',
			budget: 40000,
			tools: ['React', 'Node.js'],
			status: 'OPEN',
			customer: { id: customer.id, name: 'Анна Заказчикова' },
		});
		const saved = await prisma.order.findUnique({ where: { id: res.body.data.order.id } });
		expect(saved.customerId).toBe(customer.id);
	});

	it('список инструментов по умолчанию пустой', async () => {
		const customer = await createCustomer();
		const body = validOrder();
		delete body.tools;

		const res = await postOrder(customer.accessToken, body);

		expect(res.status).toBe(201);
		expect(res.body.data.order.tools).toEqual([]);
	});

	it('исполнитель не может создавать заказы: 403', async () => {
		const freelancer = await createFreelancer();

		const res = await postOrder(freelancer.accessToken, validOrder());

		expect(res.status).toBe(403);
		expect(await prisma.order.count()).toBe(0);
	});

	it('без токена: 401', async () => {
		const res = await request(app).post(ORDERS).send(validOrder());

		expect(res.status).toBe(401);
	});

	it('заблокированный заказчик с действующим токеном: 401', async () => {
		const customer = await createCustomer();
		await prisma.user.update({ where: { id: customer.id }, data: { isActive: false } });

		const res = await postOrder(customer.accessToken, validOrder());

		expect(res.status).toBe(401);
		expect(await prisma.order.count()).toBe(0);
	});

	it('игнорирует customerId и status из запроса', async () => {
		const customer = await createCustomer();
		const other = await createCustomer('other@example.com');

		const res = await postOrder(
			customer.accessToken,
			validOrder({ customerId: other.id, status: 'COMPLETED' }),
		);

		expect(res.status).toBe(201);
		expect(res.body.data.order.status).toBe('OPEN');
		const saved = await prisma.order.findUnique({ where: { id: res.body.data.order.id } });
		expect(saved.customerId).toBe(customer.id);
	});

	it('не раскрывает e-mail заказчика в ответе', async () => {
		const customer = await createCustomer();

		const res = await postOrder(customer.accessToken, validOrder());

		expect(JSON.stringify(res.body)).not.toContain('customer@example.com');
	});

	it.each([
		['title', { title: undefined }],
		['title', { title: 'abc' }],
		['title', { title: 'я'.repeat(151) }],
		['description', { description: 'коротко' }],
		['description', { description: 'я'.repeat(5001) }],
		['budget', { budget: 50 }],
		['budget', { budget: 100000001 }],
		['budget', { budget: 1000.5 }],
		['budget', { budget: '40000' }],
		['tools', { tools: Array.from({ length: 21 }, (_, i) => `tool${i}`) }],
		['tools', { tools: [''] }],
	])('отклоняет некорректное поле %s (случай №%#)', async (field, overrides) => {
		const customer = await createCustomer();

		const res = await postOrder(customer.accessToken, validOrder(overrides));

		expect(res.status).toBe(400);
		expect(errorFields(res)).toContain(field);
		expect(await prisma.order.count()).toBe(0);
	});
});

describe('GET /orders: список', () => {
	it('исполнитель видит только открытые заказы', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		await insertOrder(customer.id, { title: 'Открытый заказ' });
		await insertOrder(customer.id, { title: 'Отменённый заказ', status: 'CANCELLED' });
		await insertOrder(customer.id, { title: 'Заказ в работе', status: 'IN_PROGRESS' });

		const res = await listOrders(freelancer.accessToken);

		expect(res.status).toBe(200);
		expect(res.body.data.items.map((order) => order.title)).toEqual(['Открытый заказ']);
		expect(res.body.data.total).toBe(1);
	});

	it('без токена: 401', async () => {
		const res = await request(app).get(ORDERS);

		expect(res.status).toBe(401);
	});

	it('сортирует от новых к старым', async () => {
		const customer = await createCustomer();
		await insertOrder(customer.id, { title: 'Январь', createdAt: new Date('2026-01-01') });
		await insertOrder(customer.id, { title: 'Март', createdAt: new Date('2026-03-01') });
		await insertOrder(customer.id, { title: 'Февраль', createdAt: new Date('2026-02-01') });

		const res = await listOrders(customer.accessToken);

		expect(res.body.data.items.map((order) => order.title)).toEqual(['Март', 'Февраль', 'Январь']);
	});

	it('разбивает на страницы', async () => {
		const customer = await createCustomer();
		await prisma.order.createMany({
			data: Array.from({ length: 25 }, (_, i) => ({
				customerId: customer.id,
				...validOrder({ title: `Заказ номер ${i + 1}` }),
			})),
		});

		const third = await listOrders(customer.accessToken, { page: 3, limit: 10 });
		const byDefault = await listOrders(customer.accessToken);

		expect(third.body.data).toMatchObject({ total: 25, page: 3, limit: 10, pages: 3 });
		expect(third.body.data.items).toHaveLength(5);
		expect(byDefault.body.data.items).toHaveLength(10);
	});

	it.each([
		['limit', { limit: 51 }],
		['limit', { limit: 0 }],
		['page', { page: 0 }],
		['page', { page: 'abc' }],
		['budgetMin', { budgetMin: -1 }],
	])('отклоняет некорректный параметр %s (случай №%#)', async (field, query) => {
		const customer = await createCustomer();

		const res = await listOrders(customer.accessToken, query);

		expect(res.status).toBe(400);
		expect(errorFields(res)).toContain(field);
	});

	it('отклоняет budgetMin больше budgetMax', async () => {
		const customer = await createCustomer();

		const res = await listOrders(customer.accessToken, { budgetMin: 5000, budgetMax: 1000 });

		expect(res.status).toBe(400);
	});

	it('фильтрует по бюджету', async () => {
		const customer = await createCustomer();
		await insertOrder(customer.id, { title: 'Дешёвый', budget: 10000 });
		await insertOrder(customer.id, { title: 'Средний', budget: 50000 });
		await insertOrder(customer.id, { title: 'Дорогой', budget: 200000 });

		const res = await listOrders(customer.accessToken, { budgetMin: 40000, budgetMax: 100000 });

		expect(res.body.data.items.map((order) => order.title)).toEqual(['Средний']);
	});

	it('фильтрует по инструментам: подходит любой из перечисленных', async () => {
		const customer = await createCustomer();
		await insertOrder(customer.id, { title: 'Первый', tools: ['React'] });
		await insertOrder(customer.id, { title: 'Второй', tools: ['Vue.js', 'Node.js'] });
		await insertOrder(customer.id, { title: 'Третий', tools: ['PHP'] });

		const res = await listOrders(customer.accessToken, { tools: 'React,Vue.js' });

		expect(res.body.data.items.map((order) => order.title).sort()).toEqual(['Второй', 'Первый']);
	});

	it('ищет по названию без учёта регистра', async () => {
		const customer = await createCustomer();
		await insertOrder(customer.id, { title: 'Landing page for a shop' });
		await insertOrder(customer.id, { title: 'Интернет-магазин на Vue' });

		const res = await listOrders(customer.accessToken, { search: 'LANDING' });

		expect(res.body.data.items.map((order) => order.title)).toEqual(['Landing page for a shop']);
	});

	it('символ % в поиске не работает как маска', async () => {
		const customer = await createCustomer();
		await insertOrder(customer.id, { title: 'Разработка лендинга' });

		const res = await listOrders(customer.accessToken, { search: '%' });

		expect(res.body.data.items).toHaveLength(0);
	});

	it('символ % ищется как обычный символ', async () => {
		const customer = await createCustomer();
		await insertOrder(customer.id, { title: 'Скидка 50% на разработку' });
		await insertOrder(customer.id, { title: 'Разработка лендинга' });

		const res = await listOrders(customer.accessToken, { search: '50%' });

		expect(res.body.data.items.map((order) => order.title)).toEqual(['Скидка 50% на разработку']);
	});

	it('не отдаёт в списке описание и e-mail заказчика', async () => {
		const customer = await createCustomer();
		await insertOrder(customer.id);

		const res = await listOrders(customer.accessToken);

		expect(res.body.data.items[0].description).toBeUndefined();
		expect(JSON.stringify(res.body)).not.toContain('customer@example.com');
	});
});

describe('GET /orders/:id: просмотр', () => {
	it('любой вошедший видит открытый заказ с описанием', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);

		const res = await getOrder(freelancer.accessToken, order.id);

		expect(res.status).toBe(200);
		expect(res.body.data.order.description).toBe(order.description);
		expect(res.body.data.order.customer.name).toBe('Анна Заказчикова');
	});

	it('несуществующий заказ: 404', async () => {
		const customer = await createCustomer();

		const res = await getOrder(customer.accessToken, 'no-such-id');

		expect(res.status).toBe(404);
	});

	it('отменённый заказ виден только автору', async () => {
		const author = await createCustomer();
		const other = await createCustomer('other@example.com');
		const order = await insertOrder(author.id, { status: 'CANCELLED' });

		const forAuthor = await getOrder(author.accessToken, order.id);
		const forOther = await getOrder(other.accessToken, order.id);

		expect(forAuthor.status).toBe(200);
		expect(forOther.status).toBe(404);
	});

	it('без токена: 401', async () => {
		const customer = await createCustomer();
		const order = await insertOrder(customer.id);

		const res = await request(app).get(`${ORDERS}/${order.id}`);

		expect(res.status).toBe(401);
	});
});

describe('PATCH /orders/:id: изменение', () => {
	it('автор меняет поля, остальные не затрагиваются', async () => {
		const customer = await createCustomer();
		const order = await insertOrder(customer.id);

		const res = await patchOrder(customer.accessToken, order.id, {
			title: 'Новое название заказа',
			budget: 60000,
		});

		expect(res.status).toBe(200);
		const saved = await prisma.order.findUnique({ where: { id: order.id } });
		expect(saved.title).toBe('Новое название заказа');
		expect(saved.budget).toBe(60000);
		expect(saved.description).toBe(order.description);
		expect(saved.tools).toEqual(['React', 'Node.js']);
	});

	it('список инструментов можно очистить', async () => {
		const customer = await createCustomer();
		const order = await insertOrder(customer.id);

		await patchOrder(customer.accessToken, order.id, { tools: [] });

		expect((await prisma.order.findUnique({ where: { id: order.id } })).tools).toEqual([]);
	});

	it('чужой заказ изменить нельзя: 403', async () => {
		const author = await createCustomer();
		const other = await createCustomer('other@example.com');
		const order = await insertOrder(author.id);

		const res = await patchOrder(other.accessToken, order.id, { title: 'Взломанное название' });

		expect(res.status).toBe(403);
		expect((await prisma.order.findUnique({ where: { id: order.id } })).title).toBe(order.title);
	});

	it('исполнитель изменить заказ не может: 403', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);

		const res = await patchOrder(freelancer.accessToken, order.id, {
			title: 'Взломанное название',
		});

		expect(res.status).toBe(403);
	});

	it('не позволяет менять статус и автора через тело запроса', async () => {
		const customer = await createCustomer();
		const other = await createCustomer('other@example.com');
		const order = await insertOrder(customer.id);

		await patchOrder(customer.accessToken, order.id, {
			title: 'Новое название заказа',
			status: 'COMPLETED',
			customerId: other.id,
		});

		const saved = await prisma.order.findUnique({ where: { id: order.id } });
		expect(saved.status).toBe('OPEN');
		expect(saved.customerId).toBe(customer.id);
	});

	it('заказ не в статусе OPEN изменить нельзя: 409', async () => {
		const customer = await createCustomer();
		const order = await insertOrder(customer.id, { status: 'IN_PROGRESS' });

		const res = await patchOrder(customer.accessToken, order.id, {
			title: 'Новое название заказа',
		});

		expect(res.status).toBe(409);
	});

	it('пустое тело запроса: 400', async () => {
		const customer = await createCustomer();
		const order = await insertOrder(customer.id);

		const res = await patchOrder(customer.accessToken, order.id, {});

		expect(res.status).toBe(400);
	});

	it('некорректный бюджет: 400', async () => {
		const customer = await createCustomer();
		const order = await insertOrder(customer.id);

		const res = await patchOrder(customer.accessToken, order.id, { budget: -5 });

		expect(res.status).toBe(400);
		expect(errorFields(res)).toContain('budget');
	});

	it('несуществующий заказ: 404', async () => {
		const customer = await createCustomer();

		const res = await patchOrder(customer.accessToken, 'no-such-id', { budget: 5000 });

		expect(res.status).toBe(404);
	});
});

describe('POST /orders/:id/cancel: отмена', () => {
	it('автор отменяет открытый заказ, он пропадает из списка', async () => {
		const customer = await createCustomer();
		const order = await insertOrder(customer.id);

		const res = await cancelOrder(customer.accessToken, order.id);
		const list = await listOrders(customer.accessToken);

		expect(res.status).toBe(200);
		expect(res.body.data.order.status).toBe('CANCELLED');
		expect(list.body.data.items).toHaveLength(0);
	});

	it('чужой заказ отменить нельзя: 403', async () => {
		const author = await createCustomer();
		const other = await createCustomer('other@example.com');
		const order = await insertOrder(author.id);

		const res = await cancelOrder(other.accessToken, order.id);

		expect(res.status).toBe(403);
		expect((await prisma.order.findUnique({ where: { id: order.id } })).status).toBe('OPEN');
	});

	it('исполнитель отменить заказ не может: 403', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);

		const res = await cancelOrder(freelancer.accessToken, order.id);

		expect(res.status).toBe(403);
	});

	it('повторная отмена: 409', async () => {
		const customer = await createCustomer();
		const order = await insertOrder(customer.id);
		await cancelOrder(customer.accessToken, order.id);

		const res = await cancelOrder(customer.accessToken, order.id);

		expect(res.status).toBe(409);
	});

	it('заказ в работе отменить нельзя: 409', async () => {
		const customer = await createCustomer();
		const order = await insertOrder(customer.id, { status: 'IN_PROGRESS' });

		const res = await cancelOrder(customer.accessToken, order.id);

		expect(res.status).toBe(409);
	});
});
describe('PUT/DELETE /orders/:id/favorite: избранное', () => {
	it('исполнитель добавляет заказ в избранное', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);

		const res = await putFavorite(freelancer.accessToken, order.id);

		expect(res.status).toBe(200);
		expect(await prisma.favoriteOrder.count({ where: { userId: freelancer.id } })).toBe(1);
	});

	it('повторное добавление не создаёт дубликат', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);

		const first = await putFavorite(freelancer.accessToken, order.id);
		const second = await putFavorite(freelancer.accessToken, order.id);

		expect(first.status).toBe(200);
		expect(second.status).toBe(200);
		expect(await prisma.favoriteOrder.count()).toBe(1);
	});

	it('заказчик не может добавлять в избранное: 403', async () => {
		const customer = await createCustomer();
		const order = await insertOrder(customer.id);

		const res = await putFavorite(customer.accessToken, order.id);

		expect(res.status).toBe(403);
		expect(await prisma.favoriteOrder.count()).toBe(0);
	});

	it('без токена: 401', async () => {
		const customer = await createCustomer();
		const order = await insertOrder(customer.id);

		const res = await request(app).put(`${ORDERS}/${order.id}/favorite`);

		expect(res.status).toBe(401);
	});

	it('несуществующий заказ: 404', async () => {
		const freelancer = await createFreelancer();

		const res = await putFavorite(freelancer.accessToken, 'no-such-id');

		expect(res.status).toBe(404);
	});

	it('отменённый заказ нельзя добавить: 404, наличие заказа не раскрывается', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id, { status: 'CANCELLED' });

		const res = await putFavorite(freelancer.accessToken, order.id);

		expect(res.status).toBe(404);
		expect(await prisma.favoriteOrder.count()).toBe(0);
	});

	it('исполнитель убирает заказ из избранного', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);
		await putFavorite(freelancer.accessToken, order.id);

		const res = await deleteFavorite(freelancer.accessToken, order.id);

		expect(res.status).toBe(200);
		expect(await prisma.favoriteOrder.count()).toBe(0);
	});

	it('удаление заказа, которого нет в избранном: 200', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);

		const res = await deleteFavorite(freelancer.accessToken, order.id);

		expect(res.status).toBe(200);
	});

	it('заказчик не может удалять из избранного: 403', async () => {
		const customer = await createCustomer();
		const order = await insertOrder(customer.id);

		const res = await deleteFavorite(customer.accessToken, order.id);

		expect(res.status).toBe(403);
	});
});

describe('isFavorite: избранное личное', () => {
	it('в списке сердечко видит только тот, кто его поставил', async () => {
		const customer = await createCustomer();
		const freelancerA = await createFreelancer('a@example.com');
		const freelancerB = await createFreelancer('b@example.com');
		const order = await insertOrder(customer.id);
		await putFavorite(freelancerA.accessToken, order.id);

		const forA = await listOrders(freelancerA.accessToken);
		const forB = await listOrders(freelancerB.accessToken);

		expect(forA.body.data.items[0].isFavorite).toBe(true);
		expect(forB.body.data.items[0].isFavorite).toBe(false);
	});

	it('в карточке заказа тоже только своё сердечко', async () => {
		const customer = await createCustomer();
		const freelancerA = await createFreelancer('a@example.com');
		const freelancerB = await createFreelancer('b@example.com');
		const order = await insertOrder(customer.id);
		await putFavorite(freelancerA.accessToken, order.id);

		const forA = await getOrder(freelancerA.accessToken, order.id);
		const forB = await getOrder(freelancerB.accessToken, order.id);

		expect(forA.body.data.order.isFavorite).toBe(true);
		expect(forB.body.data.order.isFavorite).toBe(false);
	});

	it('удаление у одного исполнителя не затрагивает другого', async () => {
		const customer = await createCustomer();
		const freelancerA = await createFreelancer('a@example.com');
		const freelancerB = await createFreelancer('b@example.com');
		const order = await insertOrder(customer.id);
		await putFavorite(freelancerA.accessToken, order.id);
		await putFavorite(freelancerB.accessToken, order.id);

		await deleteFavorite(freelancerA.accessToken, order.id);

		const forB = await listOrders(freelancerB.accessToken);
		expect(forB.body.data.items[0].isFavorite).toBe(true);
		expect(await prisma.favoriteOrder.count()).toBe(1);
	});

	it('у только что созданного заказа isFavorite: false', async () => {
		const customer = await createCustomer();

		const res = await postOrder(customer.accessToken, validOrder());

		expect(res.body.data.order.isFavorite).toBe(false);
	});
});

describe('GET /orders/favorites: вкладка «Избранное»', () => {
	it('возвращает только мои заказы, последние добавленные сверху', async () => {
		const customer = await createCustomer();
		const freelancerA = await createFreelancer('a@example.com');
		const freelancerB = await createFreelancer('b@example.com');
		const first = await insertOrder(customer.id, { title: 'Добавлен первым' });
		const second = await insertOrder(customer.id, { title: 'Добавлен вторым' });
		const foreign = await insertOrder(customer.id, { title: 'Чужое сердечко' });
		await prisma.favoriteOrder.createMany({
			data: [
				{ userId: freelancerA.id, orderId: first.id, createdAt: new Date('2026-01-01') },
				{ userId: freelancerA.id, orderId: second.id, createdAt: new Date('2026-02-01') },
				{ userId: freelancerB.id, orderId: foreign.id },
			],
		});

		const res = await listFavorites(freelancerA.accessToken);

		expect(res.status).toBe(200);
		expect(res.body.data.items.map((order) => order.title)).toEqual([
			'Добавлен вторым',
			'Добавлен первым',
		]);
		expect(res.body.data.items.every((order) => order.isFavorite)).toBe(true);
		expect(res.body.data.total).toBe(2);
	});

	it('/favorites не принимается за id заказа', async () => {
		const freelancer = await createFreelancer();

		const res = await listFavorites(freelancer.accessToken);

		expect(res.status).toBe(200);
		expect(res.body.data.items).toEqual([]);
	});

	it('заказчик: 403', async () => {
		const customer = await createCustomer();

		const res = await listFavorites(customer.accessToken);

		expect(res.status).toBe(403);
	});

	it('без токена: 401', async () => {
		const res = await request(app).get(`${ORDERS}/favorites`);

		expect(res.status).toBe(401);
	});

	it('отменённый заказ пропадает из избранного', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);
		await putFavorite(freelancer.accessToken, order.id);

		await cancelOrder(customer.accessToken, order.id);
		const res = await listFavorites(freelancer.accessToken);

		expect(res.body.data.items).toHaveLength(0);
		expect(res.body.data.total).toBe(0);
	});

	it('разбивает на страницы', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		for (let i = 1; i <= 12; i++) {
			const order = await insertOrder(customer.id, { title: `Заказ номер ${i}` });
			await prisma.favoriteOrder.create({
				data: { userId: freelancer.id, orderId: order.id, createdAt: new Date(2026, 0, i) },
			});
		}

		const res = await listFavorites(freelancer.accessToken, { page: 3, limit: 5 });

		expect(res.body.data).toMatchObject({ total: 12, page: 3, limit: 5, pages: 3 });
		expect(res.body.data.items).toHaveLength(2);
	});

	it('некорректная страница: 400', async () => {
		const freelancer = await createFreelancer();

		const res = await listFavorites(freelancer.accessToken, { page: 0 });

		expect(res.status).toBe(400);
	});
});

describe('Рейтинг заказчика в списке', () => {
	it('пока нет отзывов, rating равен null', async () => {
		const customer = await createCustomer();
		await insertOrder(customer.id);

		const res = await listOrders(customer.accessToken);

		expect(res.body.data.items[0].customer).toMatchObject({ rating: null, reviewsCount: 0 });
	});

	it('отдаёт рейтинг и число отзывов', async () => {
		const customer = await createCustomer();
		await setRating(customer.id, 4.9, 10);
		await insertOrder(customer.id);

		const res = await listOrders(customer.accessToken);

		expect(res.body.data.items[0].customer).toMatchObject({ rating: 4.9, reviewsCount: 10 });
	});

	it('minRating оставляет только заказчиков с рейтингом не ниже порога', async () => {
		const high = await createCustomer('high@example.com');
		const low = await createCustomer('low@example.com');
		await setRating(high.id, 4.9);
		await setRating(low.id, 4.2);
		await insertOrder(high.id, { title: 'Высокий рейтинг' });
		await insertOrder(low.id, { title: 'Низкий рейтинг' });

		const res = await listOrders(high.accessToken, { minRating: 4.8 });

		expect(res.body.data.items.map((order) => order.title)).toEqual(['Высокий рейтинг']);
	});

	it('заказчик без отзывов не попадает под minRating', async () => {
		const customer = await createCustomer();
		await insertOrder(customer.id);

		const res = await listOrders(customer.accessToken, { minRating: 4.8 });

		expect(res.body.data.items).toHaveLength(0);
	});

	it('minRating вне диапазона: 400', async () => {
		const customer = await createCustomer();

		const res = await listOrders(customer.accessToken, { minRating: 6 });

		expect(res.status).toBe(400);
		expect(errorFields(res)).toContain('minRating');
	});
});
describe('POST /orders: дедлайн', () => {
	it('сохраняет дедлайн и отдаёт его датой ГГГГ-ММ-ДД', async () => {
		const customer = await createCustomer();

		const res = await postOrder(customer.accessToken, { ...validOrder(), deadline: '2099-12-31' });

		expect(res.status).toBe(201);
		expect(res.body.data.order.deadline).toBe('2099-12-31');
	});

	it('без дедлайна поле равно null', async () => {
		const customer = await createCustomer();

		const res = await postOrder(customer.accessToken, validOrder());

		expect(res.status).toBe(201);
		expect(res.body.data.order.deadline).toBeNull();
	});

	it('дедлайн в прошлом: 400', async () => {
		const customer = await createCustomer();

		const res = await postOrder(customer.accessToken, { ...validOrder(), deadline: '2000-01-01' });

		expect(res.status).toBe(400);
	});

	it('дедлайн в неверном формате: 400', async () => {
		const customer = await createCustomer();

		const res = await postOrder(customer.accessToken, { ...validOrder(), deadline: '31.12.2099' });

		expect(res.status).toBe(400);
	});
});

describe('POST /orders: этапы', () => {
	const stage = (title, budget) => ({ title, budget });

	it('сохраняет этапы по порядку и отдаёт их в карточке заказа', async () => {
		const customer = await createCustomer();
		const body = {
			...validOrder(),
			budget: 300000,
			stages: [stage('Дизайн', 100000), stage('Вёрстка', 120000), stage('Запуск', 80000)],
		};

		const created = await postOrder(customer.accessToken, body);
		expect(created.status).toBe(201);

		const res = await getOrder(customer.accessToken, created.body.data.order.id);

		expect(res.status).toBe(200);
		expect(res.body.data.order.stages).toEqual([
			{ position: 1, title: 'Дизайн', budget: 100000 },
			{ position: 2, title: 'Вёрстка', budget: 120000 },
			{ position: 3, title: 'Запуск', budget: 80000 },
		]);
	});

	it('сумма этапов не равна бюджету: 400', async () => {
		const customer = await createCustomer();
		const body = {
			...validOrder(),
			budget: 300000,
			stages: [stage('Дизайн', 100000), stage('Вёрстка', 100000)],
		};

		const res = await postOrder(customer.accessToken, body);

		expect(res.status).toBe(400);
	});

	it('меньше двух этапов: 400', async () => {
		const customer = await createCustomer();
		const body = { ...validOrder(), budget: 100000, stages: [stage('Всё сразу', 100000)] };

		const res = await postOrder(customer.accessToken, body);

		expect(res.status).toBe(400);
	});

	it('больше десяти этапов: 400', async () => {
		const customer = await createCustomer();
		const stages = Array.from({ length: 11 }, (_, i) => stage(`Этап номер ${i + 1}`, 1000));
		const body = { ...validOrder(), budget: 11000, stages };

		const res = await postOrder(customer.accessToken, body);

		expect(res.status).toBe(400);
	});

	it('слишком короткое название этапа: 400', async () => {
		const customer = await createCustomer();
		const body = {
			...validOrder(),
			budget: 2000,
			stages: [stage('А', 1000), stage('Второй этап', 1000)],
		};

		const res = await postOrder(customer.accessToken, body);

		expect(res.status).toBe(400);
	});

	it('в списке этапы не отдаются', async () => {
		const customer = await createCustomer();
		await postOrder(customer.accessToken, {
			...validOrder(),
			budget: 2000,
			stages: [stage('Первый этап', 1000), stage('Второй этап', 1000)],
		});

		const res = await listOrders(customer.accessToken);

		expect(res.status).toBe(200);
		expect(res.body.data.items[0]).not.toHaveProperty('stages');
	});
});
describe('GET /orders: поиск по инструментам', () => {
	it('находит заказ по инструменту без учёта регистра и по части названия', async () => {
		const customer = await createCustomer();
		await postOrder(customer.accessToken, {
			...validOrder(),
			title: 'Разработка CRM',
			tools: ['React', 'Node.js'],
		});
		await postOrder(customer.accessToken, {
			...validOrder(),
			title: 'Лендинг для кафе',
			tools: ['Figma'],
		});

		const byFullName = await listOrders(customer.accessToken, { search: 'react' });
		const byPart = await listOrders(customer.accessToken, { search: 'node' });

		expect(byFullName.body.data.items.map((order) => order.title)).toEqual(['Разработка CRM']);
		expect(byPart.body.data.items.map((order) => order.title)).toEqual(['Разработка CRM']);
	});

	it('после изменения списка инструментов поиск находит по новым', async () => {
		const customer = await createCustomer();
		const created = await postOrder(customer.accessToken, {
			...validOrder(),
			title: 'Разработка CRM',
			tools: ['React'],
		});

		await request(app)
			.patch(`${ORDERS}/${created.body.data.order.id}`)
			.set(authHeader(customer.accessToken))
			.send({ tools: ['Vue.js'] });

		const oldTool = await listOrders(customer.accessToken, { search: 'react' });
		const newTool = await listOrders(customer.accessToken, { search: 'vue' });

		expect(oldTool.body.data.items).toHaveLength(0);
		expect(newTool.body.data.items).toHaveLength(1);
	});
});
const listMine = (token, query = {}) =>
	request(app).get(`${ORDERS}/mine`).set(authHeader(token)).query(query);

describe('GET /orders/mine: мои заказы', () => {
	it('возвращает мои заказы любого статуса и не показывает чужие', async () => {
		const me = await createCustomer('me@example.com');
		const other = await createCustomer('other@example.com');
		await insertOrder(me.id, { title: 'Мой открытый' });
		await insertOrder(me.id, { title: 'Мой отменённый', status: 'CANCELLED' });
		await insertOrder(other.id, { title: 'Чужой' });

		const res = await listMine(me.accessToken);

		expect(res.status).toBe(200);
		expect(res.body.data.items.map((order) => order.title).sort()).toEqual([
			'Мой открытый',
			'Мой отменённый',
		]);
		expect(res.body.data.total).toBe(2);
	});

	it('фильтрует по статусам', async () => {
		const me = await createCustomer();
		await insertOrder(me.id, { title: 'Открытый' });
		await insertOrder(me.id, { title: 'В работе', status: 'IN_PROGRESS' });
		await insertOrder(me.id, { title: 'Завершён', status: 'COMPLETED' });
		await insertOrder(me.id, { title: 'Отменён', status: 'CANCELLED' });

		const open = await listMine(me.accessToken, { status: 'OPEN' });
		const done = await listMine(me.accessToken, { status: 'COMPLETED,CANCELLED' });

		expect(open.body.data.items.map((order) => order.title)).toEqual(['Открытый']);
		expect(done.body.data.items.map((order) => order.title).sort()).toEqual([
			'Завершён',
			'Отменён',
		]);
	});

	it('исполнитель: 403', async () => {
		const freelancer = await createFreelancer();

		const res = await listMine(freelancer.accessToken);

		expect(res.status).toBe(403);
	});

	it('без токена: 401', async () => {
		const res = await request(app).get(`${ORDERS}/mine`);

		expect(res.status).toBe(401);
	});

	it('неизвестный статус: 400', async () => {
		const me = await createCustomer();

		const res = await listMine(me.accessToken, { status: 'HACKED' });

		expect(res.status).toBe(400);
	});

	it('разбивает на страницы', async () => {
		const me = await createCustomer();
		for (let i = 1; i <= 12; i++) {
			await insertOrder(me.id, { title: `Заказ номер ${i}` });
		}

		const res = await listMine(me.accessToken, { page: 2, limit: 5 });

		expect(res.body.data).toMatchObject({ total: 12, page: 2, limit: 5, pages: 3 });
		expect(res.body.data.items).toHaveLength(5);
	});
});

describe('PATCH /orders/:id: дедлайн и этапы', () => {
	const stagesFor = (first, second) => [
		{ title: 'Дизайн', budget: first },
		{ title: 'Вёрстка', budget: second },
	];

	const patch = (token, id, body) =>
		request(app).patch(`${ORDERS}/${id}`).set(authHeader(token)).send(body);

	const createWithStages = async (customer) => {
		const created = await postOrder(customer.accessToken, {
			...validOrder(),
			budget: 50000,
			stages: stagesFor(30000, 20000),
		});
		return created.body.data.order.id;
	};

	it('устанавливает и очищает дедлайн', async () => {
		const customer = await createCustomer();
		const created = await postOrder(customer.accessToken, validOrder());
		const id = created.body.data.order.id;

		const set = await patch(customer.accessToken, id, { deadline: '2099-01-01' });
		const cleared = await patch(customer.accessToken, id, { deadline: null });

		expect(set.body.data.order.deadline).toBe('2099-01-01');
		expect(cleared.body.data.order.deadline).toBeNull();
	});

	it('дедлайн в прошлом: 400', async () => {
		const customer = await createCustomer();
		const created = await postOrder(customer.accessToken, validOrder());

		const res = await patch(customer.accessToken, created.body.data.order.id, {
			deadline: '2000-01-01',
		});

		expect(res.status).toBe(400);
	});

	it('заменяет этапы, бюджет становится суммой этапов', async () => {
		const customer = await createCustomer();
		const id = await createWithStages(customer);

		const res = await patch(customer.accessToken, id, {
			stages: [
				{ title: 'Дизайн', budget: 10000 },
				{ title: 'Вёрстка', budget: 20000 },
				{ title: 'Тесты', budget: 30000 },
			],
		});

		expect(res.status).toBe(200);
		expect(res.body.data.order.budget).toBe(60000);
		expect(res.body.data.order.stages.map((item) => item.title)).toEqual([
			'Дизайн',
			'Вёрстка',
			'Тесты',
		]);
	});

	it('stages: null убирает этапы, бюджет можно менять', async () => {
		const customer = await createCustomer();
		const id = await createWithStages(customer);

		const res = await patch(customer.accessToken, id, { stages: null, budget: 70000 });

		expect(res.status).toBe(200);
		expect(res.body.data.order.stages).toEqual([]);
		expect(res.body.data.order.budget).toBe(70000);
	});

	it('сумма этапов не равна переданному бюджету: 400', async () => {
		const customer = await createCustomer();
		const id = await createWithStages(customer);

		const res = await patch(customer.accessToken, id, {
			budget: 100000,
			stages: stagesFor(30000, 20000),
		});

		expect(res.status).toBe(400);
		expect(errorFields(res)).toContain('budget');
	});

	it('у заказа есть этапы: менять только бюджет нельзя: 400', async () => {
		const customer = await createCustomer();
		const id = await createWithStages(customer);

		const res = await patch(customer.accessToken, id, { budget: 90000 });

		expect(res.status).toBe(400);
		const saved = await prisma.order.findUnique({ where: { id } });
		expect(saved.budget).toBe(50000);
	});
});
describe('Необязательные поля заказа', () => {
	it('создаёт заказ только с названием и инструментами', async () => {
		const customer = await createCustomer();

		const res = await postOrder(customer.accessToken, {
			title: 'Заказ без описания и бюджета',
			tools: ['React'],
		});

		expect(res.status).toBe(201);
		expect(res.body.data.order).toMatchObject({ description: null, budget: null });
	});

	it('с этапами без бюджета: бюджет равен сумме этапов', async () => {
		const customer = await createCustomer();

		const res = await postOrder(customer.accessToken, {
			title: 'Заказ с этапами',
			stages: [
				{ title: 'Дизайн', budget: 30000 },
				{ title: 'Вёрстка', budget: 20000 },
			],
		});

		expect(res.status).toBe(201);
		expect(res.body.data.order.budget).toBe(50000);
	});

	it('описание из пробелов: 400', async () => {
		const customer = await createCustomer();

		const res = await postOrder(customer.accessToken, {
			title: 'Заказ с пустым описанием',
			description: '   ',
		});

		expect(res.status).toBe(400);
	});

	it('описание и бюджет можно очистить при изменении', async () => {
		const customer = await createCustomer();
		const created = await postOrder(customer.accessToken, {
			title: 'Заказ с описанием и бюджетом',
			description: 'Подробное описание заказа',
			budget: 40000,
		});

		const res = await request(app)
			.patch(`${ORDERS}/${created.body.data.order.id}`)
			.set(authHeader(customer.accessToken))
			.send({ description: null, budget: null });

		expect(res.status).toBe(200);
		expect(res.body.data.order).toMatchObject({ description: null, budget: null });
	});

	it('заказы без бюджета видны без фильтра и не попадают под фильтр по бюджету', async () => {
		const customer = await createCustomer();
		await postOrder(customer.accessToken, { title: 'Без бюджета заказ' });
		await postOrder(customer.accessToken, { title: 'С бюджетом заказ', budget: 50000 });

		const all = await listOrders(customer.accessToken);
		const filtered = await listOrders(customer.accessToken, { budgetMin: 1000 });

		expect(all.body.data.items).toHaveLength(2);
		expect(filtered.body.data.items.map((order) => order.title)).toEqual(['С бюджетом заказ']);
	});
});

const respondTo = (token, id) =>
	request(app).post(`${ORDERS}/${id}/respond`).set(authHeader(token));
const chooseResponse = (token, orderId, responseId) =>
	request(app).post(`${ORDERS}/${orderId}/responses/${responseId}/select`).set(authHeader(token));
const dismissResponse = (token, orderId, responseId) =>
	request(app).post(`${ORDERS}/${orderId}/responses/${responseId}/reject`).set(authHeader(token));
const removeOrder = (token, id) => request(app).delete(`${ORDERS}/${id}`).set(authHeader(token));
const notificationsOf = (token, query = {}) =>
	request(app).get('/api/v1/notifications').set(authHeader(token)).query(query);

// id отклика конкретного исполнителя, глазами автора заказа
const responseIdOf = async (customer, orderId, freelancerId) => {
	const res = await getOrder(customer.accessToken, orderId);
	return res.body.data.order.responses.find((item) => item.freelancer.id === freelancerId).id;
};

describe('POST /orders/:id/respond: отклик', () => {
	it('исполнитель откликается: отклик сохранён, заказчик получил уведомление', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id, { title: 'Заказ для отклика' });

		const res = await respondTo(freelancer.accessToken, order.id);

		expect(res.status).toBe(201);
		expect(res.body.data.order.myResponse.status).toBe('PENDING');
		expect(await prisma.orderResponse.count({ where: { orderId: order.id } })).toBe(1);
		const notifications = await notificationsOf(customer.accessToken);
		expect(notifications.body.data.items[0]).toMatchObject({
			type: 'ORDER_RESPONSE',
			body: 'Заказ для отклика',
			orderId: order.id,
		});
	});

	it('повторный отклик: 409, отклик один', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);
		await respondTo(freelancer.accessToken, order.id);

		const res = await respondTo(freelancer.accessToken, order.id);

		expect(res.status).toBe(409);
		expect(await prisma.orderResponse.count()).toBe(1);
	});

	it('заказчик откликнуться не может: 403', async () => {
		const customer = await createCustomer();
		const order = await insertOrder(customer.id);

		const res = await respondTo(customer.accessToken, order.id);

		expect(res.status).toBe(403);
	});

	it('на не открытый заказ откликнуться нельзя: 404', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id, { status: 'CANCELLED' });

		const res = await respondTo(freelancer.accessToken, order.id);

		expect(res.status).toBe(404);
		expect(await prisma.orderResponse.count()).toBe(0);
	});

	it('без токена: 401', async () => {
		const res = await request(app).post(`${ORDERS}/any-id/respond`);

		expect(res.status).toBe(401);
	});
});

describe('GET /orders/:id: отклики, статистика, просмотры', () => {
	it('автор видит откликнувшихся и статистику, исполнитель не видит ни того, ни другого', async () => {
		const customer = await createCustomer();
		const first = await createFreelancer('first@example.com');
		const second = await createFreelancer('second@example.com');
		const order = await insertOrder(customer.id);
		await respondTo(first.accessToken, order.id);
		await respondTo(second.accessToken, order.id);
		await putFavorite(first.accessToken, order.id);

		const forOwner = await getOrder(customer.accessToken, order.id);
		const forFreelancer = await getOrder(second.accessToken, order.id);

		expect(forOwner.body.data.order.responses).toHaveLength(2);
		expect(forOwner.body.data.order.stats).toMatchObject({ responses: 2, favorites: 1 });
		expect(forFreelancer.body.data.order.responses).toBeUndefined();
		expect(forFreelancer.body.data.order.stats).toBeUndefined();
	});

	it('просмотр считается один раз на исполнителя, автор не в счёт', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);

		await getOrder(freelancer.accessToken, order.id);
		await getOrder(freelancer.accessToken, order.id);
		await getOrder(customer.accessToken, order.id);
		const res = await getOrder(customer.accessToken, order.id);

		expect(res.body.data.order.stats.views).toBe(1);
	});

	it('в списке «мои заказы» есть число откликов, ждущих решения', async () => {
		const customer = await createCustomer();
		const first = await createFreelancer('first@example.com');
		const second = await createFreelancer('second@example.com');
		const order = await insertOrder(customer.id);
		await respondTo(first.accessToken, order.id);
		await respondTo(second.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, second.id);
		await dismissResponse(customer.accessToken, order.id, responseId);

		const res = await listMine(customer.accessToken);

		expect(res.body.data.items[0].responsesCount).toBe(1);
	});
});

describe('POST /orders/:id/responses/:responseId/select: выбор исполнителя', () => {
	it('заказ переходит в работу, создаётся сделка в ожидании средств, остальные отклики отклоняются', async () => {
		const customer = await createCustomer();
		const chosen = await createFreelancer('chosen@example.com');
		const other = await createFreelancer('other@example.com');
		const order = await insertOrder(customer.id, { title: 'Заказ в работу' });
		await respondTo(chosen.accessToken, order.id);
		await respondTo(other.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, chosen.id);

		const res = await chooseResponse(customer.accessToken, order.id, responseId);

		expect(res.status).toBe(200);
		expect(res.body.data.order).toMatchObject({ status: 'IN_PROGRESS', executorId: chosen.id });
		const statuses = await prisma.orderResponse.findMany({ orderBy: { createdAt: 'asc' } });
		expect(statuses.map((item) => item.status)).toEqual(['SELECTED', 'REJECTED']);
		const deal = await prisma.deal.findUnique({ where: { orderId: order.id } });
		expect(deal).toMatchObject({
			status: 'AWAITING_FUNDS',
			customerId: customer.id,
			freelancerId: chosen.id,
		});
		// Исполнитель узнаёт о выборе только после резерва средств
		const notifications = await notificationsOf(chosen.accessToken);
		expect(notifications.body.data.items).toHaveLength(0);
	});

	it('выбранный исполнитель открывает заказ в работе, остальные получают 404', async () => {
		const customer = await createCustomer();
		const chosen = await createFreelancer('chosen@example.com');
		const other = await createFreelancer('other@example.com');
		const order = await insertOrder(customer.id);
		await respondTo(chosen.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, chosen.id);
		await chooseResponse(customer.accessToken, order.id, responseId);

		const forChosen = await getOrder(chosen.accessToken, order.id);
		const forOther = await getOrder(other.accessToken, order.id);

		expect(forChosen.status).toBe(200);
		expect(forOther.status).toBe(404);
	});

	it('чужой заказчик выбрать не может: 403', async () => {
		const owner = await createCustomer('owner@example.com');
		const stranger = await createCustomer('stranger@example.com');
		const freelancer = await createFreelancer();
		const order = await insertOrder(owner.id);
		await respondTo(freelancer.accessToken, order.id);
		const responseId = await responseIdOf(owner, order.id, freelancer.id);

		const res = await chooseResponse(stranger.accessToken, order.id, responseId);

		expect(res.status).toBe(403);
		const saved = await prisma.order.findUnique({ where: { id: order.id } });
		expect(saved.status).toBe('OPEN');
	});

	it('отклик другого заказа не подходит: 404', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const first = await insertOrder(customer.id, { title: 'Первый заказ' });
		const second = await insertOrder(customer.id, { title: 'Второй заказ' });
		await respondTo(freelancer.accessToken, first.id);
		const responseId = await responseIdOf(customer, first.id, freelancer.id);

		const res = await chooseResponse(customer.accessToken, second.id, responseId);

		expect(res.status).toBe(404);
	});

	it('второй выбор у заказа в работе: 409', async () => {
		const customer = await createCustomer();
		const first = await createFreelancer('first@example.com');
		const second = await createFreelancer('second@example.com');
		const order = await insertOrder(customer.id);
		await respondTo(first.accessToken, order.id);
		await respondTo(second.accessToken, order.id);
		const firstId = await responseIdOf(customer, order.id, first.id);
		const secondId = await responseIdOf(customer, order.id, second.id);
		await chooseResponse(customer.accessToken, order.id, firstId);

		const res = await chooseResponse(customer.accessToken, order.id, secondId);

		expect(res.status).toBe(409);
	});

	it('исполнитель выбирать не может: 403', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);
		await respondTo(freelancer.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, freelancer.id);

		const res = await chooseResponse(freelancer.accessToken, order.id, responseId);

		expect(res.status).toBe(403);
	});
});

describe('POST /orders/:id/responses/:responseId/reject: отклонение', () => {
	it('отклик отклонён и пропал из списка автора, повторно откликнуться нельзя', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);
		await respondTo(freelancer.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, freelancer.id);

		const res = await dismissResponse(customer.accessToken, order.id, responseId);
		const again = await respondTo(freelancer.accessToken, order.id);

		expect(res.status).toBe(200);
		expect(res.body.data.order.responses).toHaveLength(0);
		expect(again.status).toBe(409);
	});

	it('чужой заказчик отклонить не может: 403', async () => {
		const owner = await createCustomer('owner@example.com');
		const stranger = await createCustomer('stranger@example.com');
		const freelancer = await createFreelancer();
		const order = await insertOrder(owner.id);
		await respondTo(freelancer.accessToken, order.id);
		const responseId = await responseIdOf(owner, order.id, freelancer.id);

		const res = await dismissResponse(stranger.accessToken, order.id, responseId);

		expect(res.status).toBe(403);
		const saved = await prisma.orderResponse.findFirst();
		expect(saved.status).toBe('PENDING');
	});

	it('уже отклонённый отклик: 409', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);
		await respondTo(freelancer.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, freelancer.id);
		await dismissResponse(customer.accessToken, order.id, responseId);

		const res = await dismissResponse(customer.accessToken, order.id, responseId);

		expect(res.status).toBe(409);
	});
});

describe('DELETE /orders/:id: удаление', () => {
	it('автор удаляет открытый заказ вместе с откликами', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);
		await respondTo(freelancer.accessToken, order.id);

		const res = await removeOrder(customer.accessToken, order.id);

		expect(res.status).toBe(200);
		expect(await prisma.order.count()).toBe(0);
		expect(await prisma.orderResponse.count()).toBe(0);
	});

	it('снятый с публикации заказ удалить можно', async () => {
		const customer = await createCustomer();
		const order = await insertOrder(customer.id, { status: 'CANCELLED' });

		const res = await removeOrder(customer.accessToken, order.id);

		expect(res.status).toBe(200);
	});

	it('заказ в работе удалить нельзя: 409, заказ остаётся', async () => {
		const customer = await createCustomer();
		const order = await insertOrder(customer.id, { status: 'IN_PROGRESS' });

		const res = await removeOrder(customer.accessToken, order.id);

		expect(res.status).toBe(409);
		expect(await prisma.order.count()).toBe(1);
	});

	it('чужой заказ удалить нельзя: 403', async () => {
		const owner = await createCustomer('owner@example.com');
		const stranger = await createCustomer('stranger@example.com');
		const order = await insertOrder(owner.id);

		const res = await removeOrder(stranger.accessToken, order.id);

		expect(res.status).toBe(403);
		expect(await prisma.order.count()).toBe(1);
	});

	it('исполнитель удалить не может: 403', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);

		const res = await removeOrder(freelancer.accessToken, order.id);

		expect(res.status).toBe(403);
	});

	it('несуществующий заказ: 404', async () => {
		const customer = await createCustomer();

		const res = await removeOrder(customer.accessToken, 'no-such-id');

		expect(res.status).toBe(404);
	});
});

describe('/notifications: уведомления', () => {
	const makeNotification = (userId, overrides = {}) =>
		prisma.notification.create({
			data: {
				userId,
				type: 'ORDER_RESPONSE',
				title: 'Новый отклик на заказ',
				body: 'Заказ',
				...overrides,
			},
		});

	it('возвращает только мои уведомления и число непрочитанных', async () => {
		const me = await createCustomer('me@example.com');
		const other = await createCustomer('other@example.com');
		await makeNotification(me.id);
		await makeNotification(me.id, { readAt: new Date() });
		await makeNotification(other.id);

		const res = await notificationsOf(me.accessToken);

		expect(res.status).toBe(200);
		expect(res.body.data.items).toHaveLength(2);
		expect(res.body.data.unread).toBe(1);
	});

	it('отмечает уведомление прочитанным', async () => {
		const me = await createCustomer();
		const item = await makeNotification(me.id);

		const res = await request(app)
			.post(`/api/v1/notifications/${item.id}/read`)
			.set(authHeader(me.accessToken));

		expect(res.status).toBe(200);
		const saved = await prisma.notification.findUnique({ where: { id: item.id } });
		expect(saved.readAt).not.toBeNull();
	});

	it('чужое уведомление прочитать нельзя: 404, оно не меняется', async () => {
		const me = await createCustomer('me@example.com');
		const other = await createCustomer('other@example.com');
		const item = await makeNotification(other.id);

		const res = await request(app)
			.post(`/api/v1/notifications/${item.id}/read`)
			.set(authHeader(me.accessToken));

		expect(res.status).toBe(404);
		const saved = await prisma.notification.findUnique({ where: { id: item.id } });
		expect(saved.readAt).toBeNull();
	});

	it('«прочитать все» затрагивает только мои', async () => {
		const me = await createCustomer('me@example.com');
		const other = await createCustomer('other@example.com');
		await makeNotification(me.id);
		await makeNotification(me.id);
		await makeNotification(other.id);

		await request(app).post('/api/v1/notifications/read-all').set(authHeader(me.accessToken));

		const mine = await notificationsOf(me.accessToken);
		const theirs = await notificationsOf(other.accessToken);
		expect(mine.body.data.unread).toBe(0);
		expect(theirs.body.data.unread).toBe(1);
	});

	it('без токена: 401', async () => {
		const res = await request(app).get('/api/v1/notifications');

		expect(res.status).toBe(401);
	});
});

const publicProfile = (token, userId) =>
	request(app).get(`/api/v1/profile/${userId}`).set(authHeader(token));
const listAssigned = (token, query = {}) =>
	request(app).get(`${ORDERS}/assigned`).set(authHeader(token)).query(query);
const listRejected = (token, query = {}) =>
	request(app).get(`${ORDERS}/rejected`).set(authHeader(token)).query(query);

describe('GET /profile/:userId: профиль другого пользователя', () => {
	const fillContacts = async (user, phone, telegram) => {
		await prisma.profile.update({ where: { userId: user.id }, data: { phone, telegram } });
	};

	it('показывает публичные данные и контакты, но не служебные поля', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer('dev@example.com');
		await fillContacts(freelancer, '+79990001122', 'dev_tg');

		const res = await publicProfile(customer.accessToken, freelancer.id);

		expect(res.status).toBe(200);
		expect(res.body.data.user).toMatchObject({ id: freelancer.id, email: 'dev@example.com' });
		expect(res.body.data.profile).toMatchObject({
			fullName: 'Иван Петров',
			phone: '+79990001122',
			telegram: 'dev_tg',
		});
		const body = JSON.stringify(res.body);
		expect(body).not.toContain('passwordHash');
		expect(body).not.toContain('consentAt');
		expect(body).not.toContain('isActive');
	});

	it('контакты исполнителя видны и тем, кого он не выбирал и кто его не выбирал', async () => {
		const stranger = await createFreelancer('stranger@example.com');
		const freelancer = await createFreelancer('dev@example.com');
		await fillContacts(freelancer, '+79990001122', 'dev_tg');

		const res = await publicProfile(stranger.accessToken, freelancer.id);

		expect(res.body.data.profile.phone).toBe('+79990001122');
	});

	// it('показывает публичные данные и скрывает контакты, e-mail и служебные поля', async () => {
	// 	const customer = await createCustomer();
	// 	const freelancer = await createFreelancer('dev@example.com');
	// 	await fillContacts(freelancer, '+79990001122', 'dev_tg');

	// 	const res = await publicProfile(customer.accessToken, freelancer.id);

	// 	expect(res.status).toBe(200);
	// 	expect(res.body.data.canSeeContacts).toBe(false);
	// 	expect(res.body.data.profile.fullName).toBe('Иван Петров');
	// 	expect(res.body.data.profile.phone).toBeUndefined();
	// 	expect(res.body.data.profile.telegram).toBeUndefined();
	// 	expect(res.body.data.user.email).toBeUndefined();
	// 	expect(JSON.stringify(res.body)).not.toContain('dev@example.com');
	// 	expect(JSON.stringify(res.body)).not.toContain('passwordHash');
	// });

	// it('после выбора исполнителя контакты открываются в обе стороны', async () => {
	// 	const customer = await createCustomer('customer@example.com');
	// 	const freelancer = await createFreelancer('dev@example.com');
	// 	await fillContacts(freelancer, '+79990001122', 'dev_tg');
	// 	await fillContacts(customer, '+79993334455', 'customer_tg');
	// 	const order = await insertOrder(customer.id);
	// 	await respondTo(freelancer.accessToken, order.id);
	// 	const responseId = await responseIdOf(customer, order.id, freelancer.id);
	// 	await chooseResponse(customer.accessToken, order.id, responseId);

	// 	const freelancerSeenByCustomer = await publicProfile(customer.accessToken, freelancer.id);
	// 	const customerSeenByFreelancer = await publicProfile(freelancer.accessToken, customer.id);

	// 	expect(freelancerSeenByCustomer.body.data.profile).toMatchObject({
	// 		phone: '+79990001122',
	// 		telegram: 'dev_tg',
	// 	});
	// 	expect(freelancerSeenByCustomer.body.data.user.email).toBe('dev@example.com');
	// 	expect(customerSeenByFreelancer.body.data.profile.phone).toBe('+79993334455');
	// });

	// it('отклонённый исполнитель контакты заказчика не видит', async () => {
	// 	const customer = await createCustomer('customer@example.com');
	// 	const chosen = await createFreelancer('chosen@example.com');
	// 	const rejected = await createFreelancer('rejected@example.com');
	// 	await fillContacts(customer, '+79993334455', 'customer_tg');
	// 	const order = await insertOrder(customer.id);
	// 	await respondTo(chosen.accessToken, order.id);
	// 	await respondTo(rejected.accessToken, order.id);
	// 	const responseId = await responseIdOf(customer, order.id, chosen.id);
	// 	await chooseResponse(customer.accessToken, order.id, responseId);

	// 	const res = await publicProfile(rejected.accessToken, customer.id);

	// 	expect(res.body.data.canSeeContacts).toBe(false);
	// 	expect(res.body.data.profile.phone).toBeUndefined();
	// });

	it('свой профиль виден полностью', async () => {
		const freelancer = await createFreelancer();
		await fillContacts(freelancer, '+79990001122', 'dev_tg');

		const res = await publicProfile(freelancer.accessToken, freelancer.id);

		// expect(res.body.data.canSeeContacts).toBe(true);
		expect(res.body.data.profile.phone).toBe('+79990001122');
	});

	it('несуществующий пользователь: 404', async () => {
		const customer = await createCustomer();

		const res = await publicProfile(customer.accessToken, 'no-such-id');

		expect(res.status).toBe(404);
	});

	it('заблокированный пользователь: 404', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		await prisma.user.update({ where: { id: freelancer.id }, data: { isActive: false } });

		const res = await publicProfile(customer.accessToken, freelancer.id);

		expect(res.status).toBe(404);
	});

	it('без токена: 401', async () => {
		const res = await request(app).get('/api/v1/profile/any-id');

		expect(res.status).toBe(401);
	});
});

describe('GET /orders/assigned и /orders/rejected: сделки исполнителя', () => {
	// Заказ с двумя откликами: выбран один исполнитель, средства зарезервированы, второй отклонён
	const setup = async () => {
		const customer = await createCustomer();
		const chosen = await createFreelancer('chosen@example.com');
		const rejected = await createFreelancer('rejected@example.com');
		const order = await insertOrder(customer.id, { title: 'Заказ со сделкой' });
		await respondTo(chosen.accessToken, order.id);
		await respondTo(rejected.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, chosen.id);
		await chooseResponse(customer.accessToken, order.id, responseId);
		await fundDeal(customer, order.id);
		return { customer, chosen, rejected, order };
	};

	it('assigned: выбранный исполнитель видит заказ в работе, фильтр по статусу работает', async () => {
		const { chosen, order } = await setup();

		const active = await listAssigned(chosen.accessToken, { status: 'IN_PROGRESS' });
		const done = await listAssigned(chosen.accessToken, { status: 'COMPLETED' });

		expect(active.status).toBe(200);
		expect(active.body.data.items.map((item) => item.title)).toEqual(['Заказ со сделкой']);
		expect(done.body.data.items).toHaveLength(0);

		await prisma.order.update({ where: { id: order.id }, data: { status: 'COMPLETED' } });
		const doneAfter = await listAssigned(chosen.accessToken, { status: 'COMPLETED' });
		expect(doneAfter.body.data.items).toHaveLength(1);
	});

	it('assigned: отклонённый исполнитель этот заказ не видит', async () => {
		const { rejected } = await setup();

		const res = await listAssigned(rejected.accessToken);

		expect(res.body.data.items).toHaveLength(0);
	});

	it('rejected: заказы с отклонённым откликом', async () => {
		const { chosen, rejected } = await setup();

		const forRejected = await listRejected(rejected.accessToken);
		const forChosen = await listRejected(chosen.accessToken);

		expect(forRejected.body.data.items.map((item) => item.title)).toEqual(['Заказ со сделкой']);
		expect(forChosen.body.data.items).toHaveLength(0);
	});

	it('отклонённый исполнитель по-прежнему открывает страницу заказа', async () => {
		const { rejected, order } = await setup();

		const res = await getOrder(rejected.accessToken, order.id);

		expect(res.status).toBe(200);
		expect(res.body.data.order.myResponse.status).toBe('REJECTED');
	});

	it('посторонний исполнитель не открывает заказ в работе: 404', async () => {
		const { order } = await setup();
		const stranger = await createFreelancer('stranger@example.com');

		const res = await getOrder(stranger.accessToken, order.id);

		expect(res.status).toBe(404);
	});

	it('заказчик: 403, без токена: 401', async () => {
		const customer = await createCustomer();

		const forbidden = await listAssigned(customer.accessToken);
		const rejectedForbidden = await listRejected(customer.accessToken);
		const anonymous = await request(app).get(`${ORDERS}/assigned`);

		expect(forbidden.status).toBe(403);
		expect(rejectedForbidden.status).toBe(403);
		expect(anonymous.status).toBe(401);
	});
});

const conversationsOf = (token, query = {}) =>
	request(app).get('/api/v1/conversations').set(authHeader(token)).query(query);
const sendTo = (token, id, text) =>
	request(app).post(`/api/v1/conversations/${id}/messages`).set(authHeader(token)).send({ text });
const messagesOf = (token, id, query = {}) =>
	request(app).get(`/api/v1/conversations/${id}/messages`).set(authHeader(token)).query(query);
const readChat = (token, id) =>
	request(app).post(`/api/v1/conversations/${id}/read`).set(authHeader(token));
const unreadOf = (token) =>
	request(app).get('/api/v1/conversations/unread-count').set(authHeader(token));

// Заказ в работе: заказчик выбрал исполнителя и зарезервировал средства, чат создан
const startDeal = async () => {
	const customer = await createCustomer();
	const freelancer = await createFreelancer();
	const order = await insertOrder(customer.id, { title: 'Заказ с чатом' });
	await respondTo(freelancer.accessToken, order.id);
	const responseId = await responseIdOf(customer, order.id, freelancer.id);
	await chooseResponse(customer.accessToken, order.id, responseId);
	await fundDeal(customer, order.id);
	const list = await conversationsOf(customer.accessToken);
	return { customer, freelancer, order, conversationId: list.body.data.items[0].id };
};

describe('/conversations: чат по заказу', () => {
	it('выбор исполнителя создаёт один чат, каждая сторона видит собеседника', async () => {
		const { customer, freelancer, order } = await startDeal();

		const forCustomer = await conversationsOf(customer.accessToken);
		const forFreelancer = await conversationsOf(freelancer.accessToken);

		expect(await prisma.conversation.count()).toBe(1);
		expect(forCustomer.body.data.items[0]).toMatchObject({
			orderId: order.id,
			orderTitle: 'Заказ с чатом',
			orderStatus: 'IN_PROGRESS',
			partner: { id: freelancer.id, name: 'Иван Петров' },
		});
		expect(forFreelancer.body.data.items[0].partner).toMatchObject({
			id: customer.id,
			name: 'Анна Заказчикова',
		});
	});

	it('сообщения идут по порядку, собеседник видит непрочитанные, чтение обнуляет счётчик', async () => {
		const { customer, freelancer, conversationId } = await startDeal();

		const first = await sendTo(customer.accessToken, conversationId, 'Здравствуйте!');
		await sendTo(customer.accessToken, conversationId, 'Когда сможете начать?');
		await sendTo(freelancer.accessToken, conversationId, 'Завтра');

		expect(first.status).toBe(201);
		const thread = await messagesOf(freelancer.accessToken, conversationId);
		expect(humanMessages(thread).map((item) => item.text)).toEqual([
			'Здравствуйте!',
			'Когда сможете начать?',
			'Завтра',
		]);
		const before = await unreadOf(freelancer.accessToken);
		expect(before.body.data.count).toBe(2);
		const list = await conversationsOf(freelancer.accessToken);
		expect(list.body.data.items[0]).toMatchObject({ unread: 2 });
		expect(list.body.data.items[0].lastMessage.text).toBe('Завтра');

		await readChat(freelancer.accessToken, conversationId);

		const after = await unreadOf(freelancer.accessToken);
		expect(after.body.data.count).toBe(0);
		// Свои сообщения собеседник не «прочитывает» за меня
		const mine = await unreadOf(customer.accessToken);
		expect(mine.body.data.count).toBe(1);
	});

	it('посторонний не читает, не пишет и не отмечает прочитанным: 404', async () => {
		const { conversationId } = await startDeal();
		const stranger = await createFreelancer('stranger@example.com');

		const read = await messagesOf(stranger.accessToken, conversationId);
		const write = await sendTo(stranger.accessToken, conversationId, 'Привет');
		const mark = await readChat(stranger.accessToken, conversationId);

		expect(read.status).toBe(404);
		expect(write.status).toBe(404);
		expect(mark.status).toBe(404);
		expect(await prisma.message.count({ where: { kind: 'TEXT' } })).toBe(0);
	});

	it('у отклонённого исполнителя чата нет', async () => {
		const customer = await createCustomer();
		const chosen = await createFreelancer('chosen@example.com');
		const rejected = await createFreelancer('rejected@example.com');
		const order = await insertOrder(customer.id);
		await respondTo(chosen.accessToken, order.id);
		await respondTo(rejected.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, chosen.id);
		await chooseResponse(customer.accessToken, order.id, responseId);

		const res = await conversationsOf(rejected.accessToken);

		expect(res.body.data.items).toHaveLength(0);
	});

	it('пустое сообщение и слишком длинное: 400, в базу не попадают', async () => {
		const { customer, conversationId } = await startDeal();

		const empty = await sendTo(customer.accessToken, conversationId, '   ');
		const tooLong = await sendTo(customer.accessToken, conversationId, 'а'.repeat(2001));

		expect(empty.status).toBe(400);
		expect(tooLong.status).toBe(400);
		expect(await prisma.message.count({ where: { kind: 'TEXT' } })).toBe(0);
	});

	it('чат закрыт, когда заказ уже не в работе: читать можно, писать нельзя (409)', async () => {
		const { customer, order, conversationId } = await startDeal();
		await sendTo(customer.accessToken, conversationId, 'Перед завершением');
		await prisma.order.update({ where: { id: order.id }, data: { status: 'COMPLETED' } });

		const write = await sendTo(customer.accessToken, conversationId, 'Ещё одно');
		const read = await messagesOf(customer.accessToken, conversationId);

		expect(write.status).toBe(409);
		expect(humanMessages(read)).toHaveLength(1);
	});

	it('limit ограничивает число последних сообщений', async () => {
		const { customer, conversationId } = await startDeal();
		for (let i = 1; i <= 5; i++) {
			await sendTo(customer.accessToken, conversationId, `Сообщение ${i}`);
		}

		const res = await messagesOf(customer.accessToken, conversationId, { limit: 2 });

		expect(res.body.data.items.map((item) => item.text)).toEqual(['Сообщение 4', 'Сообщение 5']);
	});

	it('без токена: 401', async () => {
		const res = await request(app).get('/api/v1/conversations');

		expect(res.status).toBe(401);
	});
});

const chatDetail = (token, id) =>
	request(app).get(`/api/v1/conversations/${id}`).set(authHeader(token));
const chatByOrder = (token, orderId) =>
	request(app).get(`/api/v1/conversations/by-order/${orderId}`).set(authHeader(token));
const hideChat = (token, id) =>
	request(app).delete(`/api/v1/conversations/${id}`).set(authHeader(token));

describe('Заказы: исполнитель, чей отклик отклонили', () => {
	it('не видит заказ в списке и в избранном, остальные видят, во вкладке «Отклонённые» он есть', async () => {
		const customer = await createCustomer();
		const chosen = await createFreelancer('chosen@example.com');
		const rejected = await createFreelancer('rejected@example.com');
		const order = await insertOrder(customer.id, { title: 'Заказ с отказом' });
		await putFavorite(rejected.accessToken, order.id);
		await respondTo(rejected.accessToken, order.id);
		await respondTo(chosen.accessToken, order.id);
		const rejectedId = await responseIdOf(customer, order.id, rejected.id);
		await dismissResponse(customer.accessToken, order.id, rejectedId);

		const forRejected = await listOrders(rejected.accessToken);
		const searched = await listOrders(rejected.accessToken, { search: 'отказом' });
		const favorites = await listFavorites(rejected.accessToken);
		const forChosen = await listOrders(chosen.accessToken);
		const tab = await listRejected(rejected.accessToken);

		expect(forRejected.body.data.items).toHaveLength(0);
		expect(forRejected.body.data.total).toBe(0);
		expect(searched.body.data.items).toHaveLength(0);
		expect(favorites.body.data.items).toHaveLength(0);
		expect(forChosen.body.data.items).toHaveLength(1);
		expect(tab.body.data.items).toHaveLength(1);
	});
});

describe('/conversations: карточка чата, переход по заказу', () => {
	it('карточка чата: роль, собеседник и данные заказа у каждой стороны', async () => {
		const { customer, freelancer, order, conversationId } = await startDeal();

		const forCustomer = await chatDetail(customer.accessToken, conversationId);
		const forFreelancer = await chatDetail(freelancer.accessToken, conversationId);

		expect(forCustomer.status).toBe(200);
		expect(forCustomer.body.data.conversation).toMatchObject({
			id: conversationId,
			role: 'CUSTOMER',
			partner: { id: freelancer.id, name: 'Иван Петров' },
			order: { id: order.id, title: 'Заказ с чатом', status: 'IN_PROGRESS', stages: [] },
		});
		expect(forFreelancer.body.data.conversation.role).toBe('FREELANCER');
		expect(forCustomer.body.data.conversation.me.id).toBe(customer.id);
		expect(forFreelancer.body.data.conversation.me.id).toBe(freelancer.id);
		expect(forFreelancer.body.data.conversation.partner.id).toBe(customer.id);
	});

	it('карточка чужого чата: 404', async () => {
		const { conversationId } = await startDeal();
		const stranger = await createFreelancer('stranger@example.com');

		const res = await chatDetail(stranger.accessToken, conversationId);

		expect(res.status).toBe(404);
	});

	it('по заказу находится свой чат, чужому и несуществующему: 404', async () => {
		const { customer, order, conversationId } = await startDeal();
		const stranger = await createFreelancer('stranger@example.com');

		const own = await chatByOrder(customer.accessToken, order.id);
		const foreign = await chatByOrder(stranger.accessToken, order.id);
		const missing = await chatByOrder(customer.accessToken, 'no-such-id');

		expect(own.body.data.id).toBe(conversationId);
		expect(foreign.status).toBe(404);
		expect(missing.status).toBe(404);
	});
});

describe('/conversations: удаление чата у себя', () => {
	it('чат пропадает только у меня, история остаётся', async () => {
		const { customer, freelancer, conversationId } = await startDeal();
		await sendTo(customer.accessToken, conversationId, 'Первое сообщение');

		const res = await hideChat(customer.accessToken, conversationId);

		expect(res.status).toBe(200);
		const mine = await conversationsOf(customer.accessToken);
		const theirs = await conversationsOf(freelancer.accessToken);
		expect(mine.body.data.items).toHaveLength(0);
		expect(theirs.body.data.items).toHaveLength(1);
		expect(await prisma.message.count({ where: { kind: 'TEXT' } })).toBe(1);
	});

	it('сообщение собеседника возвращает чат в список', async () => {
		const { customer, freelancer, conversationId } = await startDeal();
		await hideChat(customer.accessToken, conversationId);

		await sendTo(freelancer.accessToken, conversationId, 'Вы здесь?');

		const mine = await conversationsOf(customer.accessToken);
		expect(mine.body.data.items).toHaveLength(1);
		expect(mine.body.data.items[0].unread).toBe(1);
	});

	it('открытие по заказу возвращает скрытый чат в список', async () => {
		const { customer, order, conversationId } = await startDeal();
		await hideChat(customer.accessToken, conversationId);

		await chatByOrder(customer.accessToken, order.id);

		const mine = await conversationsOf(customer.accessToken);
		expect(mine.body.data.items).toHaveLength(1);
	});

	it('скрытие снимает непрочитанные у меня, значок в шапке не «висит»', async () => {
		const { customer, freelancer, conversationId } = await startDeal();
		await sendTo(freelancer.accessToken, conversationId, 'Привет');
		const before = await unreadOf(customer.accessToken);

		await hideChat(customer.accessToken, conversationId);

		const after = await unreadOf(customer.accessToken);
		expect(before.body.data.count).toBe(1);
		expect(after.body.data.count).toBe(0);
	});

	it('посторонний скрыть чужой чат не может: 404, чат остаётся', async () => {
		const { customer, conversationId } = await startDeal();
		const stranger = await createFreelancer('stranger@example.com');

		const res = await hideChat(stranger.accessToken, conversationId);

		expect(res.status).toBe(404);
		const mine = await conversationsOf(customer.accessToken);
		expect(mine.body.data.items).toHaveLength(1);
	});
});

describe('/conversations: поиск', () => {
	it('находит по названию заказа, имени собеседника и тексту сообщения', async () => {
		const { customer, freelancer, conversationId } = await startDeal();
		await sendTo(customer.accessToken, conversationId, 'Нужна консультация по оплате');

		const byOrder = await conversationsOf(customer.accessToken, { search: 'заказ с чатом' });
		const byName = await conversationsOf(customer.accessToken, { search: 'иван' });
		const byText = await conversationsOf(freelancer.accessToken, { search: 'консультация' });
		const none = await conversationsOf(customer.accessToken, { search: 'ничего подобного' });

		expect(byOrder.body.data.items).toHaveLength(1);
		expect(byName.body.data.items).toHaveLength(1);
		expect(byText.body.data.items).toHaveLength(1);
		expect(none.body.data.items).toHaveLength(0);
	});

	it('имя ищется только у собеседника, а не у самого себя', async () => {
		const { freelancer } = await startDeal();

		// Исполнитель зовётся «Иван Петров»: по своему имени его чаты не находятся
		const res = await conversationsOf(freelancer.accessToken, { search: 'иван' });

		expect(res.body.data.items).toHaveLength(0);
	});

	it('чужие чаты в поиске не появляются', async () => {
		await startDeal();
		const stranger = await createFreelancer('stranger@example.com');

		const res = await conversationsOf(stranger.accessToken, { search: 'заказ' });

		expect(res.body.data.items).toHaveLength(0);
	});
});

describe('Инструменты: написание не важно', () => {
	it('фильтр и поиск находят «NodeJs», «node js» и «Node.js» одинаково', async () => {
		const customer = await createCustomer();
		await postOrder(customer.accessToken, {
			...validOrder(),
			title: 'Первый на Node',
			tools: ['NodeJs'],
		});
		await postOrder(customer.accessToken, {
			...validOrder(),
			title: 'Второй на сервере',
			tools: ['node js'],
		});
		await postOrder(customer.accessToken, {
			...validOrder(),
			title: 'Третий на React',
			tools: ['React'],
		});

		const byFilter = await listOrders(customer.accessToken, { tools: 'Node.js' });
		const bySearch = await listOrders(customer.accessToken, { search: 'node.js' });

		const titles = (res) => res.body.data.items.map((order) => order.title).sort();
		expect(titles(byFilter)).toEqual(['Второй на сервере', 'Первый на Node']);
		expect(titles(bySearch)).toEqual(['Второй на сервере', 'Первый на Node']);
	});

	it('фильтр по нескольким инструментам: подходит любой', async () => {
		const customer = await createCustomer();
		await postOrder(customer.accessToken, { ...validOrder(), title: 'На Vue', tools: ['VueJS'] });
		await postOrder(customer.accessToken, { ...validOrder(), title: 'На React', tools: ['React'] });
		await postOrder(customer.accessToken, {
			...validOrder(),
			title: 'На Python',
			tools: ['Python'],
		});

		const res = await listOrders(customer.accessToken, { tools: 'Vue.js,React' });

		expect(res.body.data.items.map((order) => order.title).sort()).toEqual(['На React', 'На Vue']);
	});
});

describe('«Мои заказы»: выбранный исполнитель', () => {
	it('у заказа в работе виден исполнитель, у открытого его нет', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		await insertOrder(customer.id, { title: 'Открытый заказ' });
		const working = await insertOrder(customer.id, { title: 'Заказ в работе' });
		await respondTo(freelancer.accessToken, working.id);
		const responseId = await responseIdOf(customer, working.id, freelancer.id);
		await chooseResponse(customer.accessToken, working.id, responseId);

		const res = await listMine(customer.accessToken);

		const byTitle = Object.fromEntries(res.body.data.items.map((item) => [item.title, item]));
		expect(byTitle['Заказ в работе'].executor).toMatchObject({
			id: freelancer.id,
			name: 'Иван Петров',
		});
		expect(byTitle['Открытый заказ'].executor).toBeNull();
	});
});
describe('Уведомление «Ваш отклик отклонён»', () => {
	it('отклонение заказчиком: исполнитель получает уведомление об этом заказе', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id, { title: 'Заказ с отказом' });
		await respondTo(freelancer.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, freelancer.id);

		await dismissResponse(customer.accessToken, order.id, responseId);

		const res = await notificationsOf(freelancer.accessToken);
		expect(res.body.data.items[0]).toMatchObject({
			type: 'RESPONSE_REJECTED',
			title: 'Ваш отклик отклонён',
			body: 'Заказ с отказом',
			orderId: order.id,
		});
	});

	it('выбор другого исполнителя: остальные получают уведомление об отказе', async () => {
		const customer = await createCustomer();
		const chosen = await createFreelancer('chosen@example.com');
		const other = await createFreelancer('other@example.com');
		const order = await insertOrder(customer.id, { title: 'Заказ на двоих' });
		await respondTo(chosen.accessToken, order.id);
		await respondTo(other.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, chosen.id);

		await chooseResponse(customer.accessToken, order.id, responseId);
		await fundDeal(customer, order.id);

		const forOther = await notificationsOf(other.accessToken);
		const forChosen = await notificationsOf(chosen.accessToken);
		expect(forOther.body.data.items[0].type).toBe('RESPONSE_REJECTED');
		expect(forChosen.body.data.items[0].type).toBe('EXECUTOR_SELECTED');
	});

	it('повторное отклонение: 409 и второго уведомления нет', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id);
		await respondTo(freelancer.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, freelancer.id);
		await dismissResponse(customer.accessToken, order.id, responseId);

		const again = await dismissResponse(customer.accessToken, order.id, responseId);

		expect(again.status).toBe(409);
		expect(await prisma.notification.count({ where: { userId: freelancer.id } })).toBe(1);
	});
});

describe('/wallet: демо-кошелёк', () => {
	it('пополнение: баланс растёт, операция попадает в журнал', async () => {
		const customer = await createCustomer();

		const res = await topUp(customer.accessToken, 5000);
		const wallet = await walletOf(customer.accessToken);

		expect(res.status).toBe(200);
		expect(res.body.data.balance).toBe(5000);
		expect(wallet.body.data).toMatchObject({ balance: 5000, frozen: 0, demo: true });
		expect(wallet.body.data.transactions[0]).toMatchObject({
			type: 'TOPUP',
			amount: 5000,
			balanceAfter: 5000,
		});
	});

	it('суммы вне допустимых пределов отклоняются: 400', async () => {
		const customer = await createCustomer();

		for (const amount of [50, 100_000_001, 10.5, '1000']) {
			const res = await topUp(customer.accessToken, amount);
			expect(res.status).toBe(400);
		}
		const wallet = await walletOf(customer.accessToken);
		expect(wallet.body.data.balance).toBe(0);
	});

	it('потолок демо-счёта: 400, баланс не меняется', async () => {
		const customer = await createCustomer();
		await topUp(customer.accessToken, 100_000_000);
		await topUp(customer.accessToken, 100_000_000);

		const res = await topUp(customer.accessToken, 100);

		expect(res.status).toBe(400);
		const wallet = await walletOf(customer.accessToken);
		expect(wallet.body.data.balance).toBe(200_000_000);
	});

	it('исполнитель пополнять не может: 403, без токена: 401', async () => {
		const freelancer = await createFreelancer();

		const forbidden = await topUp(freelancer.accessToken, 1000);
		const anonymous = await request(app).post('/api/v1/wallet/demo-topup').send({ amount: 1000 });

		expect(forbidden.status).toBe(403);
		expect(anonymous.status).toBe(401);
	});

	it('при выключенном демо-режиме пополнение отклоняется: 403', async () => {
		const customer = await createCustomer();
		process.env.PAYMENTS_MODE = 'off';

		try {
			const res = await topUp(customer.accessToken, 1000);
			expect(res.status).toBe(403);
		} finally {
			delete process.env.PAYMENTS_MODE;
		}
	});

	it('каждый видит только свой баланс', async () => {
		const first = await createCustomer('first@example.com');
		const second = await createCustomer('second@example.com');
		await topUp(first.accessToken, 7000);

		const forSecond = await walletOf(second.accessToken);

		expect(forSecond.body.data.balance).toBe(0);
		expect(forSecond.body.data.transactions).toHaveLength(0);
	});
});

describe('Безопасная сделка: выбор исполнителя', () => {
	// Заказчик выбрал исполнителя, сделка ждёт резерва средств
	const selectExecutor = async ({ budget = 50000, stages } = {}) => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id, { title: 'Заказ со сделкой', budget });
		if (stages) {
			await prisma.orderStage.createMany({
				data: stages.map((item, index) => ({
					orderId: order.id,
					position: index + 1,
					title: item.title,
					budget: item.budget,
				})),
			});
		}
		await respondTo(freelancer.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, freelancer.id);
		const res = await chooseResponse(customer.accessToken, order.id, responseId);
		return { customer, freelancer, order, res };
	};

	it('этапы заказа становятся этапами сделки', async () => {
		const { order } = await selectExecutor({
			budget: 50000,
			stages: [
				{ title: 'Дизайн', budget: 30000 },
				{ title: 'Вёрстка', budget: 20000 },
			],
		});

		const deal = await prisma.deal.findUnique({
			where: { orderId: order.id },
			include: { stages: { orderBy: { position: 'asc' } } },
		});

		expect(deal.amount).toBe(50000);
		expect(deal.stages.map((s) => [s.title, s.amount, s.status])).toEqual([
			['Дизайн', 30000, 'WAITING'],
			['Вёрстка', 20000, 'WAITING'],
		]);
	});

	it('без этапов создаётся один этап «Проект» на весь бюджет', async () => {
		const { order } = await selectExecutor({ budget: 42000 });

		const deal = await prisma.deal.findUnique({
			where: { orderId: order.id },
			include: { stages: true },
		});

		expect(deal.stages).toHaveLength(1);
		expect(deal.stages[0]).toMatchObject({ position: 1, title: 'Проект', amount: 42000 });
	});

	it('заказ без бюджета: исполнителя назначить нельзя (409), заказ остаётся открытым', async () => {
		const { order, res } = await selectExecutor({ budget: null });

		expect(res.status).toBe(409);
		const saved = await prisma.order.findUnique({ where: { id: order.id } });
		expect(saved.status).toBe('OPEN');
		expect(await prisma.deal.count()).toBe(0);
		expect(await prisma.orderResponse.count({ where: { status: 'PENDING' } })).toBe(1);
	});

	it('до резерва средств исполнитель не видит ни сделки, ни чата, ни уведомления', async () => {
		const { freelancer, order } = await selectExecutor();

		const assigned = await listAssigned(freelancer.accessToken);
		const deal = await dealOf(freelancer.accessToken, order.id);
		const chats = await conversationsOf(freelancer.accessToken);
		const notices = await notificationsOf(freelancer.accessToken);

		expect(assigned.body.data.items).toHaveLength(0);
		expect(deal.status).toBe(404);
		expect(chats.body.data.items).toHaveLength(0);
		expect(notices.body.data.items).toHaveLength(0);
	});

	it('заказчик видит сделку в карточке заказа и в списке «мои заказы»', async () => {
		const { customer, order } = await selectExecutor();

		const mine = await listMine(customer.accessToken);
		const detail = await getOrder(customer.accessToken, order.id);

		expect(mine.body.data.items[0].deal).toEqual({
			status: 'AWAITING_FUNDS',
			stagesTotal: 1,
			currentStage: { position: 1, status: 'WAITING' },
			reviewed: { byCustomer: false, byFreelancer: false },
		});
		expect(detail.body.data.order.deal.status).toBe('AWAITING_FUNDS');
	});
});

describe('Безопасная сделка: резерв средств', () => {
	const selectAndGet = async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id, { title: 'Заказ с резервом', budget: 50000 });
		await respondTo(freelancer.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, freelancer.id);
		await chooseResponse(customer.accessToken, order.id, responseId);
		return { customer, freelancer, order };
	};

	it('недостаточно средств: 409, ничего не меняется', async () => {
		const { customer, freelancer, order } = await selectAndGet();
		await topUp(customer.accessToken, 10000);

		const res = await freezeDeal(customer.accessToken, order.id);

		expect(res.status).toBe(409);
		const deal = await prisma.deal.findUnique({ where: { orderId: order.id } });
		expect(deal).toMatchObject({ status: 'AWAITING_FUNDS', frozenAmount: 0 });
		expect((await walletOf(customer.accessToken)).body.data.balance).toBe(10000);
		expect(await prisma.conversation.count()).toBe(0);
		expect((await notificationsOf(freelancer.accessToken)).body.data.items).toHaveLength(0);
	});

	it('резерв: баланс уменьшается, открывается чат, исполнитель получает уведомление', async () => {
		const { customer, freelancer, order } = await selectAndGet();
		await topUp(customer.accessToken, 80000);

		const res = await freezeDeal(customer.accessToken, order.id);

		expect(res.status).toBe(200);
		expect(res.body.data.deal).toMatchObject({
			status: 'FUNDED',
			amount: 50000,
			frozenAmount: 50000,
		});
		const wallet = await walletOf(customer.accessToken);
		expect(wallet.body.data).toMatchObject({ balance: 30000, frozen: 50000 });
		expect(wallet.body.data.transactions[0]).toMatchObject({
			type: 'FREEZE',
			amount: 50000,
			balanceAfter: 30000,
		});

		const chats = await conversationsOf(freelancer.accessToken);
		expect(chats.body.data.items).toHaveLength(1);
		const thread = await messagesOf(freelancer.accessToken, chats.body.data.items[0].id);
		expect(thread.body.data.items[0].kind).toBe('SYSTEM');
		const notices = await notificationsOf(freelancer.accessToken);
		expect(notices.body.data.items[0]).toMatchObject({
			type: 'EXECUTOR_SELECTED',
			title: 'Вы выбраны исполнителем!',
			body: 'Заказ с резервом',
		});
		const assigned = await listAssigned(freelancer.accessToken);
		expect(assigned.body.data.items).toHaveLength(1);
	});

	it('повторный резерв: 409, деньги списаны один раз', async () => {
		const { customer, order } = await selectAndGet();
		await topUp(customer.accessToken, 120000);
		await freezeDeal(customer.accessToken, order.id);

		const again = await freezeDeal(customer.accessToken, order.id);

		expect(again.status).toBe(409);
		expect((await walletOf(customer.accessToken)).body.data.balance).toBe(70000);
		expect(await prisma.conversation.count()).toBe(1);
	});

	it('два резерва одновременно: деньги списываются только один раз', async () => {
		const { customer, order } = await selectAndGet();
		await topUp(customer.accessToken, 120000);

		const [first, second] = await Promise.all([
			freezeDeal(customer.accessToken, order.id),
			freezeDeal(customer.accessToken, order.id),
		]);

		expect([first.status, second.status].sort()).toEqual([200, 409]);
		expect((await walletOf(customer.accessToken)).body.data.balance).toBe(70000);
		expect(await prisma.walletTransaction.count({ where: { type: 'FREEZE' } })).toBe(1);
	});

	it('чужой заказчик: 404, исполнитель: 403, без токена: 401', async () => {
		const { freelancer, order } = await selectAndGet();
		const stranger = await createCustomer('stranger@example.com');
		await topUp(stranger.accessToken, 100000);

		const foreign = await freezeDeal(stranger.accessToken, order.id);
		const byFreelancer = await freezeDeal(freelancer.accessToken, order.id);
		const anonymous = await request(app).post(`${ORDERS}/${order.id}/deal/freeze`);

		expect(foreign.status).toBe(404);
		expect(byFreelancer.status).toBe(403);
		expect(anonymous.status).toBe(401);
		expect((await walletOf(stranger.accessToken)).body.data.balance).toBe(100000);
	});
});

describe('Безопасная сделка: запуск исполнителем', () => {
	const funded = async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id, { title: 'Заказ в сделке', budget: 60000 });
		await prisma.orderStage.createMany({
			data: [
				{ orderId: order.id, position: 1, title: 'Первый этап', budget: 20000 },
				{ orderId: order.id, position: 2, title: 'Второй этап', budget: 40000 },
			],
		});
		await respondTo(freelancer.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, freelancer.id);
		await chooseResponse(customer.accessToken, order.id, responseId);
		await fundDeal(customer, order.id);
		return { customer, freelancer, order };
	};

	it('служебные сообщения не считаются непрочитанными', async () => {
		const { freelancer, customer, order } = await funded();
		await beginDeal(freelancer.accessToken, order.id);

		const forFreelancer = await unreadOf(freelancer.accessToken);
		const forCustomer = await unreadOf(customer.accessToken);

		expect(forFreelancer.body.data.count).toBe(0);
		expect(forCustomer.body.data.count).toBe(0);
	});

	it('исполнитель запускает сделку: этап 1 в работе, сообщение в чат, уведомление заказчику', async () => {
		const { customer, freelancer, order } = await funded();

		const res = await beginDeal(freelancer.accessToken, order.id);

		expect(res.status).toBe(200);
		expect(res.body.data.deal.status).toBe('ACTIVE');
		expect(res.body.data.deal.stages.map((s) => s.status)).toEqual(['IN_PROGRESS', 'WAITING']);
		const chats = await conversationsOf(customer.accessToken);
		const thread = await messagesOf(customer.accessToken, chats.body.data.items[0].id);
		expect(thread.body.data.items.map((m) => m.kind)).toEqual(['SYSTEM', 'SYSTEM']);
		const notices = await notificationsOf(customer.accessToken);
		expect(notices.body.data.items[0]).toMatchObject({
			type: 'DEAL_STARTED',
			body: 'Заказ в сделке',
		});
	});

	it('повторный запуск: 409', async () => {
		const { freelancer, order } = await funded();
		await beginDeal(freelancer.accessToken, order.id);

		const res = await beginDeal(freelancer.accessToken, order.id);

		expect(res.status).toBe(409);
	});

	it('до резерва средств запуск невозможен: 404', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id, { budget: 30000 });
		await respondTo(freelancer.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, freelancer.id);
		await chooseResponse(customer.accessToken, order.id, responseId);

		const res = await beginDeal(freelancer.accessToken, order.id);

		expect(res.status).toBe(404);
		const deal = await prisma.deal.findUnique({ where: { orderId: order.id } });
		expect(deal.status).toBe('AWAITING_FUNDS');
	});

	it('заказчик запустить не может: 403, посторонний исполнитель: 404', async () => {
		const { customer, order } = await funded();
		const stranger = await createFreelancer('stranger@example.com');

		const byCustomer = await beginDeal(customer.accessToken, order.id);
		const foreign = await beginDeal(stranger.accessToken, order.id);

		expect(byCustomer.status).toBe(403);
		expect(foreign.status).toBe(404);
	});

	it('статус сделки виден в списках у обеих сторон', async () => {
		const { customer, freelancer, order } = await funded();
		await beginDeal(freelancer.accessToken, order.id);

		const mine = await listMine(customer.accessToken);
		const assigned = await listAssigned(freelancer.accessToken);

		const expected = {
			status: 'ACTIVE',
			stagesTotal: 2,
			currentStage: { position: 1, status: 'IN_PROGRESS' },
			reviewed: { byCustomer: false, byFreelancer: false },
		};
		expect(mine.body.data.items[0].deal).toEqual(expected);
		expect(assigned.body.data.items[0].deal).toEqual(expected);
	});

	it('сделку видят только участники', async () => {
		const { customer, freelancer, order } = await funded();
		const stranger = await createFreelancer('stranger@example.com');

		const forCustomer = await dealOf(customer.accessToken, order.id);
		const forFreelancer = await dealOf(freelancer.accessToken, order.id);
		const forStranger = await dealOf(stranger.accessToken, order.id);

		expect(forCustomer.status).toBe(200);
		expect(forFreelancer.status).toBe(200);
		expect(forStranger.status).toBe(404);
	});
});
// Служебные сообщения о сделке в проверках живой переписки не участвуют
const humanMessages = (res) => res.body.data.items.filter((item) => item.kind === 'TEXT');
const stagePost = (token, orderId, position, action, body) => {
	const req = request(app)
		.post(`${ORDERS}/${orderId}/deal/stages/${position}/${action}`)
		.set(authHeader(token));
	return body ? req.send(body) : req;
};
const submitStage = (token, orderId, position, body = {}) =>
	stagePost(token, orderId, position, 'submit', body);
const acceptStage = (token, orderId, position) => stagePost(token, orderId, position, 'accept');
const reviseStage = (token, orderId, position, body = {}) =>
	stagePost(token, orderId, position, 'revision', body);
const cancelDealReq = (token, orderId, body = {}) =>
	request(app).post(`${ORDERS}/${orderId}/deal/cancel`).set(authHeader(token)).send(body);
const unassignReq = (token, orderId) =>
	request(app).post(`${ORDERS}/${orderId}/deal/unassign`).set(authHeader(token));

// Сделка в работе: два этапа (20 000 и 30 000), средства зарезервированы, исполнитель её запустил
const activeDeal = async ({ customer: existingCustomer, freelancerEmail } = {}) => {
	const customer = existingCustomer ?? (await createCustomer());
	const freelancer = await createFreelancer(freelancerEmail);
	const order = await insertOrder(customer.id, { title: 'Заказ с этапами', budget: 50000 });
	await prisma.orderStage.createMany({
		data: [
			{ orderId: order.id, position: 1, title: 'Дизайн', budget: 20000 },
			{ orderId: order.id, position: 2, title: 'Вёрстка', budget: 30000 },
		],
	});
	await respondTo(freelancer.accessToken, order.id);
	const responseId = await responseIdOf(customer, order.id, freelancer.id);
	await chooseResponse(customer.accessToken, order.id, responseId);
	await fundDeal(customer, order.id); // на счёте было 1 000 000, в резерве 50 000
	await beginDeal(freelancer.accessToken, order.id);
	return { customer, freelancer, order };
};

const balanceOf = async (token) => (await walletOf(token)).body.data.balance;

describe('Безопасная сделка: сдача и приёмка этапов', () => {
	it('сдача: этап на проверке, комментарий в этапе, в чате только короткая карточка', async () => {
		const { customer, freelancer, order } = await activeDeal();

		const res = await submitStage(freelancer.accessToken, order.id, 1, {
			comment: 'Макеты готовы',
		});

		expect(res.status).toBe(200);
		const [first] = res.body.data.deal.stages;
		expect(first.status).toBe('IN_REVIEW');
		expect(first.submission).toMatchObject({ comment: 'Макеты готовы', attachments: [] });
		const chats = await conversationsOf(customer.accessToken);
		const thread = await messagesOf(customer.accessToken, chats.body.data.items[0].id);
		const last = thread.body.data.items.at(-1);
		expect(last.kind).toBe('SYSTEM');
		expect(last.text).toContain('Исполнитель сдал Этап 1');
		expect(last.text).not.toContain('Макеты готовы');
		const notices = await notificationsOf(customer.accessToken);
		expect(notices.body.data.items[0].type).toBe('STAGE_SUBMITTED');
	});

	it('приёмка: деньги за этап у исполнителя, следующий этап в работе, остаток в резерве', async () => {
		const { customer, freelancer, order } = await activeDeal();
		await submitStage(freelancer.accessToken, order.id, 1);

		const res = await acceptStage(customer.accessToken, order.id, 1);

		expect(res.status).toBe(200);
		expect(res.body.data.deal).toMatchObject({ status: 'ACTIVE', frozenAmount: 30000 });
		expect(res.body.data.deal.stages.map((s) => s.status)).toEqual(['ACCEPTED', 'IN_PROGRESS']);
		expect(await balanceOf(freelancer.accessToken)).toBe(20000);
		expect(await balanceOf(customer.accessToken)).toBe(950000);
		const notices = await notificationsOf(freelancer.accessToken);
		expect(notices.body.data.items[0].type).toBe('STAGE_ACCEPTED');
		const ledger = await walletOf(freelancer.accessToken);
		expect(ledger.body.data.transactions[0]).toMatchObject({ type: 'RELEASE', amount: 20000 });
	});

	it('последний этап завершает сделку и заказ, все деньги на месте', async () => {
		const { customer, freelancer, order } = await activeDeal();
		await submitStage(freelancer.accessToken, order.id, 1);
		await acceptStage(customer.accessToken, order.id, 1);
		await submitStage(freelancer.accessToken, order.id, 2);

		const res = await acceptStage(customer.accessToken, order.id, 2);

		expect(res.body.data.deal).toMatchObject({ status: 'COMPLETED', frozenAmount: 0 });
		const saved = await prisma.order.findUnique({ where: { id: order.id } });
		expect(saved.status).toBe('COMPLETED');
		const customerBalance = await balanceOf(customer.accessToken);
		const freelancerBalance = await balanceOf(freelancer.accessToken);
		expect(freelancerBalance).toBe(50000);
		// Деньги не появляются и не исчезают: пополнили 1 000 000, всё либо у заказчика, либо у исполнителя
		expect(customerBalance + freelancerBalance).toBe(1_000_000);
		const notices = await notificationsOf(freelancer.accessToken);
		expect(notices.body.data.items[0].type).toBe('DEAL_COMPLETED');
		const chats = await conversationsOf(customer.accessToken);
		expect((await sendTo(customer.accessToken, chats.body.data.items[0].id, 'Привет')).status).toBe(
			409,
		);
	});

	it('комиссия платформы вычитается из выплаты и записывается в этап', async () => {
		const { customer, freelancer, order } = await activeDeal();
		process.env.PLATFORM_FEE_PERCENT = '10';

		try {
			await submitStage(freelancer.accessToken, order.id, 1);
			await acceptStage(customer.accessToken, order.id, 1);
		} finally {
			delete process.env.PLATFORM_FEE_PERCENT;
		}

		expect(await balanceOf(freelancer.accessToken)).toBe(18000);
		const stage = await prisma.dealStage.findFirst({ where: { position: 1 } });
		expect(stage.feeAmount).toBe(2000);
	});

	it('доработка: комментарий обязателен, этап возвращается исполнителю и сдаётся снова', async () => {
		const { customer, freelancer, order } = await activeDeal();
		await submitStage(freelancer.accessToken, order.id, 1);

		const empty = await reviseStage(customer.accessToken, order.id, 1, { comment: '  ' });
		const res = await reviseStage(customer.accessToken, order.id, 1, {
			comment: 'Поправьте шрифты',
		});
		const again = await submitStage(freelancer.accessToken, order.id, 1);

		expect(empty.status).toBe(400);
		expect(res.status).toBe(200);
		expect(res.body.data.deal.stages[0].status).toBe('REVISION');
		expect(again.body.data.deal.stages[0].status).toBe('IN_REVIEW');
		const notices = await notificationsOf(freelancer.accessToken);
		expect(notices.body.data.items[0].type).toBe('STAGE_REVISION');
		expect(await balanceOf(freelancer.accessToken)).toBe(0);
	});

	it('действия вне очереди и в неверном состоянии: 409, деньги не двигаются', async () => {
		const { customer, freelancer, order } = await activeDeal();

		const acceptEarly = await acceptStage(customer.accessToken, order.id, 1);
		const submitSecond = await submitStage(freelancer.accessToken, order.id, 2);
		await submitStage(freelancer.accessToken, order.id, 1);
		const submitTwice = await submitStage(freelancer.accessToken, order.id, 1);
		const acceptSecond = await acceptStage(customer.accessToken, order.id, 2);

		expect(acceptEarly.status).toBe(409);
		expect(submitSecond.status).toBe(409);
		expect(submitTwice.status).toBe(409);
		expect(acceptSecond.status).toBe(409);
		expect(await balanceOf(freelancer.accessToken)).toBe(0);
	});

	it('некорректный номер этапа: 400', async () => {
		const { freelancer, order } = await activeDeal();

		for (const position of [0, 11, 'abc']) {
			const res = await submitStage(freelancer.accessToken, order.id, position);
			expect(res.status).toBe(400);
		}
	});

	it('права: заказчик не сдаёт, исполнитель не принимает, посторонние 404, без токена 401', async () => {
		const { customer, freelancer, order } = await activeDeal();
		await submitStage(freelancer.accessToken, order.id, 1);
		const strangerCustomer = await createCustomer('stranger-c@example.com');
		const strangerFreelancer = await createFreelancer('stranger-f@example.com');

		const byCustomer = await submitStage(customer.accessToken, order.id, 1);
		const byFreelancer = await acceptStage(freelancer.accessToken, order.id, 1);
		const foreignAccept = await acceptStage(strangerCustomer.accessToken, order.id, 1);
		const foreignSubmit = await submitStage(strangerFreelancer.accessToken, order.id, 1);
		const anonymous = await request(app).post(`${ORDERS}/${order.id}/deal/stages/1/accept`);

		expect(byCustomer.status).toBe(403);
		expect(byFreelancer.status).toBe(403);
		expect(foreignAccept.status).toBe(404);
		expect(foreignSubmit.status).toBe(404);
		expect(anonymous.status).toBe(401);
		expect(await balanceOf(freelancer.accessToken)).toBe(0);
	});

	it('два «принять» одновременно: исполнитель получает деньги один раз', async () => {
		const { customer, freelancer, order } = await activeDeal();
		await submitStage(freelancer.accessToken, order.id, 1);

		const [first, second] = await Promise.all([
			acceptStage(customer.accessToken, order.id, 1),
			acceptStage(customer.accessToken, order.id, 1),
		]);

		expect([first.status, second.status].sort()).toEqual([200, 409]);
		expect(await balanceOf(freelancer.accessToken)).toBe(20000);
		expect(await prisma.walletTransaction.count({ where: { type: 'RELEASE' } })).toBe(1);
	});
});

describe('Безопасная сделка: прерывание', () => {
	it('прерывание на первом этапе: весь резерв возвращается заказчику, заказ и чат закрыты', async () => {
		const { customer, freelancer, order } = await activeDeal();

		const res = await cancelDealReq(customer.accessToken, order.id);

		expect(res.status).toBe(200);
		expect(res.body.data.deal).toMatchObject({ status: 'CANCELLED', frozenAmount: 0 });
		expect(await balanceOf(customer.accessToken)).toBe(1_000_000);
		expect(await balanceOf(freelancer.accessToken)).toBe(0);
		const saved = await prisma.order.findUnique({ where: { id: order.id } });
		expect(saved.status).toBe('CANCELLED');
		const notices = await notificationsOf(freelancer.accessToken);
		expect(notices.body.data.items[0].type).toBe('DEAL_CANCELLED');
		const chats = await conversationsOf(customer.accessToken);
		const write = await sendTo(customer.accessToken, chats.body.data.items[0].id, 'Привет');
		expect(write.status).toBe(409);
	});

	it('после принятого этапа возвращается только остаток, принятый этап остаётся оплаченным', async () => {
		const { customer, freelancer, order } = await activeDeal();
		await submitStage(freelancer.accessToken, order.id, 1);
		await acceptStage(customer.accessToken, order.id, 1);

		await cancelDealReq(customer.accessToken, order.id);

		expect(await balanceOf(freelancer.accessToken)).toBe(20000);
		expect(await balanceOf(customer.accessToken)).toBe(980000);
	});

	it('до запуска исполнителем тоже можно прервать: резерв возвращается целиком', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id, { budget: 40000 });
		await respondTo(freelancer.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, freelancer.id);
		await chooseResponse(customer.accessToken, order.id, responseId);
		await fundDeal(customer, order.id);

		const res = await cancelDealReq(customer.accessToken, order.id);

		expect(res.status).toBe(200);
		expect(await balanceOf(customer.accessToken)).toBe(1_000_000);
	});

	it('до резерва средств прервать нельзя: 409 (есть отмена назначения)', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id, { budget: 40000 });
		await respondTo(freelancer.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, freelancer.id);
		await chooseResponse(customer.accessToken, order.id, responseId);

		const res = await cancelDealReq(customer.accessToken, order.id);

		expect(res.status).toBe(409);
	});

	it('исполнитель прервать не может: 403, посторонний: 404', async () => {
		const { freelancer, order } = await activeDeal();
		const stranger = await createCustomer('stranger@example.com');

		const byFreelancer = await cancelDealReq(freelancer.accessToken, order.id);
		const foreign = await cancelDealReq(stranger.accessToken, order.id);

		expect(byFreelancer.status).toBe(403);
		expect(foreign.status).toBe(404);
	});

	it('два «прервать» одновременно: возврат один раз', async () => {
		const { customer, order } = await activeDeal();

		const [first, second] = await Promise.all([
			cancelDealReq(customer.accessToken, order.id),
			cancelDealReq(customer.accessToken, order.id),
		]);

		expect([first.status, second.status].sort()).toEqual([200, 409]);
		expect(await balanceOf(customer.accessToken)).toBe(1_000_000);
		expect(await prisma.walletTransaction.count({ where: { type: 'REFUND' } })).toBe(1);
	});

	it('исполнитель по-прежнему открывает заказ с прерванной сделкой, а удалить его нельзя', async () => {
		const { customer, freelancer, order } = await activeDeal();
		await cancelDealReq(customer.accessToken, order.id);

		const opened = await getOrder(freelancer.accessToken, order.id);
		const removed = await request(app)
			.delete(`${ORDERS}/${order.id}`)
			.set(authHeader(customer.accessToken));

		expect(opened.status).toBe(200);
		expect(removed.status).toBe(409);
		expect(await prisma.deal.count()).toBe(1);
	});
});

describe('Безопасная сделка: отмена назначения до резерва', () => {
	const assigned = async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id, { title: 'Заказ без резерва', budget: 40000 });
		await respondTo(freelancer.accessToken, order.id);
		const responseId = await responseIdOf(customer, order.id, freelancer.id);
		await chooseResponse(customer.accessToken, order.id, responseId);
		return { customer, freelancer, order, responseId };
	};

	it('заказ снова открыт, сделка удалена, отклик исполнителя снова ожидает', async () => {
		const { customer, freelancer, order } = await assigned();

		const res = await unassignReq(customer.accessToken, order.id);

		expect(res.status).toBe(200);
		expect(res.body.data.order).toMatchObject({ status: 'OPEN', executorId: null });
		expect(await prisma.deal.count()).toBe(0);
		const response = await prisma.orderResponse.findFirst({
			where: { freelancerId: freelancer.id },
		});
		expect(response.status).toBe('PENDING');
		const notices = await notificationsOf(freelancer.accessToken);
		expect(notices.body.data.items).toHaveLength(0);
	});

	it('после отмены исполнителя можно назначить заново', async () => {
		const { customer, order, responseId } = await assigned();
		await unassignReq(customer.accessToken, order.id);

		const again = await chooseResponse(customer.accessToken, order.id, responseId);

		expect(again.status).toBe(200);
		expect(await prisma.deal.count()).toBe(1);
	});

	it('после резерва средств отменить назначение нельзя: 409', async () => {
		const { customer, order } = await assigned();
		await fundDeal(customer, order.id);

		const res = await unassignReq(customer.accessToken, order.id);

		expect(res.status).toBe(409);
		expect(await prisma.deal.count()).toBe(1);
	});

	it('исполнитель отменить не может: 403, посторонний заказчик: 404', async () => {
		const { freelancer, order } = await assigned();
		const stranger = await createCustomer('stranger@example.com');

		const byFreelancer = await unassignReq(freelancer.accessToken, order.id);
		const foreign = await unassignReq(stranger.accessToken, order.id);

		expect(byFreelancer.status).toBe(403);
		expect(foreign.status).toBe(404);
	});
});
const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
const makePng = () =>
	sharp({ create: { width: 12, height: 12, channels: 3, background: '#ff0000' } })
		.png()
		.toBuffer();

const binaryParser = (res, callback) => {
	const chunks = [];
	res.on('data', (chunk) => chunks.push(chunk));
	res.on('end', () => callback(null, Buffer.concat(chunks)));
};
const downloadFile = (url) => request(app).get(url).buffer(true).parse(binaryParser);

// Меняет параметры ссылки на файл (проверка подделки)
const withParams = (url, params) => {
	const parsed = new URL(url, 'http://localhost');
	for (const [key, value] of Object.entries(params)) parsed.searchParams.set(key, value);
	return `${parsed.pathname}${parsed.search}`;
};

const storedFilesCount = async () => {
	const entries = await readdir(attachmentsDir, { recursive: true, withFileTypes: true }).catch(
		() => [],
	);
	return entries.filter((entry) => entry.isFile()).length;
};

const attach = (req, files) => {
	for (const file of files) {
		req.attach('files', file.buffer, { filename: file.name, contentType: file.type });
	}
	return req;
};
const sendWithFiles = (token, conversationId, { text, files = [] }) => {
	const req = request(app)
		.post(`/api/v1/conversations/${conversationId}/messages`)
		.set(authHeader(token));
	if (text !== undefined) req.field('text', text);
	return attach(req, files);
};
const submitWithFiles = (token, orderId, position, { comment, files = [] }) => {
	const req = request(app)
		.post(`${ORDERS}/${orderId}/deal/stages/${position}/submit`)
		.set(authHeader(token));
	if (comment !== undefined) req.field('comment', comment);
	return attach(req, files);
};

describe('Файлы в чате', () => {
	it('сообщение с файлом: собеседник видит вложение и скачивает его по подписанной ссылке', async () => {
		const { customer, freelancer, conversationId } = await startDeal();

		const res = await sendWithFiles(customer.accessToken, conversationId, {
			text: 'Вот ТЗ',
			files: [{ name: 'ТЗ проекта.pdf', type: 'application/pdf', buffer: PDF }],
		});

		expect(res.status).toBe(201);
		const [file] = res.body.data.message.attachments;
		expect(file).toMatchObject({
			name: 'ТЗ проекта.pdf',
			mimeType: 'application/pdf',
			size: PDF.length,
			isImage: false,
		});
		expect(file).not.toHaveProperty('storageKey');

		const thread = await messagesOf(freelancer.accessToken, conversationId);
		const received = humanMessages(thread).at(-1).attachments[0];
		const downloaded = await downloadFile(received.url);
		expect(downloaded.status).toBe(200);
		expect(downloaded.body.equals(PDF)).toBe(true);
		expect(downloaded.headers['content-type']).toContain('application/pdf');
		expect(downloaded.headers['x-content-type-options']).toBe('nosniff');
		expect(downloaded.headers['content-disposition']).toContain('attachment');
	});

	it('картинка пересобирается в WebP и открывается прямо в браузере', async () => {
		const { customer, conversationId } = await startDeal();

		const res = await sendWithFiles(customer.accessToken, conversationId, {
			files: [{ name: 'схема.png', type: 'image/png', buffer: await makePng() }],
		});

		expect(res.status).toBe(201);
		const [file] = res.body.data.message.attachments;
		expect(file).toMatchObject({ name: 'схема.webp', mimeType: 'image/webp', isImage: true });
		const downloaded = await downloadFile(file.url);
		expect(downloaded.headers['content-type']).toContain('image/webp');
		expect(downloaded.headers['content-disposition']).toMatch(/^inline/);
	});

	it('сообщение из одних файлов разрешено, в списке чатов оно показано как «Вложение»', async () => {
		const { customer, freelancer, conversationId } = await startDeal();

		const res = await sendWithFiles(customer.accessToken, conversationId, {
			files: [{ name: 'ТЗ.pdf', type: 'application/pdf', buffer: PDF }],
		});

		expect(res.status).toBe(201);
		const list = await conversationsOf(freelancer.accessToken);
		expect(list.body.data.items[0].lastMessage.text).toBe('Вложение');
	});

	it('пустое сообщение без файлов: 400', async () => {
		const { customer, conversationId } = await startDeal();

		const res = await sendWithFiles(customer.accessToken, conversationId, { text: '   ' });

		expect(res.status).toBe(400);
	});

	it('опасные и неподходящие файлы отклоняются по содержимому: 400, на диск и в базу ничего не попадает', async () => {
		const { customer, conversationId } = await startDeal();
		const bad = [
			{
				name: 'run.exe',
				type: 'application/octet-stream',
				buffer: Buffer.concat([Buffer.from('MZ'), Buffer.alloc(200, 1)]),
			},
			{
				name: 'archive.zip',
				type: 'application/zip',
				buffer: Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(100, 2)]),
			},
			{ name: 'fake.pdf', type: 'application/pdf', buffer: Buffer.from('это просто текст') },
			{
				name: 'page.png',
				type: 'image/png',
				buffer: Buffer.from('<html><script>alert(1)</script></html>'),
			},
			{
				name: 'image.svg',
				type: 'image/svg+xml',
				buffer: Buffer.from(
					'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
				),
			},
		];
		const before = await storedFilesCount();

		for (const file of bad) {
			const res = await sendWithFiles(customer.accessToken, conversationId, { files: [file] });
			expect(res.status).toBe(400);
		}

		expect(await storedFilesCount()).toBe(before);
		expect(await prisma.message.count({ where: { kind: 'TEXT' } })).toBe(0);
	});

	it('один плохой файл среди хороших отклоняет всё сообщение, хорошие не остаются на диске', async () => {
		const { customer, conversationId } = await startDeal();
		const before = await storedFilesCount();

		const res = await sendWithFiles(customer.accessToken, conversationId, {
			text: 'Файлы',
			files: [
				{ name: 'ТЗ.pdf', type: 'application/pdf', buffer: PDF },
				{ name: 'run.exe', type: 'application/octet-stream', buffer: Buffer.alloc(50, 'M') },
			],
		});

		expect(res.status).toBe(400);
		expect(await storedFilesCount()).toBe(before);
		expect(await prisma.message.count({ where: { kind: 'TEXT' } })).toBe(0);
	});

	it('текст .txt принимается, бинарный файл под видом .txt нет', async () => {
		const { customer, conversationId } = await startDeal();

		const ok = await sendWithFiles(customer.accessToken, conversationId, {
			files: [{ name: 'заметки.txt', type: 'text/plain', buffer: Buffer.from('Привет, мир') }],
		});
		const binary = await sendWithFiles(customer.accessToken, conversationId, {
			files: [
				{
					name: 'data.txt',
					type: 'text/plain',
					buffer: Buffer.concat([Buffer.from('abc'), Buffer.from([0]), Buffer.from('def')]),
				},
			],
		});

		expect(ok.status).toBe(201);
		expect(ok.body.data.message.attachments[0].mimeType).toBe('text/plain');
		expect(binary.status).toBe(400);
	});

	it('лимиты: больше пяти файлов или файл больше 10 МБ: 400, ничего не сохраняется', async () => {
		const { customer, conversationId } = await startDeal();
		const before = await storedFilesCount();

		const many = await sendWithFiles(customer.accessToken, conversationId, {
			files: Array.from({ length: 6 }, (_, index) => ({
				name: `ТЗ-${index}.pdf`,
				type: 'application/pdf',
				buffer: PDF,
			})),
		});
		const huge = await sendWithFiles(customer.accessToken, conversationId, {
			files: [
				{ name: 'big.txt', type: 'text/plain', buffer: Buffer.alloc(10 * 1024 * 1024 + 1, 'a') },
			],
		});

		expect(many.status).toBe(400);
		expect(huge.status).toBe(400);
		expect(await storedFilesCount()).toBe(before);
	});

	it('путь в имени файла отбрасывается', async () => {
		const { customer, conversationId } = await startDeal();

		const res = await sendWithFiles(customer.accessToken, conversationId, {
			files: [{ name: '../../evil.pdf', type: 'application/pdf', buffer: PDF }],
		});

		expect(res.status).toBe(201);
		expect(res.body.data.message.attachments[0].name).toBe('evil.pdf');
	});

	it('чат закрыт: файлы не принимаются (409) и на диск не пишутся', async () => {
		const { customer, order, conversationId } = await startDeal();
		await prisma.order.update({ where: { id: order.id }, data: { status: 'COMPLETED' } });
		const before = await storedFilesCount();

		const res = await sendWithFiles(customer.accessToken, conversationId, {
			files: [{ name: 'ТЗ.pdf', type: 'application/pdf', buffer: PDF }],
		});

		expect(res.status).toBe(409);
		expect(await storedFilesCount()).toBe(before);
	});

	it('посторонний прикрепить файл к чужому чату не может: 404', async () => {
		const { conversationId } = await startDeal();
		const stranger = await createFreelancer('stranger@example.com');
		const before = await storedFilesCount();

		const res = await sendWithFiles(stranger.accessToken, conversationId, {
			files: [{ name: 'ТЗ.pdf', type: 'application/pdf', buffer: PDF }],
		});

		expect(res.status).toBe(404);
		expect(await storedFilesCount()).toBe(before);
	});

	it('ссылку нельзя подделать: чужой пользователь, подпись, срок и отсутствие параметров дают 403', async () => {
		const { customer, conversationId } = await startDeal();
		const stranger = await createFreelancer('stranger@example.com');
		const sent = await sendWithFiles(customer.accessToken, conversationId, {
			files: [{ name: 'ТЗ.pdf', type: 'application/pdf', buffer: PDF }],
		});
		const { url } = sent.body.data.message.attachments[0];

		const asStranger = await downloadFile(withParams(url, { u: stranger.id }));
		const badSignature = await downloadFile(withParams(url, { s: 'x'.repeat(43) }));
		const expired = await downloadFile(withParams(url, { e: '1000' }));
		const bare = await downloadFile(url.split('?')[0]);

		for (const res of [asStranger, badSignature, expired, bare]) {
			expect(res.status).toBe(403);
		}
		expect((await downloadFile(url)).status).toBe(200);
	});
});

describe('Сдача этапа: комментарий и файлы в панели этапов', () => {
	it('комментарий и файл лежат в этапе и скачиваются заказчиком, в чате их нет', async () => {
		const { customer, freelancer, order } = await activeDeal();

		const res = await submitWithFiles(freelancer.accessToken, order.id, 1, {
			comment: 'Ссылка на git',
			files: [{ name: 'Document.pdf', type: 'application/pdf', buffer: PDF }],
		});

		expect(res.status).toBe(200);
		const dealRes = await dealOf(customer.accessToken, order.id);
		const [stage] = dealRes.body.data.deal.stages;
		expect(stage.status).toBe('IN_REVIEW');
		expect(stage.submission.comment).toBe('Ссылка на git');
		expect(stage.submission.attachments[0]).toMatchObject({ name: 'Document.pdf' });
		const downloaded = await downloadFile(stage.submission.attachments[0].url);
		expect(downloaded.body.equals(PDF)).toBe(true);

		const chats = await conversationsOf(customer.accessToken);
		const conversationId = chats.body.data.items[0].id;
		const thread = await messagesOf(customer.accessToken, conversationId);
		expect(
			thread.body.data.items.every(
				(message) => !message.text.includes('Ссылка на git') && message.attachments.length === 0,
			),
		).toBe(true);
		const detail = await chatDetail(customer.accessToken, conversationId);
		expect(detail.body.data.conversation.deal.stages[0].submission.comment).toBe('Ссылка на git');
	});

	it('после доработки в этапе показана последняя сдача', async () => {
		const { customer, freelancer, order } = await activeDeal();
		await submitWithFiles(freelancer.accessToken, order.id, 1, { comment: 'Первая версия' });
		await reviseStage(customer.accessToken, order.id, 1, { comment: 'Поправьте шрифты' });

		const res = await submitWithFiles(freelancer.accessToken, order.id, 1, { comment: 'Исправил' });

		expect(res.body.data.deal.stages[0].submission.comment).toBe('Исправил');
		expect(await prisma.stageSubmission.count()).toBe(2);
	});

	it('сдача с неподходящим файлом: 400, этап остаётся в работе, файл не сохраняется', async () => {
		const { freelancer, order } = await activeDeal();
		const before = await storedFilesCount();

		const res = await submitWithFiles(freelancer.accessToken, order.id, 1, {
			comment: 'Готово',
			files: [{ name: 'run.exe', type: 'application/octet-stream', buffer: Buffer.alloc(80, 'M') }],
		});

		expect(res.status).toBe(400);
		const stage = await prisma.dealStage.findFirst({ where: { position: 1 } });
		expect(stage.status).toBe('IN_PROGRESS');
		expect(await storedFilesCount()).toBe(before);
	});

	it('сдача вне очереди или заказчиком: файлы не остаются на диске', async () => {
		const { customer, freelancer, order } = await activeDeal();
		const before = await storedFilesCount();
		const file = { name: 'Document.pdf', type: 'application/pdf', buffer: PDF };

		const outOfOrder = await submitWithFiles(freelancer.accessToken, order.id, 2, {
			files: [file],
		});
		const byCustomer = await submitWithFiles(customer.accessToken, order.id, 1, { files: [file] });

		expect(outOfOrder.status).toBe(409);
		expect(byCustomer.status).toBe(403);
		expect(await storedFilesCount()).toBe(before);
	});
});

describe('Безопасная сделка: «Отклонить» сданный этап', () => {
	it('без причины 400 и деньги на месте, с причиной сделка прервана и резерв возвращён', async () => {
		const { customer, freelancer, order } = await activeDeal();
		await submitStage(freelancer.accessToken, order.id, 1);

		const withoutReason = await cancelDealReq(customer.accessToken, order.id);
		const deal = await prisma.deal.findUnique({ where: { orderId: order.id } });
		const withReason = await cancelDealReq(customer.accessToken, order.id, {
			comment: 'Не соответствует ТЗ',
		});

		expect(withoutReason.status).toBe(400);
		expect(deal).toMatchObject({ status: 'ACTIVE', frozenAmount: 50000 });
		expect(withReason.status).toBe(200);
		expect(await balanceOf(customer.accessToken)).toBe(1_000_000);
		expect(await balanceOf(freelancer.accessToken)).toBe(0);
		const chats = await conversationsOf(customer.accessToken);
		const thread = await messagesOf(customer.accessToken, chats.body.data.items[0].id);
		const last = thread.body.data.items.at(-1);
		expect(last.text).toContain('Не соответствует ТЗ');
		expect(last.text).toContain('возвращены заказчику');
		const notices = await notificationsOf(freelancer.accessToken);
		expect(notices.body.data.items[0].type).toBe('DEAL_CANCELLED');
	});
});
const reviewReq = (token, orderId, body) =>
	request(app).post(`${ORDERS}/${orderId}/deal/review`).set(authHeader(token)).send(body);
const dealReviewsReq = (token, orderId) =>
	request(app).get(`${ORDERS}/${orderId}/deal/reviews`).set(authHeader(token));
const reviewsAbout = (token, userId, query = {}) =>
	request(app).get(`/api/v1/reviews/user/${userId}`).set(authHeader(token)).query(query);
const withdrawReq = (token, amount) =>
	request(app).post('/api/v1/wallet/demo-withdraw').set(authHeader(token)).send({ amount });
const profileOf = (userId) => prisma.profile.findUnique({ where: { userId } });

// Сделка, пройденная до конца: оба этапа приняты
const completedDeal = async (options) => {
	const ctx = await activeDeal(options);
	const { customer, freelancer, order } = ctx;
	await submitStage(freelancer.accessToken, order.id, 1);
	await acceptStage(customer.accessToken, order.id, 1);
	await submitStage(freelancer.accessToken, order.id, 2);
	await acceptStage(customer.accessToken, order.id, 2);
	return ctx;
};

describe('Отзывы и рейтинг', () => {
	it('заказчик оценивает исполнителя: рейтинг профиля обновляется, исполнитель получает уведомление', async () => {
		const { customer, freelancer, order } = await completedDeal();

		const res = await reviewReq(customer.accessToken, order.id, {
			rating: 5,
			text: 'Отличная работа',
		});

		expect(res.status).toBe(201);
		expect(res.body.data.reviews).toMatchObject({
			canReview: false,
			mine: { rating: 5, text: 'Отличная работа' },
			theirs: null,
		});
		expect(await profileOf(freelancer.id)).toMatchObject({ ratingAvg: 5, ratingCount: 1 });
		const notices = await notificationsOf(freelancer.accessToken);
		expect(notices.body.data.items[0]).toMatchObject({
			type: 'REVIEW_RECEIVED',
			body: 'Заказ с этапами',
		});
	});

	it('исполнитель оценивает заказчика, и каждый видит отзыв другого', async () => {
		const { customer, freelancer, order } = await completedDeal();
		await reviewReq(customer.accessToken, order.id, { rating: 4, text: 'Хорошо' });
		await reviewReq(freelancer.accessToken, order.id, { rating: 5 });

		const forFreelancer = await dealReviewsReq(freelancer.accessToken, order.id);
		const forCustomer = await dealReviewsReq(customer.accessToken, order.id);

		expect(forFreelancer.body.data.reviews).toMatchObject({
			canReview: false,
			mine: { rating: 5, text: null },
			theirs: { rating: 4, text: 'Хорошо' },
		});
		expect(forCustomer.body.data.reviews.theirs.rating).toBe(5);
		expect(await profileOf(customer.id)).toMatchObject({ ratingAvg: 5, ratingCount: 1 });
	});

	it('рейтинг это среднее по всем отзывам', async () => {
		const first = await completedDeal();
		const second = await completedDeal({
			customer: first.customer,
			freelancerEmail: 'second@example.com',
		});

		await reviewReq(first.freelancer.accessToken, first.order.id, { rating: 5 });
		await reviewReq(second.freelancer.accessToken, second.order.id, { rating: 2 });

		expect(await profileOf(first.customer.id)).toMatchObject({ ratingAvg: 3.5, ratingCount: 2 });
	});

	it('оценки пришли одновременно: ни одна не теряется', async () => {
		const first = await completedDeal();
		const second = await completedDeal({
			customer: first.customer,
			freelancerEmail: 'second@example.com',
		});

		await Promise.all([
			reviewReq(first.freelancer.accessToken, first.order.id, { rating: 5 }),
			reviewReq(second.freelancer.accessToken, second.order.id, { rating: 1 }),
		]);

		expect(await profileOf(first.customer.id)).toMatchObject({ ratingAvg: 3, ratingCount: 2 });
	});

	it('рейтинг заказчика работает в фильтре заказов', async () => {
		const { customer, freelancer, order } = await completedDeal();
		await reviewReq(freelancer.accessToken, order.id, { rating: 5 });
		await insertOrder(customer.id, { title: 'Новый заказ' });
		const watcher = await createFreelancer('watcher@example.com');

		const rated = await listOrders(watcher.accessToken, { minRating: 4.5 });

		expect(rated.body.data.items.map((item) => item.title)).toEqual(['Новый заказ']);
		expect(rated.body.data.items[0].customer.rating).toBe(5);
	});

	it('повторный отзыв: 409, рейтинг не меняется; одновременные: проходит один', async () => {
		const { customer, freelancer, order } = await completedDeal();

		const [first, second] = await Promise.all([
			reviewReq(customer.accessToken, order.id, { rating: 5 }),
			reviewReq(customer.accessToken, order.id, { rating: 1 }),
		]);
		const again = await reviewReq(customer.accessToken, order.id, { rating: 3 });

		expect([first.status, second.status].sort()).toEqual([201, 409]);
		expect(again.status).toBe(409);
		expect(await prisma.review.count()).toBe(1);
		expect((await profileOf(freelancer.id)).ratingCount).toBe(1);
	});

	it('до завершения сделки отзыв оставить нельзя: 409', async () => {
		const { customer, freelancer, order } = await activeDeal();

		const byCustomer = await reviewReq(customer.accessToken, order.id, { rating: 5 });
		const byFreelancer = await reviewReq(freelancer.accessToken, order.id, { rating: 5 });
		const state = await dealReviewsReq(customer.accessToken, order.id);

		expect(byCustomer.status).toBe(409);
		expect(byFreelancer.status).toBe(409);
		expect(state.body.data.reviews.canReview).toBe(false);
	});

	it('по прерванной сделке отзыв оставить нельзя: 409', async () => {
		const { customer, order } = await activeDeal();
		await cancelDealReq(customer.accessToken, order.id);

		const res = await reviewReq(customer.accessToken, order.id, { rating: 1 });

		expect(res.status).toBe(409);
	});

	it('посторонний: 404, без токена: 401', async () => {
		const { order } = await completedDeal();
		const stranger = await createFreelancer('stranger@example.com');

		const foreign = await reviewReq(stranger.accessToken, order.id, { rating: 5 });
		const foreignRead = await dealReviewsReq(stranger.accessToken, order.id);
		const anonymous = await request(app)
			.post(`${ORDERS}/${order.id}/deal/review`)
			.send({ rating: 5 });

		expect(foreign.status).toBe(404);
		expect(foreignRead.status).toBe(404);
		expect(anonymous.status).toBe(401);
		expect(await prisma.review.count()).toBe(0);
	});

	it('некорректная оценка или слишком длинный текст: 400', async () => {
		const { customer, order } = await completedDeal();

		for (const body of [
			{ rating: 0 },
			{ rating: 6 },
			{ rating: 4.5 },
			{ rating: '5' },
			{},
			{ rating: 5, text: 'я'.repeat(1001) },
		]) {
			const res = await reviewReq(customer.accessToken, order.id, body);
			expect(res.status).toBe(400);
		}
		expect(await prisma.review.count()).toBe(0);
	});

	it('сразу после завершения сделки отзыв можно оставить', async () => {
		const { customer, order } = await completedDeal();

		const res = await dealReviewsReq(customer.accessToken, order.id);

		expect(res.body.data.reviews).toMatchObject({
			canReview: true,
			mine: null,
			theirs: null,
			partnerName: 'Иван Петров',
		});
	});

	it('в списках видно, кто оставил отзыв', async () => {
		const { customer, order } = await completedDeal();
		await reviewReq(customer.accessToken, order.id, { rating: 5 });

		const mine = await listMine(customer.accessToken);

		expect(mine.body.data.items[0].deal.reviewed).toEqual({
			byCustomer: true,
			byFreelancer: false,
		});
	});

	it('отзывы о пользователе для профиля: новые сверху, постраничные', async () => {
		const first = await completedDeal();
		const second = await completedDeal({
			customer: first.customer,
			freelancerEmail: 'second@example.com',
		});
		await reviewReq(first.freelancer.accessToken, first.order.id, { rating: 5, text: 'Первый' });
		await reviewReq(second.freelancer.accessToken, second.order.id, { rating: 2, text: 'Второй' });
		const watcher = await createFreelancer('watcher@example.com');

		const all = await reviewsAbout(watcher.accessToken, first.customer.id);
		const paged = await reviewsAbout(watcher.accessToken, first.customer.id, { limit: 1, page: 2 });

		expect(all.status).toBe(200);
		expect(all.body.data.total).toBe(2);
		expect(all.body.data.average).toBe(3.5);
		expect(all.body.data.items.map((item) => item.text)).toEqual(['Второй', 'Первый']);
		expect(all.body.data.items[0]).toMatchObject({
			rating: 2,
			orderTitle: 'Заказ с этапами',
			author: { name: 'Иван Петров' },
		});
		expect(paged.body.data).toMatchObject({ page: 2, pages: 2 });
		expect(paged.body.data.items.map((item) => item.text)).toEqual(['Первый']);
	});

	it('отзывы о несуществующем пользователе: 404, без токена: 401, плохая страница: 400', async () => {
		const customer = await createCustomer();

		const missing = await reviewsAbout(customer.accessToken, 'no-such-user');
		const anonymous = await request(app).get('/api/v1/reviews/user/any');
		const badPage = await reviewsAbout(customer.accessToken, customer.id, { page: 0 });

		expect(missing.status).toBe(404);
		expect(anonymous.status).toBe(401);
		expect(badPage.status).toBe(400);
	});
});

describe('/wallet: демо-вывод исполнителя', () => {
	it('исполнитель выводит деньги: баланс уменьшается, операция в журнале', async () => {
		const { customer, freelancer, order } = await activeDeal();
		await submitStage(freelancer.accessToken, order.id, 1);
		await acceptStage(customer.accessToken, order.id, 1); // 20 000 исполнителю

		const res = await withdrawReq(freelancer.accessToken, 15000);

		expect(res.status).toBe(200);
		expect(res.body.data.balance).toBe(5000);
		const wallet = await walletOf(freelancer.accessToken);
		expect(wallet.body.data.transactions[0]).toMatchObject({
			type: 'WITHDRAW',
			amount: 15000,
			balanceAfter: 5000,
		});
	});

	it('больше, чем на балансе: 409, баланс не меняется', async () => {
		const { freelancer } = await activeDeal();

		const res = await withdrawReq(freelancer.accessToken, 100);

		expect(res.status).toBe(409);
		expect(await balanceOf(freelancer.accessToken)).toBe(0);
	});

	it('два вывода одновременно не уводят баланс в минус', async () => {
		const { customer, freelancer, order } = await activeDeal();
		await submitStage(freelancer.accessToken, order.id, 1);
		await acceptStage(customer.accessToken, order.id, 1);

		const [first, second] = await Promise.all([
			withdrawReq(freelancer.accessToken, 15000),
			withdrawReq(freelancer.accessToken, 15000),
		]);

		expect([first.status, second.status].sort()).toEqual([200, 409]);
		expect(await balanceOf(freelancer.accessToken)).toBe(5000);
	});

	it('заказчик выводить не может: 403, суммы вне пределов: 400, демо выключено: 403', async () => {
		const { customer, freelancer } = await activeDeal();

		const byCustomer = await withdrawReq(customer.accessToken, 1000);
		for (const amount of [50, 100_000_001, 10.5, '1000']) {
			const res = await withdrawReq(freelancer.accessToken, amount);
			expect(res.status).toBe(400);
		}
		process.env.PAYMENTS_MODE = 'off';
		try {
			const off = await withdrawReq(freelancer.accessToken, 1000);
			expect(off.status).toBe(403);
		} finally {
			delete process.env.PAYMENTS_MODE;
		}

		expect(byCustomer.status).toBe(403);
	});
});
const putAvatar = (token, file) => {
	const req = request(app).put('/api/v1/avatars/me').set(authHeader(token));
	return file
		? req.attach('avatar', file.buffer, { filename: file.name, contentType: file.type })
		: req;
};
const deleteAvatarReq = (token) => request(app).delete('/api/v1/avatars/me').set(authHeader(token));
const avatarImage = (url) => request(app).get(url).buffer(true).parse(binaryParser);

describe('Аватарка: загрузка и раздача', () => {
	it('загрузка: адрес сохраняется в профиле, картинка отдаётся без входа квадратом 512×512 WebP', async () => {
		const customer = await createCustomer();
		const png = await sharp({
			create: { width: 300, height: 120, channels: 3, background: '#3366ff' },
		})
			.png()
			.toBuffer();

		const res = await putAvatar(customer.accessToken, {
			name: 'me.png',
			type: 'image/png',
			buffer: png,
		});

		expect(res.status).toBe(200);
		const { avatarUrl } = res.body.data;
		expect(avatarUrl).toMatch(/^\/api\/v1\/avatars\/[a-f0-9]{32}$/);
		expect((await profileOf(customer.id)).avatarUrl).toBe(avatarUrl);

		const image = await avatarImage(avatarUrl);
		expect(image.status).toBe(200);
		expect(image.headers['content-type']).toContain('image/webp');
		expect(image.headers['x-content-type-options']).toBe('nosniff');
		expect(image.headers['cache-control']).toContain('immutable');
		const meta = await sharp(image.body).metadata();
		expect([meta.format, meta.width, meta.height]).toEqual(['webp', 512, 512]);
	});

	it('загрузка работает и для исполнителя', async () => {
		const freelancer = await createFreelancer();

		const res = await putAvatar(freelancer.accessToken, {
			name: 'me.png',
			type: 'image/png',
			buffer: await makePng(),
		});

		expect(res.status).toBe(200);
	});

	it('новая аватарка заменяет старую: старый адрес перестаёт работать, файл удаляется с диска', async () => {
		const customer = await createCustomer();
		const file = { name: 'me.png', type: 'image/png', buffer: await makePng() };
		const first = await putAvatar(customer.accessToken, file);
		const filesAfterFirst = await storedFilesCount();

		const second = await putAvatar(customer.accessToken, file);

		expect(second.body.data.avatarUrl).not.toBe(first.body.data.avatarUrl);
		expect((await avatarImage(first.body.data.avatarUrl)).status).toBe(404);
		expect((await avatarImage(second.body.data.avatarUrl)).status).toBe(200);
		expect(await storedFilesCount()).toBe(filesAfterFirst);
	});

	it('неподходящие файлы отклоняются по содержимому: 400, адрес в профиле не меняется', async () => {
		const customer = await createCustomer();
		const bad = [
			{ name: 'me.png', type: 'image/png', buffer: Buffer.from('<html><script>1</script></html>') },
			{
				name: 'run.png',
				type: 'image/png',
				buffer: Buffer.concat([Buffer.from('MZ'), Buffer.alloc(200, 1)]),
			},
			{
				name: 'me.svg',
				type: 'image/svg+xml',
				buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'),
			},
			{ name: 'doc.pdf', type: 'application/pdf', buffer: PDF },
		];
		const before = await storedFilesCount();

		for (const file of bad) {
			const res = await putAvatar(customer.accessToken, file);
			expect(res.status).toBe(400);
		}

		expect((await profileOf(customer.id)).avatarUrl).toBeNull();
		expect(await storedFilesCount()).toBe(before);
	});

	it('без файла и слишком большой файл: 400', async () => {
		const customer = await createCustomer();

		const empty = await putAvatar(customer.accessToken);
		const huge = await putAvatar(customer.accessToken, {
			name: 'big.png',
			type: 'image/png',
			buffer: Buffer.alloc(5 * 1024 * 1024 + 1, 'a'),
		});

		expect(empty.status).toBe(400);
		expect(huge.status).toBe(400);
	});

	it('без токена загрузка и удаление: 401', async () => {
		const upload = await request(app).put('/api/v1/avatars/me');
		const remove = await request(app).delete('/api/v1/avatars/me');

		expect(upload.status).toBe(401);
		expect(remove.status).toBe(401);
	});

	it('удаление: адрес сбрасывается, файл убирается, повторное удаление ничего не ломает', async () => {
		const customer = await createCustomer();
		const uploaded = await putAvatar(customer.accessToken, {
			name: 'me.png',
			type: 'image/png',
			buffer: await makePng(),
		});

		const first = await deleteAvatarReq(customer.accessToken);
		const second = await deleteAvatarReq(customer.accessToken);

		expect(first.status).toBe(200);
		expect(second.status).toBe(200);
		expect((await profileOf(customer.id)).avatarUrl).toBeNull();
		expect((await avatarImage(uploaded.body.data.avatarUrl)).status).toBe(404);
	});

	it('через раздачу аватарок нельзя достать ни вложения чата, ни чужие пути', async () => {
		const { customer, conversationId } = await startDeal();
		await sendWithFiles(customer.accessToken, conversationId, {
			files: [{ name: 'ТЗ.pdf', type: 'application/pdf', buffer: PDF }],
		});
		const attachment = await prisma.attachment.findFirst();

		const byKey = await avatarImage(`/api/v1/avatars/${attachment.storageKey}`);
		const traversal = await avatarImage('/api/v1/avatars/..%2F..%2Fpackage.json');
		const garbage = await avatarImage('/api/v1/avatars/not-a-key');

		expect(byKey.status).toBe(404);
		expect(traversal.status).toBe(404);
		expect(garbage.status).toBe(404);
	});

	it('аватарка видна другим: в карточке заказа у заказчика есть адрес картинки', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id, { title: 'Заказ с аватаркой' });
		const uploaded = await putAvatar(customer.accessToken, {
			name: 'me.png',
			type: 'image/png',
			buffer: await makePng(),
		});

		const res = await getOrder(freelancer.accessToken, order.id);

		expect(res.body.data.order.customer.avatarUrl).toBe(uploaded.body.data.avatarUrl);
	});
});
describe('Удаление аккаунта и сделки', () => {
	it('незавершённая сделка не даёт удалить аккаунт ни заказчику, ни исполнителю: 409', async () => {
		const { customer, freelancer } = await activeDeal();
		await setKnownPassword(customer);
		await setKnownPassword(freelancer);

		const byCustomer = await deleteAccountReq(customer.accessToken);
		const byFreelancer = await deleteAccountReq(freelancer.accessToken);

		expect(byCustomer.status).toBe(409);
		expect(byFreelancer.status).toBe(409);
		expect((await prisma.user.findUnique({ where: { id: customer.id } })).isActive).toBe(true);
	});

	it('после прерывания сделки аккаунт удаляется', async () => {
		const { customer, order } = await activeDeal();
		await setKnownPassword(customer);
		await cancelDealReq(customer.accessToken, order.id);

		const res = await deleteAccountReq(customer.accessToken);

		expect(res.status).toBe(200);
	});

	it('удалённый заказчик: открытые заказы сняты, у партнёра он «Удалённый пользователь», история цела', async () => {
		const { customer, freelancer } = await completedDeal();
		await setKnownPassword(customer);
		await insertOrder(customer.id, { title: 'Открытый заказ' });

		const res = await deleteAccountReq(customer.accessToken);

		expect(res.status).toBe(200);
		const open = await prisma.order.findFirst({ where: { title: 'Открытый заказ' } });
		expect(open.status).toBe('CANCELLED');
		const visible = await listOrders(freelancer.accessToken);
		expect(visible.body.data.items.map((item) => item.title)).not.toContain('Открытый заказ');
		const assigned = await listAssigned(freelancer.accessToken);
		expect(assigned.body.data.items[0].customer.name).toBe('Удалённый пользователь');
		expect(await prisma.deal.count()).toBe(1);
		const chats = await conversationsOf(freelancer.accessToken);
		expect(chats.body.data.items[0].partner.name).toBe('Удалённый пользователь');
	});

	it('удалённый исполнитель: ожидающие отклики убраны, завершённая сделка осталась', async () => {
		const { customer, freelancer } = await completedDeal();
		await setKnownPassword(freelancer);
		const waiting = await insertOrder(customer.id, { title: 'Заказ с откликом' });
		await respondTo(freelancer.accessToken, waiting.id);

		const res = await deleteAccountReq(freelancer.accessToken);

		expect(res.status).toBe(200);
		expect(
			await prisma.orderResponse.count({
				where: { freelancerId: freelancer.id, status: 'PENDING' },
			}),
		).toBe(0);
		expect(await prisma.deal.count()).toBe(1);
		const detail = await getOrder(customer.accessToken, waiting.id);
		expect(detail.body.data.order.responses).toHaveLength(0);
	});
	it('удаление аккаунта исполнителя убирает картинки портфолио с диска', async () => {
		const freelancer = await createFreelancer();
		await setKnownPassword(freelancer);
		const created = await request(app)
			.post('/api/v1/portfolio')
			.set(authHeader(freelancer.accessToken))
			.field('title', 'Мой проект')
			.field('projectUrl', 'https://example.com/project')
			.attach('image', await makePng(), { filename: 'p.png', contentType: 'image/png' });
		expect(created.status).toBe(201);
		const filesBefore = (
			await readdir(uploadsDir, { recursive: true, withFileTypes: true })
		).filter((entry) => entry.isFile());

		const res = await deleteAccountReq(freelancer.accessToken);

		expect(filesBefore).toHaveLength(1);
		expect(res.status).toBe(200);
		expect(await prisma.portfolioItem.count()).toBe(0);
		const filesAfter = (await readdir(uploadsDir, { recursive: true, withFileTypes: true })).filter(
			(entry) => entry.isFile(),
		);
		expect(filesAfter).toHaveLength(0);
	});
});
const patchNotifySettings = (token, body) =>
	request(app).patch('/api/v1/settings/notifications').set(authHeader(token)).send(body);

describe('Настройки уведомлений действуют на колокольчик и значок сообщений', () => {
	it('«Статус сделок» выключен: уведомления скрыты, при включении возвращаются', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		const order = await insertOrder(customer.id, { title: 'Заказ с откликом', budget: 30000 });
		await respondTo(freelancer.accessToken, order.id); // заказчик получает уведомление об отклике

		await patchNotifySettings(customer.accessToken, { deals: false });
		const hidden = await notificationsOf(customer.accessToken);
		await patchNotifySettings(customer.accessToken, { deals: true });
		const shown = await notificationsOf(customer.accessToken);

		expect(hidden.body.data.items).toHaveLength(0);
		expect(shown.body.data.items).toHaveLength(1);
	});

	it('«Новые сообщения» выключено: значок в шапке не горит, в списке чатов непрочитанные видны', async () => {
		const { customer, freelancer, conversationId } = await startDeal();
		await sendTo(freelancer.accessToken, conversationId, 'Привет');
		await patchNotifySettings(customer.accessToken, { messages: false });

		const badge = await unreadOf(customer.accessToken);
		const list = await conversationsOf(customer.accessToken);

		expect(badge.body.data.count).toBe(0);
		expect(list.body.data.items[0].unread).toBe(1);
	});
});

const FREELANCERS = '/api/v1/freelancers';
const listFreelancers = (token, query = {}) =>
	request(app).get(FREELANCERS).set(authHeader(token)).query(query);
const putFreelancerFavorite = (token, id) =>
	request(app).put(`${FREELANCERS}/${id}/favorite`).set(authHeader(token));
const deleteFreelancerFavorite = (token, id) =>
	request(app).delete(`${FREELANCERS}/${id}/favorite`).set(authHeader(token));
const favoriteFreelancers = (token, query = {}) =>
	request(app).get(`${FREELANCERS}/favorites`).set(authHeader(token)).query(query);
const setProfile = (user, data) => prisma.profile.update({ where: { userId: user.id }, data });
const nameList = (res) => res.body.data.items.map((item) => item.name).sort();

describe('GET /freelancers: страница «Исполнители»', () => {
	it('только действующие исполнители: лучшие по рейтингу сверху, без оценок в конце', async () => {
		const customer = await createCustomer();
		const top = await createFreelancer('top@example.com');
		const middle = await createFreelancer('middle@example.com');
		const novice = await createFreelancer('novice@example.com');
		const blocked = await createFreelancer('blocked@example.com');
		await setProfile(top, { fullName: 'Топ Исполнитель', ratingAvg: 4.9, ratingCount: 10 });
		await setProfile(middle, { fullName: 'Средний Исполнитель', ratingAvg: 4.1, ratingCount: 3 });
		await setProfile(novice, { fullName: 'Новичок Без Оценок' });
		await setProfile(blocked, { fullName: 'Заблокированный', ratingAvg: 5, ratingCount: 99 });
		await prisma.user.update({ where: { id: blocked.id }, data: { isActive: false } });

		const res = await listFreelancers(customer.accessToken);

		expect(res.status).toBe(200);
		expect(res.body.data.total).toBe(3);
		expect(res.body.data.items.map((item) => item.name)).toEqual([
			'Топ Исполнитель',
			'Средний Исполнитель',
			'Новичок Без Оценок',
		]);
		expect(res.body.data.items[0]).toMatchObject({
			id: top.id,
			rating: 4.9,
			reviewsCount: 10,
			isFavorite: false,
		});
		expect(res.body.data.items[2].rating).toBeNull();
	});

	it('фильтры: опыт, сфера, рейтинг; поиск по словам в имени, регионе, опыте и сфере', async () => {
		const customer = await createCustomer();
		const anna = await createFreelancer('anna@example.com');
		const boris = await createFreelancer('boris@example.com');
		const vera = await createFreelancer('vera@example.com');
		await setProfile(anna, {
			fullName: 'Анна Смирнова',
			sphere: 'UX/UI-дизайн',
			experience: 'От 5 до 10 лет',
			region: 'Москва',
			ratingAvg: 4.9,
			ratingCount: 4,
			about: 'Рисую интерфейсы',
		});
		await setProfile(boris, {
			fullName: 'Борис Орлов',
			sphere: 'Backend разработка',
			experience: 'От 3 до 5 лет',
			region: 'Республика Татарстан',
			ratingAvg: 4.2,
			ratingCount: 2,
			about: 'Скидка 100% на старт',
		});
		await setProfile(vera, {
			fullName: 'Вера Лис',
			sphere: 'QA тестирование',
			experience: 'От 5 до 10 лет',
			region: 'Республика Татарстан',
		});
		const ask = (query) => listFreelancers(customer.accessToken, query);

		expect(nameList(await ask({ experience: 'От 5 до 10 лет' }))).toEqual([
			'Анна Смирнова',
			'Вера Лис',
		]);
		expect(nameList(await ask({ sphere: 'Backend разработка' }))).toEqual(['Борис Орлов']);
		expect(nameList(await ask({ minRating: 4.8 }))).toEqual(['Анна Смирнова']);
		expect(
			nameList(await ask({ experience: 'От 5 до 10 лет', sphere: 'QA тестирование' })),
		).toEqual(['Вера Лис']);

		// Ключевые слова: имя, сфера, регион, опыт, «о себе», регистр не важен
		expect(nameList(await ask({ search: 'BACKEND' }))).toEqual(['Борис Орлов']);
		expect(nameList(await ask({ search: 'интерфейсы' }))).toEqual(['Анна Смирнова']);
		expect(nameList(await ask({ search: 'москва' }))).toEqual(['Анна Смирнова']);
		expect(nameList(await ask({ search: 'татарстан' }))).toEqual(['Борис Орлов', 'Вера Лис']);
		expect(nameList(await ask({ search: '3 до 5' }))).toEqual(['Борис Орлов']);
		// Несколько слов: нужны все, но каждое может быть в своём поле
		expect(nameList(await ask({ search: 'татарстан тестирование' }))).toEqual(['Вера Лис']);
		// «%» это обычный символ, а не маска
		expect(nameList(await ask({ search: '%' }))).toEqual(['Борис Орлов']);
		// Поиск и фильтры работают вместе
		expect(nameList(await ask({ search: 'татарстан', experience: 'От 5 до 10 лет' }))).toEqual([
			'Вера Лис',
		]);
	});

	it('постраничный вывод и проверка параметров', async () => {
		const customer = await createCustomer();
		for (const email of ['a@example.com', 'b@example.com', 'c@example.com']) {
			await createFreelancer(email);
		}

		const first = await listFreelancers(customer.accessToken, { limit: 2, page: 1 });
		const second = await listFreelancers(customer.accessToken, { limit: 2, page: 2 });

		expect(first.body.data).toMatchObject({ total: 3, page: 1, pages: 2 });
		expect(first.body.data.items).toHaveLength(2);
		expect(second.body.data.items).toHaveLength(1);
		for (const query of [
			{ page: 0 },
			{ limit: 51 },
			{ minRating: 6 },
			{ sphere: 'Нарния' },
			{ experience: '3 года' },
		]) {
			const res = await listFreelancers(customer.accessToken, query);
			expect(res.status).toBe(400);
		}
	});

	it('исполнитель тоже видит список (сердечек у него нет), без токена: 401', async () => {
		const viewer = await createFreelancer('viewer@example.com');
		await createFreelancer('other@example.com');

		const res = await listFreelancers(viewer.accessToken);
		const anonymous = await request(app).get(FREELANCERS);

		expect(res.status).toBe(200);
		expect(res.body.data.items.every((item) => item.isFavorite === false)).toBe(true);
		expect(anonymous.status).toBe(401);
	});
		it('поиск по городу: «казань» находит исполнителя из Казани, «татарстан» тоже', async () => {
			const customer = await createCustomer();
			const anna = await createFreelancer('anna@example.com');
			const boris = await createFreelancer('boris@example.com');
			await setProfile(anna, { fullName: 'Анна Смирнова', region: 'Казань, Республика Татарстан' });
			await setProfile(boris, { fullName: 'Борис Орлов', region: 'Пермь, Пермский край' });
			const ask = (query) => listFreelancers(customer.accessToken, query);

			expect(nameList(await ask({ search: 'казань' }))).toEqual(['Анна Смирнова']);
			expect(nameList(await ask({ search: 'татарстан' }))).toEqual(['Анна Смирнова']);
			expect(nameList(await ask({ search: 'пермский край' }))).toEqual(['Борис Орлов']);
		});
});

describe('Избранные исполнители (заказчик)', () => {
	it('добавление: сердечко видно только у того, кто его поставил, повтор ничего не ломает', async () => {
		const customer = await createCustomer('first@example.com');
		const other = await createCustomer('second@example.com');
		const freelancer = await createFreelancer();

		const first = await putFreelancerFavorite(customer.accessToken, freelancer.id);
		const again = await putFreelancerFavorite(customer.accessToken, freelancer.id);
		const mine = await listFreelancers(customer.accessToken);
		const theirs = await listFreelancers(other.accessToken);

		expect(first.status).toBe(200);
		expect(again.status).toBe(200);
		expect(await prisma.favoriteFreelancer.count()).toBe(1);
		expect(mine.body.data.items[0].isFavorite).toBe(true);
		expect(theirs.body.data.items[0].isFavorite).toBe(false);
	});

	it('вкладка «Избранное»: последние добавленные сверху, постранично', async () => {
		const customer = await createCustomer();
		const first = await createFreelancer('first@example.com');
		const second = await createFreelancer('second@example.com');
		await setProfile(first, { fullName: 'Первый' });
		await setProfile(second, { fullName: 'Второй' });
		await putFreelancerFavorite(customer.accessToken, first.id);
		await putFreelancerFavorite(customer.accessToken, second.id);

		const all = await favoriteFreelancers(customer.accessToken);
		const paged = await favoriteFreelancers(customer.accessToken, { limit: 1, page: 2 });

		expect(all.body.data.items.map((item) => item.name)).toEqual(['Второй', 'Первый']);
		expect(all.body.data.items.every((item) => item.isFavorite)).toBe(true);
		expect(paged.body.data).toMatchObject({ total: 2, page: 2, pages: 2 });
		expect(paged.body.data.items.map((item) => item.name)).toEqual(['Первый']);
	});

	it('удаление из избранного, повторное удаление: 200', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		await putFreelancerFavorite(customer.accessToken, freelancer.id);

		const removed = await deleteFreelancerFavorite(customer.accessToken, freelancer.id);
		const again = await deleteFreelancerFavorite(customer.accessToken, freelancer.id);
		const list = await favoriteFreelancers(customer.accessToken);

		expect(removed.status).toBe(200);
		expect(again.status).toBe(200);
		expect(list.body.data.items).toHaveLength(0);
	});

	it('добавить можно только действующего исполнителя: заказчик, неизвестный, заблокированный: 404', async () => {
		const customer = await createCustomer();
		const anotherCustomer = await createCustomer('another@example.com');
		const blocked = await createFreelancer('blocked@example.com');
		await prisma.user.update({ where: { id: blocked.id }, data: { isActive: false } });

		for (const id of [anotherCustomer.id, 'no-such-user', blocked.id]) {
			const res = await putFreelancerFavorite(customer.accessToken, id);
			expect(res.status).toBe(404);
		}
		expect(await prisma.favoriteFreelancer.count()).toBe(0);
	});

	it('исполнитель избранным пользоваться не может: 403, без токена: 401', async () => {
		const freelancer = await createFreelancer();
		const other = await createFreelancer('other@example.com');

		const add = await putFreelancerFavorite(freelancer.accessToken, other.id);
		const list = await favoriteFreelancers(freelancer.accessToken);
		const anonymous = await request(app).put(`${FREELANCERS}/${other.id}/favorite`);

		expect(add.status).toBe(403);
		expect(list.status).toBe(403);
		expect(anonymous.status).toBe(401);
	});

	it('удалённый исполнитель пропадает из избранного, /favorites не принимается за id', async () => {
		const customer = await createCustomer();
		const freelancer = await createFreelancer();
		await putFreelancerFavorite(customer.accessToken, freelancer.id);
		await prisma.user.update({ where: { id: freelancer.id }, data: { isActive: false } });

		const res = await favoriteFreelancers(customer.accessToken);

		expect(res.status).toBe(200);
		expect(res.body.data.items).toHaveLength(0);
		expect(res.body.data.total).toBe(0);
	});
});
