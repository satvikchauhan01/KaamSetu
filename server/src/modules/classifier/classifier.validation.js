import { z } from 'zod';
import { CATEGORIES, CLASSIFIER_TEXT_MAX, CLASSIFIER_TEXT_MIN } from '../../config/constants.js';
import { objectId } from '../../utils/zod.js';

export const classifySchema = {
  body: z.object({
    text: z.string().trim()
      .min(CLASSIFIER_TEXT_MIN, 'Describe the problem in a few words')
      .max(CLASSIFIER_TEXT_MAX, `Keep it under ${CLASSIFIER_TEXT_MAX} characters`),
  }).strict(),
};

export const choiceSchema = {
  params: z.object({ id: objectId }),
  body: z.object({ category: z.enum(CATEGORIES) }).strict(),
};
