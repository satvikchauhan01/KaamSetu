import { Router } from 'express';
import { ROLES } from '../../config/constants.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { bookingLimiter } from '../../middleware/rateLimit.js';
import { bookingReviewSchema, createReviewSchema, providerReviewsSchema } from './reviews.validation.js';
import * as controller from './reviews.controller.js';

const { CUSTOMER, PROVIDER, ADMIN } = ROLES;
const router = Router();

router.get('/provider/:providerId', validate(providerReviewsSchema), controller.forProvider);
router.get('/booking/:bookingId', requireAuth, requireRole(CUSTOMER, PROVIDER, ADMIN), validate(bookingReviewSchema), controller.forBooking);
router.post('/', requireAuth, requireRole(CUSTOMER), bookingLimiter, validate(createReviewSchema), controller.create);

export default router;
