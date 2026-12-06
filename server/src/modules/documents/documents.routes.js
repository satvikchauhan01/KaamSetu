import fs from 'node:fs';
import { Router } from 'express';
import { ROLES } from '../../config/constants.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { uploadLimiter } from '../../middleware/rateLimit.js';
import { uploadDocument } from './upload.js';
import { documentIdSchema, uploadSchema } from './documents.validation.js';
import * as controller from './documents.controller.js';

const router = Router();
router.use(requireAuth);

router.post('/', requireRole(ROLES.PROVIDER), uploadLimiter, uploadDocument, validate(uploadSchema), controller.upload);
router.get('/me', requireRole(ROLES.PROVIDER), controller.listMine);
router.get('/:documentId/file', requireRole(ROLES.PROVIDER, ROLES.ADMIN), validate(documentIdSchema), controller.download);

// If validation fails after multer saved the file, delete the orphan before the error is sent.
router.use((err, req, res, next) => {
  if (req.file?.path) fs.unlink(req.file.path, () => {});
  next(err);
});

export default router;
