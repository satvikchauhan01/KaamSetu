import mongoose from 'mongoose';
import { UNITS_PER_DAY } from '../../config/constants.js';
import { jsonOptions } from '../../utils/mongo.js';

const { Schema } = mongoose;

// Time a provider takes off (a family function, a day off). Its units are held
// as BLOCKED slot locks, so the same unique index keeps bookings out (R4.2).
const blockSchema = new Schema({
  providerId: { type: Schema.Types.ObjectId, ref: 'Provider', required: true },
  date: { type: String, required: true },
  startUnit: { type: Number, min: 0, max: UNITS_PER_DAY - 1, required: true },
  endUnit: { type: Number, min: 1, max: UNITS_PER_DAY, required: true },
  reason: { type: String, trim: true, maxlength: 120, default: '' },
}, { timestamps: true, toJSON: jsonOptions });

blockSchema.index({ providerId: 1, date: 1 });

export const Block = mongoose.model('Block', blockSchema);
