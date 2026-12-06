import { z } from 'zod';
import { MAX_MESSAGE_LENGTH } from '../../config/constants.js';
import { objectId } from '../../utils/zod.js';

const params = z.object({ bookingId: objectId });

export const listMessagesSchema = {
  params,
  query: z.object({
    before: objectId.optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  }),
};

export const sendMessageSchema = {
  params,
  body: z.object({ text: z.string().trim().min(1, 'Write a message').max(MAX_MESSAGE_LENGTH) }).strict(),
};
