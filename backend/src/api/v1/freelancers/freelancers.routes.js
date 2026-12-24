import { Router } from 'express';
import { protect, requireRole } from '../../../middleware/auth.js';
import { validateQuery } from '../../../middleware/validate.js';
import {
	listFavoritesQuerySchema,
	listFreelancersQuerySchema,
} from '../../../schemas/freelancer.schema.js';
import * as freelancersController from './freelancers.controller.js';

const router = Router();

// Список исполнителей видит любой вошедший, избранное только у заказчика
router.use(protect);

router.get('/', validateQuery(listFreelancersQuerySchema), freelancersController.list);
router.get('/filters', freelancersController.filters); // до '/:id/...'
router.get(
	'/favorites',
	requireRole('CUSTOMER'),
	validateQuery(listFavoritesQuerySchema),
	freelancersController.favorites,
);
router.put('/:id/favorite', requireRole('CUSTOMER'), freelancersController.addFavorite);
router.delete('/:id/favorite', requireRole('CUSTOMER'), freelancersController.removeFavorite);

export default router;
