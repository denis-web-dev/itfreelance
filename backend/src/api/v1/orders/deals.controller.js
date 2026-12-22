import ApiError from '../../../utils/ApiError.js';
import * as dealsService from './deals.service.js';
import { getDeal as getOrderDeal } from './deals.service.js';

// Номер этапа из адреса: целое от 1 до 10
const parsePosition = (value) => {
	const position = Number(value);
	if (!Number.isInteger(position) || position < 1 || position > 10) {
		throw ApiError.badRequest('Некорректный номер этапа');
	}
	return position;
};

const respondDeal = (message) => async (req, res, next, action) => {
	try {
		const deal = await action();
		res.status(200).json({ success: true, message, data: { deal } });
	} catch (error) {
		next(error);
	}
};

export const get = async (req, res, next) => {
	try {
		const deal = await getOrderDeal(req.user.id, req.params.id);
		res.status(200).json({ success: true, data: { deal } });
	} catch (error) {
		next(error);
	}
};

export const freeze = (req, res, next) =>
	respondDeal('Средства зарезервированы')(req, res, next, () =>
		dealsService.freezeDeal(req.user.id, req.params.id),
	);

export const start = (req, res, next) =>
	respondDeal('Сделка запущена')(req, res, next, () =>
		dealsService.startDeal(req.user.id, req.params.id),
	);

export const submit = (req, res, next) =>
	respondDeal('Этап сдан')(req, res, next, () =>
		dealsService.submitStage(
			req.user.id,
			req.params.id,
			parsePosition(req.params.position),
			req.body,
			req.files ?? [],
		),
	);

export const accept = (req, res, next) =>
	respondDeal('Этап принят')(req, res, next, () =>
		dealsService.acceptStage(req.user.id, req.params.id, parsePosition(req.params.position)),
	);

export const revision = (req, res, next) =>
	respondDeal('Этап отправлен на доработку')(req, res, next, () =>
		dealsService.requestRevision(
			req.user.id,
			req.params.id,
			parsePosition(req.params.position),
			req.body,
		),
	);

export const cancel = (req, res, next) =>
	respondDeal('Сделка прервана')(req, res, next, () =>
		dealsService.cancelDeal(req.user.id, req.params.id, req.body),
	);

export const unassign = async (req, res, next) => {
	try {
		const order = await dealsService.unassignExecutor(req.user.id, req.params.id);
		res.status(200).json({ success: true, message: 'Назначение отменено', data: { order } });
	} catch (error) {
		next(error);
	}
};
