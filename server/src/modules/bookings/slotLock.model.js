import mongoose from 'mongoose';
import { UNITS_PER_DAY } from '../../config/constants.js';

const { Schema } = mongoose;

export const LOCK_STATE = Object.freeze({ HELD: 'HELD', CONFIRMED: 'CONFIRMED', BLOCKED: 'BLOCKED' });

// One document per 30-minute unit a provider is busy (paper Section VI-A).
// The unique index below is the only source of truth for who owns a unit (R4.2).
const slotLockSchema = new Schema({
  providerId: { type: Schema.Types.ObjectId, ref: 'Provider', required: true },
  date: { type: String, required: true }, // YYYY-MM-DD, India time
  unit: { type: Number, min: 0, max: UNITS_PER_DAY - 1, required: true },
  state: { type: String, enum: Object.values(LOCK_STATE), required: true },
  bookingId: { type: Schema.Types.ObjectId, ref: 'Booking' },
  blockId: { type: Schema.Types.ObjectId, ref: 'Block' },
  // Informational for HELD locks; the expiry job uses the booking's holdExpiresAt.
  expiresAt: Date,
}, { timestamps: { createdAt: true, updatedAt: false }, collection: 'slot_locks' });

slotLockSchema.index({ providerId: 1, date: 1, unit: 1 }, { unique: true });
slotLockSchema.index({ bookingId: 1 }, { sparse: true });
slotLockSchema.index({ blockId: 1 }, { sparse: true });

export const SlotLock = mongoose.model('SlotLock', slotLockSchema);
