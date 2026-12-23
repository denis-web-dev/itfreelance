import prisma from '../../../lib/prisma.js';
import ApiError from '../../../utils/ApiError.js';
import { isDemoPayments, topUp, withdrawFunds } from '../../../lib/payments.js';

export const getWalletInfo = async (userId) => {
	const [wallet, frozen, transactions] = await Promise.all([
		prisma.wallet.findUnique({ where: { userId }, select: { balance: true } }),
		// В резерве: деньги заказчика по сделкам, которые ещё не завершены
		prisma.deal.aggregate({
			where: { customerId: userId, status: { in: ['FUNDED', 'ACTIVE'] } },
			_sum: { frozenAmount: true },
		}),
		prisma.walletTransaction.findMany({
			where: { userId },
			orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
			take: 10,
			select: { id: true, type: true, amount: true, balanceAfter: true, createdAt: true },
		}),
	]);

	return {
		balance: wallet?.balance ?? 0,
		frozen: frozen._sum.frozenAmount ?? 0,
		demo: isDemoPayments(),
		transactions,
	};
};

export const demoTopUp = async (userId, amount) => {
	if (!isDemoPayments()) throw ApiError.forbidden('Демо-пополнение отключено');
	const balance = await prisma.$transaction((tx) => topUp(tx, { userId, amount }));
	return { balance };
};

export const demoWithdraw = async (userId, amount) => {
	if (!isDemoPayments()) throw ApiError.forbidden('Демо-вывод отключён');
	const balance = await prisma.$transaction((tx) => withdrawFunds(tx, { userId, amount }));
	return { balance };
};
