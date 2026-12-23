import { Router } from 'express';
import { protect } from '../../../middleware/auth.js';
import { validateQuery } from '../../../middleware/validate.js';
import { listReviewsQuerySchema } from '../../../schemas/review.schema.js';
import * as reviewsController from './reviews.controller.js';

const router = Router();

router.use(protect);

// Отзывы о пользователе (для его профиля)
router.get('/user/:userId', validateQuery(listReviewsQuerySchema), reviewsController.listForUser);

export default router;
