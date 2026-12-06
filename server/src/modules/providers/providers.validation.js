import { z } from 'zod';
import {
  CATEGORIES, MAX_CATEGORIES_PER_PROVIDER, MAX_SERVICE_RADIUS_KM, MAX_WARRANTY_DAYS, PRICING_MODELS, UNITS_PER_DAY,
} from '../../config/constants.js';
import {
  INDIA_MESSAGE, dateString, inIndia, indiaPoint, latitude, longitude, objectId, paise,
} from '../../utils/zod.js';

const category = z.enum(CATEGORIES);

export const updateProfileSchema = {
  body: z.object({
    bio: z.string().trim().max(500).optional(),
    categories: z.array(category).min(1).max(MAX_CATEGORIES_PER_PROVIDER)
      .refine((a) => new Set(a).size === a.length, 'Categories must not repeat').optional(),
    experienceYears: z.number().int().min(0).max(50).optional(),
    location: indiaPoint.optional(),
    area: z.string().trim().max(120).optional(),
    serviceRadiusKm: z.number().int().min(1).max(MAX_SERVICE_RADIUS_KM).optional(),
    active: z.boolean().optional(),
  }).strict().refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
};

const offeringFields = {
  category,
  title: z.string().trim().min(3).max(80),
  description: z.string().trim().max(300).optional(),
  pricingModel: z.nativeEnum(PRICING_MODELS),
  pricePaise: paise.optional(),
  visitChargePaise: paise.optional(),
  durationMinutes: z.number().int().min(30).max(480),
  warrantyDays: z.number().int().min(0).max(MAX_WARRANTY_DAYS).optional(),
};

export const createOfferingSchema = { body: z.object(offeringFields).strict() };

export const updateOfferingSchema = {
  params: z.object({ serviceId: objectId }),
  body: z.object({ ...offeringFields, active: z.boolean() }).partial().strict()
    .refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
};

export const offeringIdSchema = { params: z.object({ serviceId: objectId }) };
export const providerIdSchema = { params: z.object({ providerId: objectId }) };

export const searchSchema = {
  query: z.object({
    category,
    lat: latitude,
    lng: longitude,
    limit: z.coerce.number().int().min(1).max(50).optional(),
    // Ranking inputs (paper VI-B): urgent switches the weight profile; date and
    // startUnit say when the customer wants the job (default: as soon as possible).
    urgent: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
    date: dateString.optional(),
    startUnit: z.coerce.number().int().min(0).max(UNITS_PER_DAY - 1).optional(),
  }).refine(inIndia, { message: INDIA_MESSAGE, path: ['lat'] })
    .refine((q) => q.startUnit === undefined || q.date, { message: 'Give a date with startUnit', path: ['date'] }),
};
