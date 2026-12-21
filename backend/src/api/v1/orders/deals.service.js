import prisma from '../../../lib/prisma.js';
import ApiError from '../../../utils/ApiError.js';
import { freezeFunds } from '../../../lib/payments.js';

const dealSelect = {
	id: true,
	orderId: true,
	customerId: true,
	freelancerId: true,
	status: true,
	amount: true,
	frozenAmount: true,
	startedAt: true,
	stages: {
		select: { position: true, title: true, amount: true, status: true },
		orderBy: { position: 'asc' },
	},
};

const toDealDto = ({ customerId, freelancerId, ...deal }) => deal;

// Пока заказчик не зарезервировал средства, исполнитель о сделке не знает
const findParticipantDeal = async (userId, orderId) => {
	const deal = await prisma.deal.findFirst({
		where: { orderId, OR: [{ customerId: userId }, { freelancerId: userId }] },
		select: dealSelect,
	});
	if (!deal || (deal.freelancerId === userId && deal.status === 'AWAITING_FUNDS')) {
		throw ApiError.notFound('Сделка не найдена');
	}
	return deal;
};

export const getDeal = async (userId, orderId) =>
	toDealDto(await findParticipantDeal(userId, orderId));

// Заказчик резервирует средства: деньги списываются с баланса, открывается чат,
// исполнитель получает уведомление. Всё в одной транзакции
export const freezeDeal = async (customerId, orderId) => {
	const deal = await prisma.deal.findFirst({
		where: { orderId, customerId },
		select: {
			id: true,
			status: true,
			amount: true,
			freelancerId: true,
			order: { select: { title: true } },
		},
	});
	if (!deal) throw ApiError.notFound('Сделка не найдена');
	if (deal.status !== 'AWAITING_FUNDS') {
		throw ApiError.conflict('Средства по этой сделке уже зарезервированы');
	}

	await prisma.$transaction(async (tx) => {
		// Условие по статусу защищает от двойного нажатия: деньги спишутся один раз
		const { count } = await tx.deal.updateMany({
			where: { id: deal.id, status: 'AWAITING_FUNDS' },
			data: { status: 'FUNDED', frozenAmount: deal.amount },
		});
		if (count === 0) throw ApiError.conflict('Средства по этой сделке уже зарезервированы');

		await freezeFunds(tx, { userId: customerId, dealId: deal.id, amount: deal.amount });

		await tx.conversation.create({
			data: {
				orderId,
				customerId,
				freelancerId: deal.freelancerId,
				messages: {
					create: {
						senderId: customerId,
						kind: 'SYSTEM',
						readAt: new Date(), // служебное: не считается непрочитанным
						text: 'Средства зарезервированы. Исполнитель может запустить безопасную сделку',
					},
				},
			},
		});

		await tx.notification.create({
			data: {
				userId: deal.freelancerId,
				type: 'EXECUTOR_SELECTED',
				title: 'Вы выбраны исполнителем!',
				body: deal.order.title,
				orderId,
			},
		});
	});

	return getDeal(customerId, orderId);
};

// Исполнитель запускает сделку: первый этап в работе
export const startDeal = async (freelancerId, orderId) => {
	const deal = await prisma.deal.findFirst({
		where: { orderId, freelancerId },
		select: { id: true, status: true, customerId: true, order: { select: { title: true } } },
	});
	if (!deal || deal.status === 'AWAITING_FUNDS') throw ApiError.notFound('Сделка не найдена');
	if (deal.status !== 'FUNDED') throw ApiError.conflict('Сделка уже запущена');

	await prisma.$transaction(async (tx) => {
		const { count } = await tx.deal.updateMany({
			where: { id: deal.id, status: 'FUNDED' },
			data: { status: 'ACTIVE', startedAt: new Date() },
		});
		if (count === 0) throw ApiError.conflict('Сделка уже запущена');

		await tx.dealStage.updateMany({
			where: { dealId: deal.id, position: 1 },
			data: { status: 'IN_PROGRESS' },
		});

		const conversation = await tx.conversation.findUnique({
			where: { orderId },
			select: { id: true },
		});
		await tx.message.create({
			data: {
				conversationId: conversation.id,
				senderId: freelancerId,
				kind: 'SYSTEM',
				readAt: new Date(), // служебное: не считается непрочитанным
				text: 'Безопасная сделка запущена. Этап 1 в работе',
			},
		});
		await tx.conversation.update({
			where: { id: conversation.id },
			data: { lastMessageAt: new Date(), customerHiddenAt: null, freelancerHiddenAt: null },
		});

		await tx.notification.create({
			data: {
				userId: deal.customerId,
				type: 'DEAL_STARTED',
				title: 'Исполнитель запустил безопасную сделку',
				body: deal.order.title,
				orderId,
			},
		});
	});

	return getDeal(freelancerId, orderId);
};
