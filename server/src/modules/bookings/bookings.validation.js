import { z } from 'zod';
import { MAX_QUOTE_ITEMS, UNITS_PER_DAY } from '../../config/constants.js';
import { dateString, indiaPoint, objectId, paise } from '../../utils/zod.js';
import { BOOKING_STATUS } from './booking.state.js';

const unit = z.number().int().min(0).max(UNITS_PER_DAY - 1);

export const slotsSchema = {
  query: z.object({ serviceId: objectId, date: dateString }),
};

export const createBookingSchema = {
  body: z.object({
    serviceId: objectId,
    date: dateString,
    startUnit: unit,
    address: z.object({
      line1: z.string().trim().min(3).max(120),
      landmark: z.string().trim().max(80).optional(),
      locality: z.string().trim().min(2).max(80),
      city: z.string().trim().min(2).max(60),
      pincode: z.string().regex(/^\d{6}$/, 'Enter a 6-digit pincode'),
      location: indiaPoint,
    }).strict(),
    notes: z.string().trim().max(300).optional(),
    urgent: z.boolean().optional(),
  }).strict(),
};

export const listSchema = {
  query: z.object({
    scope: z.enum(['upcoming', 'past', 'all']).optional(),
    status: z.nativeEnum(BOOKING_STATUS).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    page: z.coerce.number().int().min(1).max(500).optional(),
  }),
};

const bookingId = z.object({ bookingId: objectId });

export const idSchema = { params: bookingId };

export const reasonSchema = (required) => ({
  params: bookingId,
  body: z.object({
    reason: required ? z.string().trim().min(3).max(200) : z.string().trim().max(200).optional(),
  }).strict(),
});

export const rescheduleSchema = {
  params: bookingId,
  body: z.object({ date: dateString, startUnit: unit }).strict(),
};

export const quoteSchema = {
  params: bookingId,
  body: z.object({
    items: z.array(z.object({
      label: z.string().trim().min(2).max(60),
      amountPaise: paise,
    }).strict()).min(1).max(MAX_QUOTE_ITEMS),
  }).strict(),
};

export const otpSchema = {
  params: bookingId,
  body: z.object({ otp: z.string().regex(/^\d{4}$/, 'The OTP has 4 digits') }).strict(),
};
