import { z } from 'zod';
import { ROLES } from '../../config/constants.js';
import { password, phone } from '../../utils/zod.js';

const name = z.string().trim().min(2).max(60);
const email = z.string().trim().toLowerCase().email().max(120);

export const registerSchema = {
  body: z.object({
    name,
    phone,
    email: email.optional(),
    password,
    // Admins are created only by the seed / create-admin script, never by sign-up.
    role: z.enum([ROLES.CUSTOMER, ROLES.PROVIDER]),
    language: z.enum(['en', 'hi']).optional(),
  }).strict(),
};

export const loginSchema = {
  body: z.object({
    phone,
    password: z.string().min(1).max(72),
  }).strict(),
};

export const updateMeSchema = {
  body: z.object({
    name: name.optional(),
    email: email.optional(),
    language: z.enum(['en', 'hi']).optional(),
  }).strict().refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
};

export const changePasswordSchema = {
  body: z.object({ currentPassword: z.string().min(1).max(72), newPassword: password }).strict(),
};

export const forgotSchema = { body: z.object({ phone }).strict() };

export const resetSchema = {
  body: z.object({ token: z.string().regex(/^[a-f0-9]{64}$/, 'Invalid reset link'), newPassword: password }).strict(),
};

export const deleteMeSchema = { body: z.object({ password: z.string().min(1).max(72) }).strict() };
