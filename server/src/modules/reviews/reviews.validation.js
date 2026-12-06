import { z } from 'zod';
import { MAX_REVIEW_LENGTH } from '../../config/constants.js';
import { objectId } from '../../utils/zod.js';

export const createReviewSchema = {
  body: z.object({
    bookingId: objectId,
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(MAX_REVIEW_LENGTH).optional(),
  }).strict(),
};

export const bookingReviewSchema = { params: z.object({ bookingId: objectId }) };

export const providerReviewsSchema = {
  params: z.object({ providerId: objectId }),
  query: z.object({ limit: z.coerce.number().int().min(1).max(50).optional() }),
};
