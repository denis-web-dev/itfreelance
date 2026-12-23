import * as reviewsService from './reviews.service.js';

export const dealReviews = async (req, res, next) => {
	try {
		const reviews = await reviewsService.getDealReviews(req.user.id, req.params.id);
		res.status(200).json({ success: true, data: { reviews } });
	} catch (error) {
		next(error);
	}
};

export const create = async (req, res, next) => {
	try {
		const reviews = await reviewsService.createReview(req.user.id, req.params.id, req.body);
		res.status(201).json({ success: true, message: 'Спасибо за отзыв!', data: { reviews } });
	} catch (error) {
		next(error);
	}
};

export const listForUser = async (req, res, next) => {
	try {
		const data = await reviewsService.listUserReviews(req.params.userId, req.validatedQuery);
		res.status(200).json({ success: true, data });
	} catch (error) {
		next(error);
	}
};
