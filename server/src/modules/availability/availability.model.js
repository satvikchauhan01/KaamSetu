import mongoose from 'mongoose';
import { MAX_TRAVEL_BUFFER_UNITS, UNITS_PER_DAY } from '../../config/constants.js';
import { jsonOptions } from '../../utils/mongo.js';

const { Schema } = mongoose;

// One working window on a weekday. Units are 30-minute blocks (0 = 00:00,
// 18 = 09:00); endUnit is exclusive, so 18..36 means 09:00 to 18:00.
const windowSchema = new Schema({
  day: { type: Number, min: 0, max: 6, required: true }, // 0 = Sunday
  startUnit: { type: Number, min: 0, max: UNITS_PER_DAY - 1, required: true },
  endUnit: { type: Number, min: 1, max: UNITS_PER_DAY, required: true },
}, { _id: false });

const availabilitySchema = new Schema({
  providerId: { type: Schema.Types.ObjectId, ref: 'Provider', required: true },
  weekly: { type: [windowSchema], default: [] },
  // Extra unit after each job for travel (paper eq. 1, the "b" term).
  travelBufferUnits: { type: Number, min: 0, max: MAX_TRAVEL_BUFFER_UNITS, default: 0 },
}, { timestamps: true, toJSON: jsonOptions, collection: 'availability' });

availabilitySchema.index({ providerId: 1 }, { unique: true });

export const Availability = mongoose.model('Availability', availabilitySchema);
