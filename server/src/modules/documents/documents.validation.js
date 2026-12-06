import { z } from 'zod';
import { DOC_TYPES } from '../../config/constants.js';
import { objectId } from '../../utils/zod.js';

export const uploadSchema = { body: z.object({ docType: z.enum(DOC_TYPES) }) };
export const documentIdSchema = { params: z.object({ documentId: objectId }) };
