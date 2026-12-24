import prisma from './prisma.js';

// Что скрывает выключенная настройка «Статус сделок»: отклики, выбор исполнителя, этапы, сделки, отзывы
export const DEAL_NOTIFICATION_TYPES = [
	'ORDER_RESPONSE',
	'RESPONSE_REJECTED',
	'EXECUTOR_SELECTED',
	'DEAL_STARTED',
	'STAGE_SUBMITTED',
	'STAGE_ACCEPTED',
	'STAGE_REVISION',
	'DEAL_COMPLETED',
	'DEAL_CANCELLED',
	'REVIEW_RECEIVED',
];

// Типы уведомлений, которые пользователь выключил (пустой список, если всё включено)
export const hiddenNotificationTypes = async (userId) => {
	const settings = await prisma.userSettings.findUnique({
		where: { userId },
		select: { notifyDeals: true },
	});
	return settings && !settings.notifyDeals ? DEAL_NOTIFICATION_TYPES : [];
};

// Горит ли значок непрочитанных сообщений в шапке
export const messagesBadgeEnabled = async (userId) => {
	const settings = await prisma.userSettings.findUnique({
		where: { userId },
		select: { notifyMessages: true },
	});
	return settings ? settings.notifyMessages : true;
};
