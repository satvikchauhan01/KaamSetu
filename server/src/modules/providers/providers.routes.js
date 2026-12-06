import { Router } from 'express';
import { ROLES } from '../../config/constants.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { searchLimiter } from '../../middleware/rateLimit.js';
import {
  createOfferingSchema, offeringIdSchema, providerIdSchema, searchSchema, updateOfferingSchema, updateProfileSchema,
} from './providers.validation.js';
import * as controller from './providers.controller.js';

const router = Router();
const provider = [requireAuth, requireRole(ROLES.PROVIDER)];

router.get('/search', searchLimiter, validate(searchSchema), controller.search);

router.get('/me', ...provider, controller.getMe);
router.patch('/me', ...provider, validate(updateProfileSchema), controller.updateMe);
router.get('/me/services', ...provider, controller.listServices);
router.post('/me/services', ...provider, validate(createOfferingSchema), controller.createService);
router.patch('/me/services/:serviceId', ...provider, validate(updateOfferingSchema), controller.updateService);
router.delete('/me/services/:serviceId', ...provider, validate(offeringIdSchema), controller.deleteService);

// Last, so "/me" and "/search" are never read as a provider id.
router.get('/:providerId', validate(providerIdSchema), controller.getPublic);

export default router;
