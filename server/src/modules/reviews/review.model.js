import mongoose from 'mongoose';
import { MAX_REVIEW_LENGTH } from '../../config/constants.js';
import { jsonOptions } from '../../utils/mongo.js';

const { Schema } = mongoose;

// One review per completed booking, written by its customer. Reviews only come
// from real bookings, never from seed data (R8.1).
const reviewSchema = new Schema({
  bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  providerId: { type: Schema.Types.ObjectId, ref: 'Provider', required: true },
  rating: { type: Number, min: 1, max: 5, required: true },
  comment: { type: String, trim: true, maxlength: MAX_REVIEW_LENGTH, default: '' },
  // Hidden by an admin (abuse, personal details, spam). A hidden review is left
  // out of the provider's rating sums and the public list (EC-25).
  hidden: { type: Boolean, default: false },
  moderation: { reason: String, at: Date, by: { type: Schema.Types.ObjectId, ref: 'User' } },
}, { timestamps: { createdAt: true, updatedAt: false }, toJSON: jsonOptions });

reviewSchema.index({ bookingId: 1 }, { unique: true });
reviewSchema.index({ providerId: 1, createdAt: -1 });

export const Review = mongoose.model('Review', reviewSchema);
