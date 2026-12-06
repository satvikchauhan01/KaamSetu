import { z } from 'zod';
import { ISSUE_TYPES, MAX_ISSUE_LENGTH, UNITS_PER_DAY } from '../../config/constants.js';
import { dateString, objectId } from '../../utils/zod.js';
import { ISSUE_STATUS } from './issue.state.js';

const params = z.object({ issueId: objectId });

export const raiseSchema = {
  body: z.object({
    bookingId: objectId,
    type: z.nativeEnum(ISSUE_TYPES),
    description: z.string().trim().min(10, 'Describe the problem in a few words').max(MAX_ISSUE_LENGTH),
  }).strict(),
};

export const listSchema = {
  query: z.object({
    status: z.nativeEnum(ISSUE_STATUS).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  }),
};

export const idSchema = { params };

export const revisitSchema = {
  params,
  body: z.object({ date: dateString, startUnit: z.number().int().min(0).max(UNITS_PER_DAY - 1) }).strict(),
};

export const decideSchema = {
  params,
  body: z.object({ note: z.string().trim().min(5, 'Add a short note for the customer').max(300) }).strict(),
};
