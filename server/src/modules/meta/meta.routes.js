import { Router } from 'express';
import * as controller from './meta.controller.js';

const router = Router();

router.get('/health', controller.health);
router.get('/meta', controller.meta);

export default router;
