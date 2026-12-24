import { randomBytes } from 'node:crypto';
import prisma from '../../../lib/prisma.js';
import ApiError from '../../../utils/ApiError.js';
import { comparePassword, hashPassword } from '../../../utils/hash.js';
import { generateAccessToken, generateRefreshToken } from '../../../config/jwt.config.js';
import { deleteAvatar } from '../avatars/avatars.service.js';
import { deleteImage } from '../../../lib/storage.js';

const DEFAULT_NOTIFICATIONS = { messages: true, orders: false, deals: true };

const toNotifications = (row) =>
	row
		? { messages: row.notifyMessages, orders: row.notifyOrders, deals: row.notifyDeals }
		: DEFAULT_NOTIFICATIONS;

export const getSettings = async (userId) => {
	const [user, settings] = await Promise.all([
		prisma.user.findUnique({ where: { id: userId }, select: { passwordChangedAt: true } }),
		prisma.userSettings.findUnique({ where: { userId } }),
	]);
	return {
		notifications: toNotifications(settings),
		passwordChangedAt: user?.passwordChangedAt ?? null,
	};
};

// Меняем только то, что передали
export const updateNotifications = async (userId, patch) => {
	const data = {};
	if (patch.messages !== undefined) data.notifyMessages = patch.messages;
	if (patch.orders !== undefined) data.notifyOrders = patch.orders;
	if (patch.deals !== undefined) data.notifyDeals = patch.deals;

	const row = await prisma.userSettings.upsert({
		where: { userId },
		create: { userId, ...data },
		update: data,
	});
	return toNotifications(row);
};

// Смена пароля: нужен текущий пароль. Остальные сессии закрываются, текущей выдаются новые ключи
export const changePassword = async (userId, { currentPassword, newPassword }) => {
	const user = await prisma.user.findUnique({
		where: { id: userId },
		select: { passwordHash: true, role: true },
	});
	if (!user || !(await comparePassword(currentPassword, user.passwordHash))) {
		throw ApiError.badRequest('Неверный текущий пароль');
	}

	const passwordHash = await hashPassword(newPassword);
	const payload = { userId, role: user.role };
	const accessToken = generateAccessToken(payload);
	const refreshToken = generateRefreshToken(payload);
	const expiresAt = new Date();
	expiresAt.setDate(expiresAt.getDate() + 7);

	await prisma.$transaction([
		prisma.user.update({
			where: { id: userId },
			data: { passwordHash, passwordChangedAt: new Date() },
		}),
		prisma.refreshToken.deleteMany({ where: { userId } }),
		prisma.passwordResetToken.deleteMany({ where: { userId } }),
		prisma.refreshToken.create({ data: { token: refreshToken, userId, expiresAt } }),
	]);

	return { accessToken, refreshToken };
};

// Что остаётся от профиля после удаления аккаунта
const ANONYMOUS_PROFILE = {
	fullName: 'Удалённый пользователь',
	companyName: null,
	about: null,
	region: null,
	phone: null,
	sphere: null,
	site: null,
	telegram: null,
	vk: null,
	experience: null,
	rate: null,
	marketYears: null,
	skills: [],
	tools: [],
	avatarUrl: null,
};

// Удаление аккаунта = обезличивание: сделки, отзывы и переписка партнёров сохраняются,
// но человек в них становится «Удалённым пользователем», вход блокируется, почта освобождается
export const deleteAccount = async (userId, { password }) => {
	const user = await prisma.user.findUnique({
		where: { id: userId },
		select: { passwordHash: true },
	});
	if (!user || !(await comparePassword(password, user.passwordHash))) {
		throw ApiError.badRequest('Неверный пароль');
	}

	const activeDeals = await prisma.deal.count({
		where: {
			OR: [{ customerId: userId }, { freelancerId: userId }],
			status: { in: ['AWAITING_FUNDS', 'FUNDED', 'ACTIVE'] },
		},
	});
	if (activeDeals > 0) {
		throw ApiError.conflict(
			'Есть незавершённые сделки: завершите или прервите их, потом удаляйте аккаунт',
		);
	}

	// Файл аватарки удаляется с диска; если его не было, ничего страшного
	await deleteAvatar(userId).catch(() => {});

	// Записи портфолио удалятся вместе с аккаунтом, а картинки на диске убираем отдельно
	const portfolio = await prisma.portfolioItem.findMany({
		where: { userId },
		select: { imageKey: true },
	});

	const lockedPasswordHash = await hashPassword(randomBytes(32).toString('hex'));
	await prisma.$transaction([
		// Свои открытые заказы снимаются с публикации, ожидающие отклики убираются
		prisma.order.updateMany({
			where: { customerId: userId, status: 'OPEN' },
			data: { status: 'CANCELLED' },
		}),
		prisma.orderResponse.deleteMany({ where: { freelancerId: userId, status: 'PENDING' } }),
		prisma.favoriteOrder.deleteMany({ where: { userId } }),
		prisma.favoriteFreelancer.deleteMany({
			where: { OR: [{ customerId: userId }, { freelancerId: userId }] },
		}),
		prisma.notification.deleteMany({ where: { userId } }),
		prisma.portfolioItem.deleteMany({ where: { userId } }),
		prisma.refreshToken.deleteMany({ where: { userId } }),
		prisma.passwordResetToken.deleteMany({ where: { userId } }),
		prisma.userSettings.deleteMany({ where: { userId } }),
		prisma.profile.updateMany({ where: { userId }, data: ANONYMOUS_PROFILE }),
		prisma.user.update({
			where: { id: userId },
			data: {
				isActive: false,
				deletedAt: new Date(),
				email: `deleted-${userId}@deleted.invalid`,
				passwordHash: lockedPasswordHash,
			},
		}),
	]);
	await Promise.all(portfolio.map((item) => deleteImage(item.imageKey)));
};
