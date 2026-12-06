import { z } from 'zod';
import { BOOKING_STATUS } from '../bookings/booking.state.js';
import { RANKING_FACTORS, ROLES, VERIFICATION } from '../../config/constants.js';
import { objectId } from '../../utils/zod.js';

const page = z.coerce.number().int().min(1).max(500).optional();
const reason = z.string().trim().min(5, 'Give a reason of at least 5 characters').max(300);

export const listProvidersSchema = {
  query: z.object({
    status: z.nativeEnum(VERIFICATION).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
  }),
};

export const verifySchema = {
  params: z.object({ providerId: objectId }),
  body: z.object({ note: z.string().trim().max(300).optional() }).strict(),
};

// A rejection must say why, so the provider knows what to fix.
export const rejectSchema = {
  params: z.object({ providerId: objectId }),
  body: z.object({ note: reason }).strict(),
};

export const auditListSchema = {
  query: z.object({ limit: z.coerce.number().int().min(1).max(200).optional() }),
};

export const listUsersSchema = {
  query: z.object({
    role: z.nativeEnum(ROLES).optional(),
    status: z.enum(['active', 'suspended']).optional(),
    q: z.string().trim().max(60).optional(),
    page,
  }),
};

export const suspendSchema = { params: z.object({ userId: objectId }), body: z.object({ reason }).strict() };
export const reactivateSchema = {
  params: z.object({ userId: objectId }),
  body: z.object({ note: z.string().trim().max(300).optional() }).strict(),
};

export const listBookingsSchema = {
  query: z.object({
    view: z.enum(['attention', 'all']).optional(),
    status: z.nativeEnum(BOOKING_STATUS).optional(),
    page,
  }),
};

export const bookingDecisionSchema = { params: z.object({ bookingId: objectId }), body: z.object({ reason }).strict() };

export const listReviewsSchema = {
  query: z.object({ hidden: z.enum(['true', 'false']).transform((v) => v === 'true').optional(), page }),
};

export const reviewDecisionSchema = { params: z.object({ reviewId: objectId }), body: z.object({ reason }).strict() };

// Six weights between 0 and 1 that add up to 1 (paper eq. 2). A small tolerance
// lets the admin type values like 0.33 / 0.33 / 0.34.
const weight = z.number().min(0).max(1);
export const rankingWeightsSchema = {
  body: z.object({
    profile: z.enum(['normal', 'urgent']),
    weights: z.object(Object.fromEntries(RANKING_FACTORS.map((k) => [k, weight]))).strict()
      .refine((w) => Math.abs(Object.values(w).reduce((a, b) => a + b, 0) - 1) <= 0.001, 'The six weights must add up to 1'),
  }).strict(),
};
