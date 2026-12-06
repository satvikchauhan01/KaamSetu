import mongoose from 'mongoose';
import {
  CATEGORIES, DEFAULT_SERVICE_RADIUS_KM, MAX_CATEGORIES_PER_PROVIDER, MAX_SERVICE_RADIUS_KM, VERIFICATION,
} from '../../config/constants.js';
import { jsonOptions, pointSchema } from '../../utils/mongo.js';

const { Schema } = mongoose;

const counter = { type: Number, default: 0, min: 0 };

const providerSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  bio: { type: String, trim: true, maxlength: 500, default: '' },
  categories: {
    type: [{ type: String, enum: CATEGORIES }],
    validate: { validator: (v) => v.length <= MAX_CATEGORIES_PER_PROVIDER, message: 'Too many categories' },
  },
  experienceYears: { type: Number, min: 0, max: 50, default: 0 },
  // Optional until the provider sets it; default undefined keeps half-filled
  // GeoJSON out of the 2dsphere index.
  location: { type: pointSchema, default: undefined },
  area: { type: String, trim: true, maxlength: 120, default: '' },
  serviceRadiusKm: { type: Number, min: 1, max: MAX_SERVICE_RADIUS_KM, default: DEFAULT_SERVICE_RADIUS_KM },
  active: { type: Boolean, default: true },
  verification: {
    status: { type: String, enum: Object.values(VERIFICATION), default: VERIFICATION.UNSUBMITTED },
    note: { type: String, maxlength: 300, default: '' },
    reviewedAt: Date,
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  // Sums instead of averages, so the Bayesian rating (paper eq. 3) can be computed exactly.
  ratingSum: counter,
  ratingCount: counter,
  // Reliability counters used by the ranking in Phase 6 (paper Section VI-B).
  stats: {
    requests: counter,
    accepted: counter,
    rejected: counter,
    expired: counter,
    cancelledByProvider: counter,
    noShows: counter,
    completed: counter,
  },
}, { timestamps: true, toJSON: jsonOptions });

providerSchema.index({ userId: 1 }, { unique: true });
providerSchema.index({ location: '2dsphere' });
providerSchema.index({ categories: 1, 'verification.status': 1, active: 1 });

export const Provider = mongoose.model('Provider', providerSchema);
