import ApiError from '../utils/ApiError.js';

export const MAX_TOPUP = 100_000_000; // за одно пополнение
export const MAX_BALANCE = 200_000_000; // потолок демо-счёта

// Демо-режим: условные деньги. В production по умолчанию выключен
export const isDemoPayments = () => {
	const mode =
		process.env.PAYMENTS_MODE ?? (process.env.NODE_ENV === 'production' ? 'off' : 'demo');
	return mode === 'demo';
};

// Комиссия платформы с выплаты исполнителю (применяется в шаге «приёмка этапов»)
export const platformFeePercent = () => Number(process.env.PLATFORM_FEE_PERCENT ?? 0);

const ensureWallet = (tx, userId) =>
	tx.wallet.upsert({ where: { userId }, create: { userId }, update: {} });

const record = async (tx, { userId, type, amount, dealId = null }) => {
	const wallet = await tx.wallet.findUnique({ where: { userId }, select: { balance: true } });
	await tx.walletTransaction.create({
		data: { userId, type, amount, balanceAfter: wallet.balance, dealId },
	});
	return wallet.balance;
};

// Демо-пополнение. tx: клиент транзакции Prisma
export const topUp = async (tx, { userId, amount }) => {
	await ensureWallet(tx, userId);
	// Условное обновление: баланс не превысит потолок даже при одновременных запросах
	const { count } = await tx.wallet.updateMany({
		where: { userId, balance: { lte: MAX_BALANCE - amount } },
		data: { balance: { increment: amount } },
	});
	if (count === 0) throw ApiError.badRequest('Превышен максимальный баланс демо-счёта');
	return record(tx, { userId, type: 'TOPUP', amount });
};

// Резерв средств под сделку. Списывает с баланса, только если денег хватает
export const freezeFunds = async (tx, { userId, dealId, amount }) => {
	await ensureWallet(tx, userId);
	const { count } = await tx.wallet.updateMany({
		where: { userId, balance: { gte: amount } },
		data: { balance: { decrement: amount } },
	});
	if (count === 0) throw ApiError.conflict('Недостаточно средств на балансе');
	return record(tx, { userId, type: 'FREEZE', amount, dealId });
};
