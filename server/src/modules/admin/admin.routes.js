import { Router } from 'express';
import { ROLES } from '../../config/constants.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  auditListSchema, bookingDecisionSchema, listBookingsSchema, listProvidersSchema, listReviewsSchema, listUsersSchema,
  rankingWeightsSchema, reactivateSchema, rejectSchema, reviewDecisionSchema, suspendSchema, verifySchema,
} from './admin.validation.js';
import * as controller from './admin.controller.js';

const router = Router();
router.use(requireAuth, requireRole(ROLES.ADMIN));

router.get('/stats', controller.stats);
router.get('/providers', validate(listProvidersSchema), controller.listProviders);
router.post('/providers/:providerId/verify', validate(verifySchema), controller.verifyProvider);
router.post('/providers/:providerId/reject', validate(rejectSchema), controller.rejectProvider);
router.get('/audit-logs', validate(auditListSchema), controller.auditLogs);

router.get('/users', validate(listUsersSchema), controller.listUsers);
router.post('/users/:userId/suspend', validate(suspendSchema), controller.suspendUser);
router.post('/users/:userId/reactivate', validate(reactivateSchema), controller.reactivateUser);

router.get('/bookings', validate(listBookingsSchema), controller.listBookings);
router.post('/bookings/:bookingId/cancel', validate(bookingDecisionSchema), controller.cancelBooking);
router.post('/bookings/:bookingId/complete', validate(bookingDecisionSchema), controller.completeBooking);

router.get('/reviews', validate(listReviewsSchema), controller.listReviews);
router.post('/reviews/:reviewId/hide', validate(reviewDecisionSchema), controller.hideReviewHandler);
router.post('/reviews/:reviewId/unhide', validate(reviewDecisionSchema), controller.unhideReviewHandler);

router.get('/ranking-weights', controller.getRankingWeights);
router.put('/ranking-weights', validate(rankingWeightsSchema), controller.updateRankingWeights);

export default router;
