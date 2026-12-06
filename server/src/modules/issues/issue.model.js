import mongoose from 'mongoose';
import { ISSUE_TYPES, MAX_ISSUE_LENGTH } from '../../config/constants.js';
import { jsonOptions } from '../../utils/mongo.js';
import { ISSUE_STATUS } from './issue.state.js';

const { Schema } = mongoose;

const historySchema = new Schema({
  status: { type: String, enum: Object.values(ISSUE_STATUS) },
  action: String,
  role: String,
  note: { type: String, maxlength: 300 },
  at: Date,
}, { _id: false });

const issueSchema = new Schema({
  bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  providerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: Object.values(ISSUE_TYPES), required: true },
  description: { type: String, trim: true, minlength: 10, maxlength: MAX_ISSUE_LENGTH, required: true },
  status: { type: String, enum: Object.values(ISSUE_STATUS), required: true },
  active: { type: Boolean, required: true },
  revisitBookingId: { type: Schema.Types.ObjectId, ref: 'Booking' },
  history: { type: [historySchema], default: [] },
}, { timestamps: true, toJSON: jsonOptions });

// At most one open issue per booking.
issueSchema.index({ bookingId: 1 }, { unique: true, partialFilterExpression: { active: true } });
issueSchema.index({ customerId: 1, createdAt: -1 });
issueSchema.index({ providerUserId: 1, createdAt: -1 });
issueSchema.index({ active: 1, createdAt: -1 });

export const Issue = mongoose.model('Issue', issueSchema);
