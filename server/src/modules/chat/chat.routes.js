import { Router } from 'express';
import { ROLES } from '../../config/constants.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { chatLimiter } from '../../middleware/rateLimit.js';
import { listMessagesSchema, sendMessageSchema } from './chat.validation.js';
import * as controller from './chat.controller.js';

// Mounted at /api/v1/bookings, so the paths read /bookings/:bookingId/messages.
const router = Router();
const { CUSTOMER, PROVIDER, ADMIN } = ROLES;

router.get('/:bookingId/messages', requireAuth, requireRole(CUSTOMER, PROVIDER, ADMIN), validate(listMessagesSchema), controller.list);
router.post('/:bookingId/messages', requireAuth, requireRole(CUSTOMER, PROVIDER, ADMIN), chatLimiter, validate(sendMessageSchema), controller.send);

export default router;
