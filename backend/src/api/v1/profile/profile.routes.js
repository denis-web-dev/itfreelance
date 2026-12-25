import { Router } from 'express';
import { protect } from '../../../middleware/auth.js';
import { validateProfileUpdate } from '../../../middleware/validateProfileUpdate.js';
import * as profileController from './profile.controller.js';

const router = Router();

// Все маршруты профиля только для вошедших пользователей
router.use(protect);

router.get('/me', profileController.getMe);
router.put('/me', validateProfileUpdate, profileController.updateMe);
router.get('/:userId', profileController.getPublic);

export default router;
