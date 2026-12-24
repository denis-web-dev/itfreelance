import { Router } from 'express';
import { protect } from '../../../middleware/auth.js';
import { validate } from '../../../middleware/validate.js';
import { accountActionRateLimiter } from '../../../middleware/rateLimiter.js';
import {
	changePasswordSchema,
	deleteAccountSchema,
	notificationsSchema,
} from '../../../schemas/settings.schema.js';
import * as settingsController from './settings.controller.js';

const router = Router();

// Настройки есть у любого вошедшего и касаются только его самого
router.use(protect);

router.get('/', settingsController.get);
router.patch('/notifications', validate(notificationsSchema), settingsController.notifications);
router.post(
	'/password',
	accountActionRateLimiter,
	validate(changePasswordSchema),
	settingsController.password,
);
router.delete(
	'/account',
	accountActionRateLimiter,
	validate(deleteAccountSchema),
	settingsController.removeAccount,
);

export default router;
