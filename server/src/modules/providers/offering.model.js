import mongoose from 'mongoose';
import { CATEGORIES, MAX_WARRANTY_DAYS, DEFAULT_WARRANTY_DAYS, PRICING_MODELS } from '../../config/constants.js';
import { jsonOptions } from '../../utils/mongo.js';

const { Schema } = mongoose;

// A service a provider offers, e.g. "Ceiling fan installation". Called an
// "offering" in code to avoid confusion with the *.service.js layer; the
// collection is `services`, as in paper Table IV.
const offeringSchema = new Schema({
  providerId: { type: Schema.Types.ObjectId, ref: 'Provider', required: true },
  category: { type: String, enum: CATEGORIES, required: true },
  title: { type: String, trim: true, minlength: 3, maxlength: 80, required: true },
  description: { type: String, trim: true, maxlength: 300, default: '' },
  pricingModel: { type: String, enum: Object.values(PRICING_MODELS), required: true },
  // FIXED: price of the job. HOURLY: price per hour. INSPECTION: unused (0).
  pricePaise: { type: Number, min: 0, default: 0 },
  // INSPECTION only: charged for the visit even if the quote is rejected.
  visitChargePaise: { type: Number, min: 0, default: 0 },
  durationMinutes: { type: Number, min: 30, max: 480, required: true },
  warrantyDays: { type: Number, min: 0, max: MAX_WARRANTY_DAYS, default: DEFAULT_WARRANTY_DAYS },
  active: { type: Boolean, default: true },
}, { timestamps: true, toJSON: jsonOptions, collection: 'services' });

offeringSchema.index({ providerId: 1, active: 1 });
offeringSchema.index({ category: 1, active: 1 });

export const Offering = mongoose.model('Offering', offeringSchema);
