import { Router } from 'express';
import { protect, requireRole } from '../../../middleware/auth.js';
import { validate } from '../../../middleware/validate.js';
import { topUpSchema, withdrawSchema } from '../../../schemas/wallet.schema.js';
import * as walletController from './wallet.controller.js';

const router = Router();

// Каждый видит только свой кошелёк
router.use(protect);

router.get('/', walletController.get);
router.post('/demo-topup', requireRole('CUSTOMER'), validate(topUpSchema), walletController.topUp);
router.post(
	'/demo-withdraw',
	requireRole('FREELANCER'),
	validate(withdrawSchema),
	walletController.withdraw,
);

export default router;
