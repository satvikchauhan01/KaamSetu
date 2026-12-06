import { z } from 'zod';
import { INDIA_BOUNDS } from '../config/constants.js';
import { isObjectId } from './mongo.js';

// "+91 98765-43210", "098765 43210" and "919876543210" all mean the same number (EC-01).
export function normalizePhone(value) {
  if (typeof value !== 'string') return value;
  let digits = value.replace(/[\s\-().]/g, '');
  if (digits.startsWith('+91')) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

export const objectId = z.string().refine(isObjectId, 'Invalid id');
export const phone = z.preprocess(
  normalizePhone,
  z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number'),
);
export const password = z.string().min(8, 'Use at least 8 characters').max(72);
export const paise = z.number().int().min(0).max(10_000_000);
export const latitude = z.coerce.number().min(-90).max(90);
export const longitude = z.coerce.number().min(-180).max(180);
export const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

// KaamSetu serves India only. This also catches swapped lat/lng and (0, 0) (EC-10).
export const inIndia = ({ lat, lng }) => lat >= INDIA_BOUNDS.minLat && lat <= INDIA_BOUNDS.maxLat
  && lng >= INDIA_BOUNDS.minLng && lng <= INDIA_BOUNDS.maxLng;
export const INDIA_MESSAGE = 'This location is outside India. Check the map pin.';
export const indiaPoint = z.object({ lat: latitude, lng: longitude }).strict().refine(inIndia, INDIA_MESSAGE);
