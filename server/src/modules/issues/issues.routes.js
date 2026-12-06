import { Router } from 'express';
import { ROLES } from '../../config/constants.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { bookingLimiter } from '../../middleware/rateLimit.js';
import { decideSchema, idSchema, listSchema, raiseSchema, revisitSchema } from './issues.validation.js';
import * as controller from './issues.controller.js';

const { CUSTOMER, PROVIDER, ADMIN } = ROLES;
const router = Router();
router.use(requireAuth);

router.post('/', requireRole(CUSTOMER), validate(raiseSchema), controller.raise);
router.get('/', requireRole(CUSTOMER, PROVIDER, ADMIN), validate(listSchema), controller.list);
router.get('/:issueId', requireRole(CUSTOMER, PROVIDER, ADMIN), validate(idSchema), controller.get);
router.post('/:issueId/revisit', requireRole(CUSTOMER), bookingLimiter, validate(revisitSchema), controller.revisit);
router.post('/:issueId/resolve', requireRole(ADMIN), validate(decideSchema), controller.resolve);
router.post('/:issueId/reject', requireRole(ADMIN), validate(decideSchema), controller.reject);

export default router;
