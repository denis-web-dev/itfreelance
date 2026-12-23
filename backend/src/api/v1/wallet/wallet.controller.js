import * as walletService from './wallet.service.js';

export const get = async (req, res, next) => {
	try {
		const data = await walletService.getWalletInfo(req.user.id);
		res.status(200).json({ success: true, data });
	} catch (error) {
		next(error);
	}
};

export const topUp = async (req, res, next) => {
	try {
		const data = await walletService.demoTopUp(req.user.id, req.body.amount);
		res.status(200).json({ success: true, message: 'Демо-счёт пополнен', data });
	} catch (error) {
		next(error);
	}
};

export const withdraw = async (req, res, next) => {
	try {
		const data = await walletService.demoWithdraw(req.user.id, req.body.amount);
		res.status(200).json({ success: true, message: 'Деньги выведены (демо)', data });
	} catch (error) {
		next(error);
	}
};
