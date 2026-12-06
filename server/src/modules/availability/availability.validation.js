import { z } from 'zod';
import { MAX_TRAVEL_BUFFER_UNITS, UNITS_PER_DAY } from '../../config/constants.js';
import { dateString, objectId } from '../../utils/zod.js';

const window = z.object({
  day: z.number().int().min(0).max(6),
  startUnit: z.number().int().min(0).max(UNITS_PER_DAY - 1),
  endUnit: z.number().int().min(1).max(UNITS_PER_DAY),
}).strict().refine((w) => w.endUnit > w.startUnit, 'End time must be after start time');

function noOverlaps(windows, ctx) {
  const byDay = new Map();
  for (const w of windows) byDay.set(w.day, [...(byDay.get(w.day) || []), w]);
  for (const [day, list] of byDay) {
    const sorted = [...list].sort((a, b) => a.startUnit - b.startUnit);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].startUnit < sorted[i - 1].endUnit) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Working hours overlap on day ${day}`, path: ['weekly'] });
        return;
      }
    }
  }
}

export const listBlocksSchema = { query: z.object({ from: dateString.optional() }) };

export const createBlockSchema = {
  body: z.object({
    date: dateString,
    startUnit: z.number().int().min(0).max(UNITS_PER_DAY - 1),
    endUnit: z.number().int().min(1).max(UNITS_PER_DAY),
    reason: z.string().trim().max(120).optional(),
  }).strict().refine((b) => b.endUnit > b.startUnit, 'End time must be after start time'),
};

export const blockIdSchema = { params: z.object({ blockId: objectId }) };

export const replaceAvailabilitySchema = {
  body: z.object({
    weekly: z.array(window).max(21).superRefine(noOverlaps),
    travelBufferUnits: z.number().int().min(0).max(MAX_TRAVEL_BUFFER_UNITS).optional(),
  }).strict(),
};
