import prisma from '../../../lib/prisma.js';
import ApiError from '../../../utils/ApiError.js';
import { toolKey, toolKeys } from '../../../utils/toolKey.js';

const customerSelect = {
	select: {
		id: true,
		profile: {
			select: {
				fullName: true,
				companyName: true,
				ratingAvg: true,
				ratingCount: true,
				avatarUrl: true,
				sphere: true,
				marketYears: true,
			},
		},
	},
};

// userId нужен, чтобы подтянуть только СВОИ сердечки, а не чужие
const orderSelectFor = (userId) => ({
	id: true,
	title: true,
	description: true,
	budget: true,
	tools: true,
	status: true,
	executorId: true,
	deadline: true,
	createdAt: true,
	updatedAt: true,
	customer: customerSelect,
	favorites: { where: { userId }, select: { userId: true } },
	deal: {
		select: {
			status: true,
			customerId: true,
			freelancerId: true,
			reviews: { select: { authorId: true } },
			stages: { select: { position: true, status: true }, orderBy: { position: 'asc' } },
		},
	},
});

// В списке полное описание не отдаём: оно длинное и в карточке не нужно
const listSelectFor = (userId) => ({ ...orderSelectFor(userId), description: false });

const stagesSelect = {
	select: { position: true, title: true, budget: true },
	orderBy: { position: 'asc' },
};

// Этапы нужны только в карточке заказа, в списке их нет
const detailSelectFor = (userId) => ({ ...orderSelectFor(userId), stages: stagesSelect });

const EDITABLE_FIELDS = ['title', 'description', 'budget', 'tools'];

const pick = (source, keys) =>
	Object.fromEntries(
		keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]),
	);

// Кратко о сделке для карточек и статусов: общий статус, текущий этап и кто оставил отзыв
const toDealSummary = (deal) => {
	if (!deal) return null;
	const current = deal.stages.find((stage) => stage.status !== 'ACCEPTED') ?? null;
	return {
		status: deal.status,
		stagesTotal: deal.stages.length,
		currentStage: current ? { position: current.position, status: current.status } : null,
		reviewed: {
			byCustomer: deal.reviews.some((review) => review.authorId === deal.customerId),
			byFreelancer: deal.reviews.some((review) => review.authorId === deal.freelancerId),
		},
	};
};

const toDto = ({ customer, favorites, deadline, _count, executor, deal, ...order }) => ({
	...order,
	deadline: deadline ? deadline.toISOString().slice(0, 10) : null,
	isFavorite: (favorites?.length ?? 0) > 0,
	deal: toDealSummary(deal),
	// Сколько откликов ждут решения: есть только в списке «мои заказы»
	...(_count ? { responsesCount: _count.responses } : {}),
	// Выбранный исполнитель: есть только в списке «мои заказы» (null, пока не выбран)
	...(executor !== undefined
		? {
				executor: executor
					? {
							id: executor.id,
							name: executor.profile?.fullName || 'Исполнитель',
							avatarUrl: executor.profile?.avatarUrl ?? null,
						}
					: null,
			}
		: {}),
	customer: {
		id: customer.id,
		name: customer.profile?.companyName || customer.profile?.fullName || 'Заказчик',
		rating: customer.profile?.ratingAvg ?? null,
		reviewsCount: customer.profile?.ratingCount ?? 0,
		avatarUrl: customer.profile?.avatarUrl ?? null,
		sphere: customer.profile?.sphere ?? null,
		marketYears: customer.profile?.marketYears ?? null,
	},
});

// Сделку и исполнителя видят только заказчик и исполнитель (после резерва средств)
const hidePrivate = (dto, viewerId) => {
	if (dto.customer.id === viewerId) return dto;
	if (dto.executorId === viewerId && dto.deal?.status !== 'AWAITING_FUNDS') return dto;
	const hidden = dto.executorId === viewerId; // выбран, но ещё не должен об этом знать
	return { ...dto, executorId: null, deal: null, status: hidden ? 'OPEN' : dto.status };
};

// Находит заказ и проверяет, что он принадлежит пользователю
const findOwnedOrder = async (orderId, userId) => {
	const order = await prisma.order.findUnique({
		where: { id: orderId },
		select: { id: true, customerId: true, title: true, status: true },
	});
	if (!order) throw ApiError.notFound('Заказ не найден');
	if (order.customerId !== userId) throw ApiError.forbidden('Можно менять только свои заказы');
	return order;
};

export const createOrder = async (customerId, input) => {
	const order = await prisma.order.create({
		data: {
			customerId,
			title: input.title,
			description: input.description ?? null,
			// С этапами бюджет всегда равен сумме этапов; без этапов он необязателен
			budget: input.stages ? sumBudgets(input.stages) : (input.budget ?? null),
			tools: input.tools ?? [],
			toolsSearch: toolsToSearchText(input.tools),
			toolsKeys: toolKeys(input.tools),
			deadline: input.deadline ? new Date(input.deadline) : null,
			stages: input.stages
				? {
						create: input.stages.map((item, index) => ({
							position: index + 1,
							title: item.title,
							budget: item.budget,
						})),
					}
				: undefined,
		},
		select: detailSelectFor(customerId),
	});
	return toDto(order);
};

// Экранируем служебные символы LIKE, чтобы % и _ искались как обычные символы
const escapeLike = (value) => value.replace(/[\\%_]/g, '\\$&');

// Строка ключей для поиска: «react node vue»
const toolsToSearchText = (tools = []) => toolKeys(tools).join(' ');

const sumBudgets = (items) => items.reduce((sum, item) => sum + item.budget, 0);

export const listOrders = async (
	userId,
	{ budgetMin, budgetMax, minRating, tools, search, page, limit },
) => {
	const where = { status: 'OPEN' };

	if (budgetMin !== undefined || budgetMax !== undefined) {
		where.budget = { gte: budgetMin, lte: budgetMax };
	}
	// Исполнителю не показываем заказы, где его отклик отклонили: они только во вкладке «Отклонённые»
	where.NOT = { responses: { some: { freelancerId: userId, status: 'REJECTED' } } };
	if (tools?.length) {
		// По ключам: «NodeJs» находится по фильтру «Node.js». Старое точное совпадение оставлено
		// на случай заказов без ключей
		where.AND = [
			{ OR: [{ toolsKeys: { hasSome: toolKeys(tools) } }, { tools: { hasSome: tools } }] },
		];
	}
	if (search) {
		const pattern = escapeLike(search);
		const searchKey = toolKey(search);
		where.OR = [
			{ title: { contains: pattern, mode: 'insensitive' } },
			{ description: { contains: pattern, mode: 'insensitive' } },
			...(searchKey ? [{ toolsSearch: { contains: escapeLike(searchKey) } }] : []),
		];
	}
	if (minRating !== undefined) {
		where.customer = { profile: { ratingAvg: { gte: minRating } } };
	}

	const [total, items] = await prisma.$transaction([
		prisma.order.count({ where }),
		prisma.order.findMany({
			where,
			// id во второй сортировке даёт стабильный порядок при одинаковом времени
			orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
			skip: (page - 1) * limit,
			take: limit,
			select: listSelectFor(userId),
		}),
	]);

	return { items: items.map(toDto), total, page, limit, pages: Math.ceil(total / limit) };
};

// Вкладка «Избранное»: мои сердечки, самые свежие сверху.
// Показываем только открытые заказы: чужой отменённый заказ видеть нельзя
export const listFavoriteOrders = async (userId, { page, limit }) => {
	const where = {
		userId,
		order: {
			status: 'OPEN',
			NOT: { responses: { some: { freelancerId: userId, status: 'REJECTED' } } },
		},
	};

	const [total, rows] = await prisma.$transaction([
		prisma.favoriteOrder.count({ where }),
		prisma.favoriteOrder.findMany({
			where,
			orderBy: [{ createdAt: 'desc' }, { orderId: 'desc' }],
			skip: (page - 1) * limit,
			take: limit,
			select: { order: { select: listSelectFor(userId) } },
		}),
	]);

	return {
		items: rows.map((row) => toDto(row.order)),
		total,
		page,
		limit,
		pages: Math.ceil(total / limit),
	};
};

// Мои заказы заказчика: любые статусы, самые свежие сверху
export const listMyOrders = async (userId, { status, page, limit }) => {
	const where = { customerId: userId };
	if (status?.length) where.status = { in: status };

	const [total, items] = await prisma.$transaction([
		prisma.order.count({ where }),
		prisma.order.findMany({
			where,
			orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
			skip: (page - 1) * limit,
			take: limit,
			select: {
				...listSelectFor(userId),
				// Только отклики, ждущие решения: по ним в карточке появляется «Выбрать исполнителя»
				executor: {
					select: { id: true, profile: { select: { fullName: true, avatarUrl: true } } },
				},
				_count: { select: { responses: { where: { status: 'PENDING' } } } },
			},
		}),
	]);

	return { items: items.map(toDto), total, page, limit, pages: Math.ceil(total / limit) };
};

const personSelect = {
	id: true,
	profile: {
		select: {
			fullName: true,
			avatarUrl: true,
			sphere: true,
			experience: true,
			ratingAvg: true,
			ratingCount: true,
		},
	},
};

const toPerson = ({ id, profile }) => ({
	id,
	name: profile?.fullName || 'Без имени',
	avatarUrl: profile?.avatarUrl ?? null,
	sphere: profile?.sphere ?? null,
	experience: profile?.experience ?? null,
	rating: profile?.ratingAvg ?? null,
	reviewsCount: profile?.ratingCount ?? 0,
});

// Только для автора: статистика и откликнувшиеся (отклонённые из списка уходят)
const loadOwnerExtras = async (orderId) => {
	const [responses, views, favorites] = await Promise.all([
		prisma.orderResponse.findMany({
			where: { orderId, status: { in: ['PENDING', 'SELECTED'] } },
			orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
			select: {
				id: true,
				status: true,
				createdAt: true,
				freelancer: { select: personSelect },
			},
		}),
		prisma.orderView.count({ where: { orderId } }),
		prisma.favoriteOrder.count({ where: { orderId } }),
	]);

	return {
		stats: { responses: responses.length, views, favorites },
		responses: responses.map(({ freelancer, ...response }) => ({
			...response,
			freelancer: toPerson(freelancer),
		})),
	};
};

export const getOrder = async (orderId, viewer) => {
	const order = await prisma.order.findUnique({
		where: { id: orderId },
		select: detailSelectFor(viewer.id),
	});
	if (!order) throw ApiError.notFound('Заказ не найден');

	const isOwner = order.customer.id === viewer.id;
	// Отклик исполнителя: по нему же решаем, можно ли показать не открытый заказ
	const myResponse =
		!isOwner && viewer.role === 'FREELANCER'
			? await prisma.orderResponse.findUnique({
					where: { orderId_freelancerId: { orderId, freelancerId: viewer.id } },
					select: { id: true, status: true },
				})
			: null;

	// Не открытый заказ видят автор, выбранный исполнитель и те, кто откликался
	const canSee =
		order.status === 'OPEN' || isOwner || order.executorId === viewer.id || myResponse !== null;
	if (!canSee) throw ApiError.notFound('Заказ не найден');

	const dto = hidePrivate(toDto(order), viewer.id);

	if (isOwner) {
		Object.assign(dto, await loadOwnerExtras(orderId));
	} else if (viewer.role === 'FREELANCER') {
		const notFunded = order.deal?.status === 'AWAITING_FUNDS' && myResponse?.status === 'SELECTED';
		dto.myResponse = notFunded ? { ...myResponse, status: 'PENDING' } : myResponse;
	}

	return dto;
};

// Открытие страницы заказа. Просмотр считаем один раз на исполнителя; автор не в счёт
export const viewOrder = async (orderId, viewer) => {
	const order = await getOrder(orderId, viewer);
	if (viewer.role === 'FREELANCER') {
		await prisma.orderView.createMany({
			data: [{ orderId, userId: viewer.id }],
			skipDuplicates: true,
		});
	}
	return order;
};

export const updateOrder = async (userId, orderId, input) => {
	await findOwnedOrder(orderId, userId);

	const data = pick(input, EDITABLE_FIELDS);
	// Инструменты изменились, значит, обновляем и строку для поиска
	if (data.tools) {
		data.toolsSearch = toolsToSearchText(data.tools);
		data.toolsKeys = toolKeys(data.tools);
	}
	// null очищает дедлайн
	if (input.deadline !== undefined) {
		data.deadline = input.deadline ? new Date(input.deadline) : null;
	}

	// Массив заменяет этапы, null убирает их
	const changesStages = input.stages !== undefined;
	// С этапами бюджет заказа всегда равен сумме этапов
	if (input.stages) data.budget = sumBudgets(input.stages);

	// Всё в одной транзакции: либо изменилось и заказ, и этапы, либо ничего
	await prisma.$transaction(async (tx) => {
		// Бюджет заказа с этапами меняется только через этапы
		if (input.budget !== undefined && !changesStages) {
			const stagesCount = await tx.orderStage.count({ where: { orderId } });
			if (stagesCount > 0) {
				throw ApiError.badRequest('У заказа есть этапы: бюджет меняется через их сумму');
			}
		}

		if (changesStages) {
			await tx.orderStage.deleteMany({ where: { orderId } });
			if (input.stages) {
				await tx.orderStage.createMany({
					data: input.stages.map((item, index) => ({
						orderId,
						position: index + 1,
						title: item.title,
						budget: item.budget,
					})),
				});
			}
		}

		const { count } = await tx.order.updateMany({
			where: { id: orderId, customerId: userId, status: 'OPEN' },
			data,
		});
		if (count === 0) throw ApiError.conflict('Заказ нельзя изменить в текущем статусе');
	});

	return getOrder(orderId, { id: userId });
};

export const cancelOrder = async (userId, orderId) => {
	await findOwnedOrder(orderId, userId);

	const { count } = await prisma.order.updateMany({
		where: { id: orderId, customerId: userId, status: 'OPEN' },
		data: { status: 'CANCELLED' },
	});
	if (count === 0) throw ApiError.conflict('Заказ нельзя отменить в текущем статусе');

	return getOrder(orderId, { id: userId });
};

// Отклик исполнителя на открытый заказ
export const respondToOrder = async (freelancerId, orderId) => {
	const order = await prisma.order.findUnique({
		where: { id: orderId },
		select: { id: true, title: true, status: true, customerId: true },
	});
	// Не открытый заказ для исполнителя «не существует»
	if (!order || order.status !== 'OPEN') throw ApiError.notFound('Заказ не найден');

	try {
		// Отклик и уведомление заказчику создаются вместе: либо оба, либо ничего
		await prisma.$transaction([
			prisma.orderResponse.create({ data: { orderId, freelancerId } }),
			prisma.notification.create({
				data: {
					userId: order.customerId,
					type: 'ORDER_RESPONSE',
					title: 'Новый отклик на заказ',
					body: order.title,
					orderId,
				},
			}),
		]);
	} catch (error) {
		// Уникальное ограничение: повторный отклик (в том числе после отклонения) невозможен
		if (error.code === 'P2002') throw ApiError.conflict('Вы уже откликнулись на этот заказ');
		throw error;
	}

	return getOrder(orderId, { id: freelancerId, role: 'FREELANCER' });
};

// Заказчик выбирает исполнителя: заказ уходит в работу, создаётся сделка в ожидании средств,
// остальные отклики отклоняются. Чат и «Вы выбраны» появятся, когда заказчик зарезервирует деньги
export const selectResponse = async (customerId, orderId, responseId) => {
	const order = await findOwnedOrder(orderId, customerId);

	await prisma.$transaction(async (tx) => {
		// Отклик ищем среди откликов именно этого заказа: чужой id не подойдёт
		const response = await tx.orderResponse.findFirst({
			where: { id: responseId, orderId },
			select: { id: true, status: true, freelancerId: true },
		});
		if (!response) throw ApiError.notFound('Отклик не найден');
		if (response.status === 'REJECTED') throw ApiError.conflict('Этот отклик уже отклонён');

		// Сначала блокируем строку заказа и только потом читаем бюджет: иначе он может измениться между ними
		const { count } = await tx.order.updateMany({
			where: { id: orderId, customerId, status: 'OPEN' },
			data: { status: 'IN_PROGRESS', executorId: response.freelancerId },
		});
		if (count === 0) {
			throw ApiError.conflict('Исполнителя можно выбрать только у открытого заказа');
		}

		// Для безопасной сделки нужна сумма: бюджет заказа (у заказа с этапами это сумма этапов)
		const details = await tx.order.findUnique({
			where: { id: orderId },
			select: {
				budget: true,
				stages: {
					select: { position: true, title: true, budget: true },
					orderBy: { position: 'asc' },
				},
			},
		});
		if (details.budget == null) {
			throw ApiError.conflict('Укажите бюджет заказа, чтобы назначить исполнителя');
		}

		await tx.orderResponse.update({ where: { id: responseId }, data: { status: 'SELECTED' } });

		// Остальные отклики отклоняются, и каждый такой исполнитель получает уведомление
		const others = await tx.orderResponse.findMany({
			where: { orderId, id: { not: responseId }, status: 'PENDING' },
			select: { id: true, freelancerId: true },
		});
		if (others.length > 0) {
			await tx.orderResponse.updateMany({
				where: { id: { in: others.map((item) => item.id) } },
				data: { status: 'REJECTED' },
			});
			await tx.notification.createMany({
				data: others.map((item) => ({
					userId: item.freelancerId,
					type: 'RESPONSE_REJECTED',
					title: 'Ваш отклик отклонён',
					body: order.title,
					orderId,
				})),
			});
		}

		// Этапы сделки берём из заказа, а без этапов один этап «Проект» на весь бюджет
		const stages =
			details.stages.length > 0
				? details.stages.map((item) => ({
						position: item.position,
						title: item.title,
						amount: item.budget,
					}))
				: [{ position: 1, title: 'Проект', amount: details.budget }];

		await tx.deal.create({
			data: {
				orderId,
				customerId,
				freelancerId: response.freelancerId,
				amount: details.budget,
				stages: { create: stages },
			},
		});
	});

	return getOrder(orderId, { id: customerId });
};

// Заказчик отклоняет отклик (крестик)
export const rejectResponse = async (customerId, orderId, responseId) => {
	const order = await findOwnedOrder(orderId, customerId);

	// Отклик ищем среди откликов именно этого заказа: чужой id не подойдёт
	const response = await prisma.orderResponse.findFirst({
		where: { id: responseId, orderId },
		select: { status: true, freelancerId: true },
	});
	if (!response) throw ApiError.notFound('Отклик не найден');
	if (response.status !== 'PENDING') throw ApiError.conflict('Этот отклик уже обработан');

	await prisma.$transaction(async (tx) => {
		// Условие status в запросе защищает от гонки: двойное нажатие не создаст два уведомления
		const { count } = await tx.orderResponse.updateMany({
			where: { id: responseId, orderId, status: 'PENDING' },
			data: { status: 'REJECTED' },
		});
		if (count === 0) throw ApiError.conflict('Этот отклик уже обработан');

		await tx.notification.create({
			data: {
				userId: response.freelancerId,
				type: 'RESPONSE_REJECTED',
				title: 'Ваш отклик отклонён',
				body: order.title,
				orderId,
			},
		});
	});

	return getOrder(orderId, { id: customerId });
};

// Полное удаление. Заказ в работе или завершённый удалять нельзя: к нему привяжутся
// сообщения, оплата и отзывы. Этапы, отклики, избранное и уведомления удаляются вместе с ним
export const deleteOrder = async (userId, orderId) => {
	await findOwnedOrder(orderId, userId);
	// Заказ со сделкой (даже прерванной) хранит историю денег и переписки: удалять его нельзя
	const dealsCount = await prisma.deal.count({ where: { orderId } });
	if (dealsCount > 0) throw ApiError.conflict('Заказ со сделкой удалить нельзя');

	const { count } = await prisma.order.deleteMany({
		where: { id: orderId, customerId: userId, status: { in: ['OPEN', 'CANCELLED'] } },
	});
	if (count === 0) throw ApiError.conflict('Заказ в работе или завершённый удалить нельзя');
};

const findOrdersPage = async (where, userId, { page, limit }) => {
	const [total, items] = await prisma.$transaction([
		prisma.order.count({ where }),
		prisma.order.findMany({
			where,
			orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
			skip: (page - 1) * limit,
			take: limit,
			select: listSelectFor(userId),
		}),
	]);
	return {
		items: items.map((item) => hidePrivate(toDto(item), userId)),
		total,
		page,
		limit,
		pages: Math.ceil(total / limit),
	};
};

// «Сделки» исполнителя: заказы, где выбрали меня и заказчик уже зарезервировал средства
export const listAssignedOrders = async (freelancerId, { status, page, limit }) => {
	const where = {
		executorId: freelancerId,
		// Пока средства не зарезервированы, исполнитель о выборе не знает
		NOT: { deal: { is: { status: 'AWAITING_FUNDS' } } },
	};
	if (status?.length) where.status = { in: status };
	return findOrdersPage(where, freelancerId, { page, limit });
};

// «Отклонённые» исполнителя: заказы, где мой отклик отклонили
export const listRejectedOrders = async (freelancerId, { page, limit }) => {
	const where = { responses: { some: { freelancerId, status: 'REJECTED' } } };
	return findOrdersPage(where, freelancerId, { page, limit });
};
