import { Router } from 'express';
import { ROLES } from '../../config/constants.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { paymentLimiter } from '../../middleware/rateLimit.js';
import { bookingParamSchema, mockCheckoutSchema, verifySchema } from './payments.validation.js';
import * as controller from './payments.controller.js';

const { CUSTOMER, PROVIDER, ADMIN } = ROLES;
const router = Router();

// Public, but only acted on after the signature over the raw body is verified (R6.9).
router.post('/webhook/razorpay', controller.razorpayWebhook);

router.use(requireAuth);
router.get('/:bookingId', requireRole(CUSTOMER, PROVIDER, ADMIN), validate(bookingParamSchema), controller.get);
router.get('/:bookingId/invoice', requireRole(CUSTOMER, PROVIDER, ADMIN), validate(bookingParamSchema), controller.invoice);
router.post('/:bookingId/order', requireRole(CUSTOMER), paymentLimiter, validate(bookingParamSchema), controller.order);
router.post('/:bookingId/verify', requireRole(CUSTOMER), paymentLimiter, validate(verifySchema), controller.verify);
router.post('/:bookingId/mock-checkout', requireRole(CUSTOMER), paymentLimiter, validate(mockCheckoutSchema), controller.mockCheckout);
router.post('/:bookingId/cash', requireRole(PROVIDER), validate(bookingParamSchema), controller.recordCash);
router.post('/:bookingId/cash/confirm', requireRole(CUSTOMER), validate(bookingParamSchema), controller.confirmCash);
router.post('/:bookingId/cash/deny', requireRole(CUSTOMER), validate(bookingParamSchema), controller.denyCash);

export default router;
