import { Router } from 'express';
import { protect, requireRole } from '../../../middleware/auth.js';
import { validate, validateQuery } from '../../../middleware/validate.js';
import {
	createOrderSchema,
	listOrdersQuerySchema,
	listMyOrdersQuerySchema,
	listFavoritesQuerySchema,
	updateOrderSchema,
} from '../../../schemas/order.schema.js';
import * as ordersController from './orders.controller.js';
import * as favoritesController from './favorites.controller.js';
import * as dealsController from './deals.controller.js';
import { attachmentsUpload } from '../../../middleware/attachmentsUpload.js';
import {
	submitStageSchema,
	revisionSchema,
	cancelDealSchema,
} from '../../../schemas/deal.schema.js';
import * as reviewsController from '../reviews/reviews.controller.js';
import { createReviewSchema } from '../../../schemas/review.schema.js';

const router = Router();

router.use(protect);

router.get('/', validateQuery(listOrdersQuerySchema), ordersController.list);

// ВАЖНО: до '/:id', иначе 'favorites' будет принято за id заказа
router.get(
	'/favorites',
	requireRole('FREELANCER'),
	validateQuery(listFavoritesQuerySchema),
	ordersController.listFavorites,
);

// Мои заказы заказчика. ВАЖНО: до '/:id'
router.get(
	'/mine',
	requireRole('CUSTOMER'),
	validateQuery(listMyOrdersQuerySchema),
	ordersController.listMine,
);

// «Сделки» исполнителя. ВАЖНО: до '/:id'
router.get(
	'/assigned',
	requireRole('FREELANCER'),
	validateQuery(listMyOrdersQuerySchema),
	ordersController.listAssigned,
);
router.get(
	'/rejected',
	requireRole('FREELANCER'),
	validateQuery(listFavoritesQuerySchema),
	ordersController.listRejected,
);

router.get('/:id', ordersController.getOne);

router.put('/:id/favorite', requireRole('FREELANCER'), favoritesController.add);
router.delete('/:id/favorite', requireRole('FREELANCER'), favoritesController.remove);

router.post('/', requireRole('CUSTOMER'), validate(createOrderSchema), ordersController.create);
router.patch('/:id', requireRole('CUSTOMER'), validate(updateOrderSchema), ordersController.update);
router.post('/:id/cancel', requireRole('CUSTOMER'), ordersController.cancel);
router.delete('/:id', requireRole('CUSTOMER'), ordersController.remove);

// Отклики: исполнитель откликается, автор заказа выбирает или отклоняет
router.post('/:id/respond', requireRole('FREELANCER'), ordersController.respond);
router.post(
	'/:id/responses/:responseId/select',
	requireRole('CUSTOMER'),
	ordersController.selectResponse,
);
router.post(
	'/:id/responses/:responseId/reject',
	requireRole('CUSTOMER'),
	ordersController.rejectResponse,
);

router.get('/:id/deal', dealsController.get);
router.post('/:id/deal/freeze', requireRole('CUSTOMER'), dealsController.freeze);
router.post('/:id/deal/start', requireRole('FREELANCER'), dealsController.start);
router.post(
	'/:id/deal/stages/:position/submit',
	requireRole('FREELANCER'),
	attachmentsUpload,
	validate(submitStageSchema),
	dealsController.submit,
);
router.post('/:id/deal/stages/:position/accept', requireRole('CUSTOMER'), dealsController.accept);
router.post(
	'/:id/deal/stages/:position/revision',
	requireRole('CUSTOMER'),
	validate(revisionSchema),
	dealsController.revision,
);
router.post(
	'/:id/deal/cancel',
	requireRole('CUSTOMER'),
	validate(cancelDealSchema),
	dealsController.cancel,
);
router.post('/:id/deal/unassign', requireRole('CUSTOMER'), dealsController.unassign);
router.get('/:id/deal/reviews', reviewsController.dealReviews);
router.post('/:id/deal/review', validate(createReviewSchema), reviewsController.create);

export default router;
