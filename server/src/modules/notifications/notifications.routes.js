import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idSchema, listSchema } from './notifications.validation.js';
import * as controller from './notifications.controller.js';

const router = Router();
router.use(requireAuth);

router.get('/', validate(listSchema), controller.list);
router.post('/read-all', controller.readAll);
router.post('/:notificationId/read', validate(idSchema), controller.readOne);

export default router;
