import { Router } from 'express';
import { protect } from '../../../middleware/auth.js';
import { avatarUpload } from '../../../middleware/avatarUpload.js';
import * as avatarsController from './avatars.controller.js';

const router = Router();

// Картинку открывает любой по адресу с длинным случайным ключом (в <img> заголовок входа не передать)
router.get('/:key', avatarsController.serve);

// Менять и удалять можно только свою аватарку
router.put('/me', protect, avatarUpload, avatarsController.upload);
router.delete('/me', protect, avatarsController.remove);

export default router;
