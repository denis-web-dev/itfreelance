import { createHash, randomBytes } from 'node:crypto';
import prisma from '../../../lib/prisma.js';
import ApiError from '../../../utils/ApiError.js';
import { hashPassword } from '../../../utils/hash.js';
import { sendPasswordResetEmail } from '../../../lib/mailer.js';

const TOKEN_TTL_MS = 60 * 60 * 1000; // ссылка живёт час

const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const frontendUrl = () => (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');

export const requestPasswordReset = async (email) => {
	const user = await prisma.user.findUnique({
		where: { email },
		select: { id: true, email: true, isActive: true },
	});
	// Ответ клиенту всегда одинаковый: по нему нельзя узнать, зарегистрирован ли адрес
	if (!user || !user.isActive) return;

	const token = randomBytes(32).toString('base64url');
	await prisma.$transaction([
		// Прежние ссылки перестают работать
		prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
		prisma.passwordResetToken.create({
			data: {
				userId: user.id,
				tokenHash: sha256(token),
				expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
			},
		}),
	]);

	try {
		await sendPasswordResetEmail({
			to: user.email,
			link: `${frontendUrl()}/reset-password?token=${token}`,
		});
	} catch (error) {
		// Сбой почты не должен выдавать, что адрес существует
		console.error('Не удалось отправить письмо для сброса пароля:', error.message);
	}
};

export const resetPassword = async ({ token, password }) => {
	const record = await prisma.passwordResetToken.findUnique({
		where: { tokenHash: sha256(token) },
		select: {
			id: true,
			userId: true,
			expiresAt: true,
			usedAt: true,
			user: { select: { isActive: true } },
		},
	});
	if (!record || record.usedAt || record.expiresAt < new Date() || !record.user.isActive) {
		throw ApiError.badRequest('Ссылка недействительна или устарела');
	}

	const passwordHash = await hashPassword(password);

	await prisma.$transaction(async (tx) => {
		// Условие usedAt: null защищает от гонки: ссылка срабатывает только один раз
		const { count } = await tx.passwordResetToken.updateMany({
			where: { id: record.id, usedAt: null },
			data: { usedAt: new Date() },
		});
		if (count === 0) throw ApiError.badRequest('Ссылка недействительна или устарела');

				await tx.user.update({
					where: { id: record.userId },
					data: { passwordHash, passwordChangedAt: new Date() },
				});
		// Выходим со всех устройств: старые сессии больше не продлеваются
		await tx.refreshToken.deleteMany({ where: { userId: record.userId } });
		await tx.passwordResetToken.deleteMany({
			where: { userId: record.userId, id: { not: record.id } },
		});
	});
};
