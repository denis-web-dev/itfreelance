import prisma from '../../../lib/prisma.js';
import ApiError from '../../../utils/ApiError.js';

const nameSelect = { select: { profile: { select: { fullName: true, companyName: true } } } };

const personName = (user) => user.profile?.companyName || user.profile?.fullName || 'Пользователь';

const toReview = (review) =>
	review ? { rating: review.rating, text: review.text, createdAt: review.createdAt } : null;

// Сделка со стороны участника: у исполнителя до резерва средств её «нет»
const findDeal = async (userId, orderId) => {
	const deal = await prisma.deal.findFirst({
		where: { orderId, OR: [{ customerId: userId }, { freelancerId: userId }] },
		select: {
			id: true,
			status: true,
			customerId: true,
			freelancerId: true,
			order: { select: { title: true } },
			customer: nameSelect,
			freelancer: nameSelect,
			reviews: { select: { authorId: true, rating: true, text: true, createdAt: true } },
		},
	});
	if (!deal || (deal.freelancerId === userId && deal.status === 'AWAITING_FUNDS')) {
		throw ApiError.notFound('Сделка не найдена');
	}
	return deal;
};

const toDealReviews = (deal, userId) => {
	const mine = deal.reviews.find((review) => review.authorId === userId);
	const theirs = deal.reviews.find((review) => review.authorId !== userId);
	const partner = userId === deal.customerId ? deal.freelancer : deal.customer;

	return {
		partnerName: personName(partner),
		canReview: deal.status === 'COMPLETED' && !mine,
		mine: toReview(mine),
		theirs: toReview(theirs),
	};
};

// Мой отзыв и отзыв собеседника по этой сделке
export const getDealReviews = async (userId, orderId) =>
	toDealReviews(await findDeal(userId, orderId), userId);

// Оставить отзыв: только по завершённой сделке, один раз. Рейтинг адресата пересчитывается
export const createReview = async (userId, orderId, { rating, text }) => {
	const deal = await findDeal(userId, orderId);
	if (deal.status !== 'COMPLETED') {
		throw ApiError.conflict('Отзыв можно оставить после завершения сделки');
	}
	const targetId = userId === deal.customerId ? deal.freelancerId : deal.customerId;

	try {
		await prisma.$transaction(async (tx) => {
			await tx.review.create({
				data: { dealId: deal.id, authorId: userId, targetId, rating, text: text || null },
			});

			// Сначала блокируем профиль адресата: параллельные отзывы пересчитываются по очереди,
			// и ни один не теряется. Среднее считаем заново по всем отзывам
			await tx.profile.update({
				where: { userId: targetId },
				data: { ratingCount: { increment: 1 } },
			});
			const stats = await tx.review.aggregate({
				where: { targetId },
				_avg: { rating: true },
				_count: { _all: true },
			});
			await tx.profile.update({
				where: { userId: targetId },
				data: {
					ratingAvg: Math.round(stats._avg.rating * 100) / 100,
					ratingCount: stats._count._all,
				},
			});

			await tx.notification.create({
				data: {
					userId: targetId,
					type: 'REVIEW_RECEIVED',
					title: 'Вам оставили отзыв',
					body: deal.order.title,
					orderId,
				},
			});
		});
	} catch (error) {
		if (error.code === 'P2002') throw ApiError.conflict('Вы уже оставили отзыв по этой сделке');
		throw error;
	}

	return getDealReviews(userId, orderId);
};

// Отзывы о пользователе для профиля: новые сверху
export const listUserReviews = async (targetId, { page, limit }) => {
	const user = await prisma.user.findFirst({
		where: { id: targetId, isActive: true },
		select: { id: true },
	});
	if (!user) throw ApiError.notFound('Пользователь не найден');

		const [profile, total, rows] = await Promise.all([
			prisma.profile.findUnique({ where: { userId: targetId }, select: { ratingAvg: true } }),
			prisma.review.count({ where: { targetId } }),
			prisma.review.findMany({
				where: { targetId },
				orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
				skip: (page - 1) * limit,
				take: limit,
				select: {
					id: true,
					rating: true,
					text: true,
					createdAt: true,
					author: {
						select: {
							id: true,
							profile: { select: { fullName: true, companyName: true, avatarUrl: true } },
						},
					},
					deal: { select: { order: { select: { title: true } } } },
				},
			}),
		]);

		return {
			average: profile?.ratingAvg ?? null,
			items: rows.map((row) => ({
				id: row.id,
				rating: row.rating,
				text: row.text,
				createdAt: row.createdAt,
				orderTitle: row.deal.order.title,
				author: {
					id: row.author.id,
					name: personName(row.author),
					avatarUrl: row.author.profile?.avatarUrl ?? null,
				},
			})),
			total,
			page,
			pages: Math.ceil(total / limit),
		};

	return {
		items: rows.map((row) => ({
			id: row.id,
			rating: row.rating,
			text: row.text,
			createdAt: row.createdAt,
			orderTitle: row.deal.order.title,
			author: {
				id: row.author.id,
				name: personName(row.author),
				avatarUrl: row.author.profile?.avatarUrl ?? null,
			},
		})),
		total,
		page,
		pages: Math.ceil(total / limit),
	};
};
