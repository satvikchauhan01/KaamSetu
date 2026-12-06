import { z } from 'zod';
import { objectId } from '../../utils/zod.js';

const params = z.object({ bookingId: objectId });

export const bookingParamSchema = { params };

export const verifySchema = {
  params,
  body: z.object({
    orderId: z.string().min(5).max(80),
    paymentId: z.string().min(5).max(80),
    signature: z.string().min(16).max(200),
  }).strict(),
};

export const mockCheckoutSchema = {
  params,
  body: z.object({ orderId: z.string().min(5).max(80), outcome: z.enum(['success', 'failure']) }).strict(),
};
