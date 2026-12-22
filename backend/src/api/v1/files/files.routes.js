import { Router } from 'express';
import * as filesController from './files.controller.js';

const router = Router();

// Без protect: в <img> и <a> заголовок Authorization не передать, доступ даёт подписанная ссылка
router.get('/:id', filesController.download);

export default router;
