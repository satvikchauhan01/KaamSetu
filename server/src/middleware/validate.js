import { z } from 'zod';
import { AppError } from '../utils/errors.js';

// Runs zod schemas before the controller (R5.2). Express 5 makes req.query
// read-only, so parsed values go to req.valid instead of overwriting req.
export function validate(schemas) {
  return (req, res, next) => {
    const valid = {};
    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const result = schemas[part].safeParse(req[part] ?? {});
      if (!result.success) {
        const { fieldErrors, formErrors } = z.flattenError(result.error);
        throw new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', { part, fields: fieldErrors, form: formErrors });
      }
      valid[part] = result.data;
    }
    req.valid = valid;
    next();
  };
}
