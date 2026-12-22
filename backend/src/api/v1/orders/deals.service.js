import prisma from '../../../lib/prisma.js';
import ApiError from '../../../utils/ApiError.js';
import { calcFee, freezeFunds, refundFunds, releaseFunds } from '../../../lib/payments.js';
import { discardFiles, storeFiles } from '../../../lib/attachments.js';
import { dealStagesSelect, toStageDto } from './dealDto.js';
import { getOrder } from './orders.service.js';

const dealSelect = {
	id: true,
	orderId: true,
	customerId: true,
	freelancerId: true,
	status: true,
	amount: true,
	frozenAmount: true,
	startedAt: true,
	stages: dealStagesSelect,
};

const toDealDto = ({ customerId, freelancerId, stages, ...deal }, userId) => ({
	...deal,
	stages: stages.map((stage) => toStageDto(stage, userId)),
});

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
	toDealDto(await findParticipantDeal(userId, orderId), userId);

// Сделка стороны: у исполнителя до резерва её «нет»
const findDealFor = async (where) => {
	const deal = await prisma.deal.findFirst({
		where,
		select: { id: true, status: true, order: { select: { title: true } } },
	});
	if (!deal || (where.freelancerId && deal.status === 'AWAITING_FUNDS')) {
		throw ApiError.notFound('Сделка не найдена');
	}
	return deal;
};

// «Замок» сделки: условное обновление блокирует строку до конца транзакции и проверяет статус.
// Все действия над одной сделкой идут по очереди, гонки («принять» и «прервать») невозможны.
// Возвращает свежие данные сделки уже под замком
const lockDeal = async (tx, dealId, statuses, message) => {
	const { count } = await tx.deal.updateMany({
		where: { id: dealId, status: { in: statuses } },
		data: { updatedAt: new Date() },
	});
	if (count === 0) throw ApiError.conflict(message);

	return tx.deal.findUnique({
		where: { id: dealId },
		select: {
			id: true,
			customerId: true,
			freelancerId: true,
			frozenAmount: true,
			order: { select: { title: true } },
			stages: {
				select: { id: true, position: true, title: true, amount: true, status: true },
				orderBy: { position: 'asc' },
			},
		},
	});
};

// Действовать можно только с текущим этапом: первым непринятым
const requireCurrentStage = (deal, position, statuses) => {
	const stage = deal.stages.find((item) => item.status !== 'ACCEPTED');
	if (!stage || stage.position !== position) {
		throw ApiError.conflict('Этот этап сейчас недоступен');
	}
	if (!statuses.includes(stage.status)) {
		throw ApiError.conflict('Этап в другом состоянии: действие невозможно');
	}
	return stage;
};

// Служебная карточка в чате (не считается непрочитанной)
const postSystemMessage = async (tx, { orderId, senderId, text }) => {
	const conversation = await tx.conversation.findUnique({
		where: { orderId },
		select: { id: true },
	});
	await tx.message.create({
		data: { conversationId: conversation.id, senderId, kind: 'SYSTEM', readAt: new Date(), text },
	});
	await tx.conversation.update({
		where: { id: conversation.id },
		data: { lastMessageAt: new Date(), customerHiddenAt: null, freelancerHiddenAt: null },
	});
};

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
	const deal = await findDealFor({ orderId, freelancerId });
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
		await postSystemMessage(tx, {
			orderId,
			senderId: freelancerId,
			text: 'Безопасная сделка запущена. Этап 1 в работе',
		});

		const { customerId } = await tx.deal.findUnique({
			where: { id: deal.id },
			select: { customerId: true },
		});
		await tx.notification.create({
			data: {
				userId: customerId,
				type: 'DEAL_STARTED',
				title: 'Исполнитель запустил безопасную сделку',
				body: deal.order.title,
				orderId,
			},
		});
	});

	return getDeal(freelancerId, orderId);
};

// Исполнитель сдаёт текущий этап: комментарий и файлы сохраняются в самом этапе
// и показываются в панели этапов. В чат уходит только короткая карточка
export const submitStage = async (freelancerId, orderId, position, { comment } = {}, files = []) => {
	const deal = await findDealFor({ orderId, freelancerId });
	const stored = await storeFiles(files);

	try {
		await prisma.$transaction(async (tx) => {
			const locked = await lockDeal(tx, deal.id, ['ACTIVE'], 'Сделка не запущена или уже закрыта');
			const stage = requireCurrentStage(locked, position, ['IN_PROGRESS', 'REVISION']);
			const conversation = await tx.conversation.findUnique({
				where: { orderId },
				select: { id: true },
			});

			await tx.stageSubmission.create({
				data: {
					stageId: stage.id,
					comment: comment || null,
					attachments: {
						create: stored.map((file) => ({
							...file,
							conversationId: conversation.id,
							uploaderId: freelancerId,
						})),
					},
				},
			});
			await tx.dealStage.update({ where: { id: stage.id }, data: { status: 'IN_REVIEW' } });
			await postSystemMessage(tx, {
				orderId,
				senderId: freelancerId,
				text: `Исполнитель сдал Этап ${stage.position}: ${stage.title}`,
			});
			await tx.notification.create({
				data: {
					userId: locked.customerId,
					type: 'STAGE_SUBMITTED',
					title: `Исполнитель сдал этап ${stage.position}`,
					body: locked.order.title,
					orderId,
				},
			});
		});
	} catch (error) {
		await discardFiles(stored);
		throw error;
	}

	return getDeal(freelancerId, orderId);
};

// Заказчик принимает этап: деньги за него (без комиссии платформы) переходят исполнителю.
// Последний принятый этап завершает сделку и заказ
export const acceptStage = async (customerId, orderId, position) => {
	const deal = await findDealFor({ orderId, customerId });

	await prisma.$transaction(async (tx) => {
		const locked = await lockDeal(tx, deal.id, ['ACTIVE'], 'Сделка не запущена или уже закрыта');
		const stage = requireCurrentStage(locked, position, ['IN_REVIEW']);

		const fee = calcFee(stage.amount);
		await tx.dealStage.update({
			where: { id: stage.id },
			data: { status: 'ACCEPTED', feeAmount: fee },
		});
		await releaseFunds(tx, {
			userId: locked.freelancerId,
			dealId: deal.id,
			amount: stage.amount - fee,
		});

		const frozenLeft = locked.frozenAmount - stage.amount;
		const next = locked.stages.find((item) => item.position === stage.position + 1);

		if (next) {
			await tx.deal.update({ where: { id: deal.id }, data: { frozenAmount: frozenLeft } });
			await tx.dealStage.update({ where: { id: next.id }, data: { status: 'IN_PROGRESS' } });
			await postSystemMessage(tx, {
				orderId,
				senderId: customerId,
				text: `Этап ${stage.position} принят. Деньги за этап переведены исполнителю. Этап ${next.position} в работе`,
			});
			await tx.notification.create({
				data: {
					userId: locked.freelancerId,
					type: 'STAGE_ACCEPTED',
					title: `Этап ${stage.position} принят, деньги переведены`,
					body: locked.order.title,
					orderId,
				},
			});
		} else {
			await tx.deal.update({
				where: { id: deal.id },
				data: { status: 'COMPLETED', frozenAmount: frozenLeft, completedAt: new Date() },
			});
			await tx.order.update({ where: { id: orderId }, data: { status: 'COMPLETED' } });
			await postSystemMessage(tx, {
				orderId,
				senderId: customerId,
				text: `Этап ${stage.position} принят. Все этапы выполнены, сделка завершена`,
			});
			await tx.notification.create({
				data: {
					userId: locked.freelancerId,
					type: 'DEAL_COMPLETED',
					title: 'Сделка завершена, деньги переведены',
					body: locked.order.title,
					orderId,
				},
			});
		}
	});

	return getDeal(customerId, orderId);
};

// Заказчик возвращает этап на доработку (комментарий обязателен)
export const requestRevision = async (customerId, orderId, position, { comment }) => {
	const deal = await findDealFor({ orderId, customerId });

	await prisma.$transaction(async (tx) => {
		const locked = await lockDeal(tx, deal.id, ['ACTIVE'], 'Сделка не запущена или уже закрыта');
		const stage = requireCurrentStage(locked, position, ['IN_REVIEW']);

		await tx.dealStage.update({ where: { id: stage.id }, data: { status: 'REVISION' } });
		await postSystemMessage(tx, {
			orderId,
			senderId: customerId,
			text: `Заказчик запросил доработку Этапа ${stage.position}\nКомментарий: ${comment}`,
		});
		await tx.notification.create({
			data: {
				userId: locked.freelancerId,
				type: 'STAGE_REVISION',
				title: `Этап ${stage.position} вернули на доработку`,
				body: locked.order.title,
				orderId,
			},
		});
	});

	return getDeal(customerId, orderId);
};

// Заказчик прерывает сделку (кнопки «Прервать сделку» и «Отклонить»): остаток резерва возвращается ему,
// заказ закрывается. Если этап сдан и ждёт проверки, нужна причина
export const cancelDeal = async (customerId, orderId, { comment } = {}) => {
	const deal = await findDealFor({ orderId, customerId });
	if (deal.status === 'AWAITING_FUNDS') {
		throw ApiError.conflict('Средства ещё не зарезервированы: отмените назначение исполнителя');
	}

	await prisma.$transaction(async (tx) => {
		const locked = await lockDeal(tx, deal.id, ['FUNDED', 'ACTIVE'], 'Сделка уже закрыта');
		if (!comment && locked.stages.some((stage) => stage.status === 'IN_REVIEW')) {
			throw ApiError.badRequest('Укажите причину, по которой вы отклоняете работу');
		}

		if (locked.frozenAmount > 0) {
			await refundFunds(tx, { userId: customerId, dealId: deal.id, amount: locked.frozenAmount });
		}
		await tx.deal.update({ where: { id: deal.id }, data: { status: 'CANCELLED', frozenAmount: 0 } });
		await tx.order.update({ where: { id: orderId }, data: { status: 'CANCELLED' } });
		await postSystemMessage(tx, {
			orderId,
			senderId: customerId,
			text: `Заказчик прервал сделку${
				comment ? `\nКомментарий: ${comment}` : ''
			}\nОставшиеся средства (${locked.frozenAmount} ₽) возвращены заказчику`,
		});
		await tx.notification.create({
			data: {
				userId: locked.freelancerId,
				type: 'DEAL_CANCELLED',
				title: 'Заказчик прервал сделку',
				body: locked.order.title,
				orderId,
			},
		});
	});

	return getDeal(customerId, orderId);
};

// Заказчик отменяет назначение, пока деньги не зарезервированы: заказ снова открыт,
// выбранный исполнитель возвращается в отклики. Исполнитель об этом не узнаёт: он и о выборе не знал
export const unassignExecutor = async (customerId, orderId) => {
	const deal = await findDealFor({ orderId, customerId });
	if (deal.status !== 'AWAITING_FUNDS') {
		throw ApiError.conflict('Назначение можно отменить только до резерва средств');
	}

	await prisma.$transaction(async (tx) => {
		const locked = await lockDeal(
			tx,
			deal.id,
			['AWAITING_FUNDS'],
			'Назначение уже нельзя отменить',
		);

		await tx.deal.delete({ where: { id: deal.id } });
		await tx.order.update({ where: { id: orderId }, data: { status: 'OPEN', executorId: null } });
		await tx.orderResponse.updateMany({
			where: { orderId, freelancerId: locked.freelancerId, status: 'SELECTED' },
			data: { status: 'PENDING' },
		});
	});

	return getOrder(orderId, { id: customerId });
};
