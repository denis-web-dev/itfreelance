import * as dealsService from './deals.service.js';

export const get = async (req, res, next) => {
	try {
		const deal = await dealsService.getDeal(req.user.id, req.params.id);
		res.status(200).json({ success: true, data: { deal } });
	} catch (error) {
		next(error);
	}
};

export const freeze = async (req, res, next) => {
	try {
		const deal = await dealsService.freezeDeal(req.user.id, req.params.id);
		res.status(200).json({ success: true, message: 'Средства зарезервированы', data: { deal } });
	} catch (error) {
		next(error);
	}
};

export const start = async (req, res, next) => {
	try {
		const deal = await dealsService.startDeal(req.user.id, req.params.id);
		res.status(200).json({ success: true, message: 'Сделка запущена', data: { deal } });
	} catch (error) {
		next(error);
	}
};
