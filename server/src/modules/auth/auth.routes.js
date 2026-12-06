import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import {
  changePasswordSchema, deleteMeSchema, forgotSchema, loginSchema, registerSchema, resetSchema, updateMeSchema,
} from './auth.validation.js';
import * as controller from './auth.controller.js';

const router = Router();

router.post('/register', authLimiter, validate(registerSchema), controller.register);
router.post('/login', authLimiter, validate(loginSchema), controller.login);
router.post('/logout', controller.logout);
router.post('/forgot-password', authLimiter, validate(forgotSchema), controller.forgotPassword);
router.post('/reset-password', authLimiter, validate(resetSchema), controller.resetPassword);

router.get('/me', requireAuth, controller.me);
router.patch('/me', requireAuth, validate(updateMeSchema), controller.updateMe);
router.delete('/me', requireAuth, authLimiter, validate(deleteMeSchema), controller.deleteMe);
router.post('/change-password', requireAuth, authLimiter, validate(changePasswordSchema), controller.changePassword);
router.post('/logout-all', requireAuth, controller.logoutAll);

export default router;
