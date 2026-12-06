import { Router } from 'express';
import { optionalAuth } from '../../middleware/auth.js';
import { classifyLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { choiceSchema, classifySchema } from './classifier.validation.js';
import * as controller from './classifier.controller.js';

// Open to guests: the home page asks "what is the problem?" before anyone logs in.
const router = Router();

router.post('/', classifyLimiter, optionalAuth, validate(classifySchema), controller.classify);
router.post('/:id/choice', classifyLimiter, optionalAuth, validate(choiceSchema), controller.choose);

export default router;
