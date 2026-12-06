import { Router } from 'express';
import { ROLES } from '../../config/constants.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { bookingLimiter, otpLimiter } from '../../middleware/rateLimit.js';
import {
  createBookingSchema, idSchema, listSchema, otpSchema, quoteSchema, reasonSchema, rescheduleSchema, slotsSchema,
} from './bookings.validation.js';
import * as controller from './bookings.controller.js';

const { CUSTOMER, PROVIDER, ADMIN } = ROLES;
const router = Router();

// Free slots are a public hint for the slot picker; the slot lock decides (R4.2).
router.get('/slots', validate(slotsSchema), controller.slots);

router.use(requireAuth);
const customer = requireRole(CUSTOMER);
const provider = requireRole(PROVIDER);

router.post('/', customer, bookingLimiter, validate(createBookingSchema), controller.create);
router.get('/', requireRole(CUSTOMER, PROVIDER, ADMIN), validate(listSchema), controller.list);
router.get('/:bookingId', requireRole(CUSTOMER, PROVIDER, ADMIN), validate(idSchema), controller.get);

router.post('/:bookingId/reschedule', customer, bookingLimiter, validate(rescheduleSchema), controller.reschedule);
router.post('/:bookingId/cancel', requireRole(CUSTOMER, PROVIDER), validate(reasonSchema(true)), controller.cancel);
router.post('/:bookingId/quote/approve', customer, validate(idSchema), controller.approveQuote);
router.post('/:bookingId/quote/reject', customer, validate(idSchema), controller.rejectQuote);
router.get('/:bookingId/otp', customer, otpLimiter, validate(idSchema), controller.otp);

router.post('/:bookingId/accept', provider, validate(idSchema), controller.accept);
router.post('/:bookingId/reject', provider, validate(reasonSchema(false)), controller.reject);
router.post('/:bookingId/depart', provider, validate(idSchema), controller.depart);
router.post('/:bookingId/quote', provider, validate(quoteSchema), controller.sendQuote);
router.post('/:bookingId/start', provider, otpLimiter, validate(otpSchema), controller.start);
router.post('/:bookingId/complete', provider, otpLimiter, validate(otpSchema), controller.complete);

export default router;
