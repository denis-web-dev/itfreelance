import * as freelancersService from './freelancers.service.js';

const handler = (action) => async (req, res, next) => {
	try {
		const data = await action(req);
		res.status(200).json({ success: true, ...(data !== undefined && { data }) });
	} catch (error) {
		next(error);
	}
};

export const list = handler((req) =>
	freelancersService.listFreelancers(req.user.id, req.validatedQuery),
);
export const filters = handler(() => freelancersService.getFilterOptions());
export const favorites = handler((req) =>
	freelancersService.listFavorites(req.user.id, req.validatedQuery),
);
export const addFavorite = handler((req) =>
	freelancersService.addFavorite(req.user.id, req.params.id),
);
export const removeFavorite = handler((req) =>
	freelancersService.removeFavorite(req.user.id, req.params.id),
);
