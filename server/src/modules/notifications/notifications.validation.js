import { z } from 'zod';
import { objectId } from '../../utils/zod.js';

export const listSchema = {
  query: z.object({
    limit: z.coerce.number().int().min(1).max(100).optional(),
    unreadOnly: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  }),
};

export const idSchema = { params: z.object({ notificationId: objectId }) };
