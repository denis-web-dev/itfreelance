import prisma from '../../../lib/prisma.js';
import ApiError from '../../../utils/ApiError.js';

// Служебные символы LIKE ищем как обычные
const escapeLike = (value) => value.replace(/[\\%_]/g, '\\$&');

// В список попадают только действующие исполнители (удалённые и заблокированные скрыты)
const activeFreelancer = { user: { role: 'FREELANCER', isActive: true } };

const profileSelect = {
	userId: true,
	fullName: true,
	avatarUrl: true,
	sphere: true,
	experience: true,
	region: true,
	ratingAvg: true,
	ratingCount: true,
};

const toDto = (profile, favoriteIds) => ({
	id: profile.userId,
	name: profile.fullName || 'Исполнитель',
	avatarUrl: profile.avatarUrl ?? null,
	sphere: profile.sphere ?? null,
	experience: profile.experience ?? null,
	region: profile.region ?? null,
	rating: profile.ratingAvg ?? null,
	reviewsCount: profile.ratingCount ?? 0,
	isFavorite: favoriteIds.has(profile.userId),
});

// Какие из этих исполнителей лежат в избранном у смотрящего (сердечко на карточке)
const favoriteIdsOf = async (viewerId, profiles) => {
	if (profiles.length === 0) return new Set();
	const rows = await prisma.favoriteFreelancer.findMany({
		where: {
			customerId: viewerId,
			freelancerId: { in: profiles.map((profile) => profile.userId) },
		},
		select: { freelancerId: true },
	});
	return new Set(rows.map((row) => row.freelancerId));
};

export const listFreelancers = async (
	viewerId,
	{ page, limit, experience, region, minRating, search },
) => {
	const where = { ...activeFreelancer };
	if (experience) where.experience = experience;
	if (region) where.region = region;
	if (minRating !== undefined) where.ratingAvg = { gte: minRating };
	if (search) {
		const contains = { contains: escapeLike(search), mode: 'insensitive' };
		where.OR = [{ fullName: contains }, { sphere: contains }, { about: contains }];
	}

	const [total, rows] = await Promise.all([
		prisma.profile.count({ where }),
		prisma.profile.findMany({
			where,
			// Сначала лучшие по рейтингу, исполнители без оценок в конце
			orderBy: [
				{ ratingAvg: { sort: 'desc', nulls: 'last' } },
				{ ratingCount: 'desc' },
				{ userId: 'asc' },
			],
			skip: (page - 1) * limit,
			take: limit,
			select: profileSelect,
		}),
	]);

	const favoriteIds = await favoriteIdsOf(viewerId, rows);
	return {
		items: rows.map((row) => toDto(row, favoriteIds)),
		total,
		page,
		pages: Math.ceil(total / limit),
	};
};

// Значения для выпадающих списков: какие опыт и регионы реально указаны у исполнителей
export const getFilterOptions = async () => {
	const distinct = async (field) => {
		const rows = await prisma.profile.findMany({
			where: { ...activeFreelancer, [field]: { not: null } },
			distinct: [field],
			select: { [field]: true },
			orderBy: { [field]: 'asc' },
		});
		return rows.map((row) => row[field]).filter(Boolean);
	};

	const [experience, region] = await Promise.all([distinct('experience'), distinct('region')]);
	return { experience, region };
};

export const addFavorite = async (customerId, freelancerId) => {
	const target = await prisma.user.findFirst({
		where: { id: freelancerId, role: 'FREELANCER', isActive: true },
		select: { id: true },
	});
	if (!target) throw ApiError.notFound('Исполнитель не найден');

	await prisma.favoriteFreelancer.upsert({
		where: { customerId_freelancerId: { customerId, freelancerId } },
		create: { customerId, freelancerId },
		update: {},
	});
};

// Удалить из избранного можно и то, чего там нет: результат один
export const removeFavorite = async (customerId, freelancerId) => {
	await prisma.favoriteFreelancer.deleteMany({ where: { customerId, freelancerId } });
};

export const listFavorites = async (customerId, { page, limit }) => {
	const where = { customerId, freelancer: { isActive: true, role: 'FREELANCER' } };

	const [total, rows] = await Promise.all([
		prisma.favoriteFreelancer.count({ where }),
		prisma.favoriteFreelancer.findMany({
			where,
			orderBy: [{ createdAt: 'desc' }, { freelancerId: 'asc' }],
			skip: (page - 1) * limit,
			take: limit,
			select: { freelancer: { select: { profile: { select: profileSelect } } } },
		}),
	]);

	const profiles = rows.map((row) => row.freelancer.profile).filter(Boolean);
	const favoriteIds = new Set(profiles.map((profile) => profile.userId));
	return {
		items: profiles.map((profile) => toDto(profile, favoriteIds)),
		total,
		page,
		pages: Math.ceil(total / limit),
	};
};
