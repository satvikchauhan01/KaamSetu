import { Router } from 'express';
import { ROLES } from '../../config/constants.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  blockIdSchema, createBlockSchema, listBlocksSchema, replaceAvailabilitySchema,
} from './availability.validation.js';
import * as controller from './availability.controller.js';

const router = Router();
router.use(requireAuth, requireRole(ROLES.PROVIDER));

router.get('/me', controller.getMine);
router.put('/me', validate(replaceAvailabilitySchema), controller.replaceMine);
router.get('/blocks', validate(listBlocksSchema), controller.listBlocks);
router.post('/blocks', validate(createBlockSchema), controller.createBlock);
router.delete('/blocks/:blockId', validate(blockIdSchema), controller.deleteBlock);

export default router;
