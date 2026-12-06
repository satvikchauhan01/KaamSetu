import mongoose from 'mongoose';
import { ROLES } from '../../config/constants.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    phone: { type: String, required: true, match: /^[6-9]\d{9}$/ },
    email: { type: String, trim: true, lowercase: true, maxlength: 120 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: Object.values(ROLES), required: true },
    language: { type: String, enum: ['en', 'hi'], default: 'en' },
    active: { type: Boolean, default: true },
    // Bumped on password change, "log out everywhere", suspension and deletion;
    // tokens carry it, so every older token stops working at once (EC-03).
    tokenVersion: { type: Number, default: 0 },
    // Per-account lockout on top of the per-IP rate limit (EC-02).
    login: {
      failed: { type: Number, default: 0 },
      lockedUntil: Date,
    },
    // Only a hash of the reset token is kept; the token itself goes out by e-mail (EC-05).
    passwordReset: {
      type: new mongoose.Schema({ hash: String, expiresAt: Date }, { _id: false }),
      select: false,
    },
    suspendedAt: Date,
    suspendReason: { type: String, maxlength: 300 },
    deletedAt: Date,
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        delete ret.passwordReset;
        delete ret.tokenVersion;
        delete ret.login;
        return ret;
      },
    },
  },
);

userSchema.index({ phone: 1 }, { unique: true });
userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });
userSchema.index({ 'passwordReset.hash': 1 }, { sparse: true });

export const User = mongoose.model('User', userSchema);
