import mongoose from 'mongoose';
import { CATEGORIES, PRICING_MODELS, ROLES } from '../../config/constants.js';
import { jsonOptions, pointSchema } from '../../utils/mongo.js';
import { BOOKING_STATUS } from './booking.state.js';

const { Schema } = mongoose;

// Copied from the service at booking time, so later price edits do not change an existing booking.
const serviceSnapshot = new Schema({
  title: String,
  category: { type: String, enum: CATEGORIES },
  pricingModel: { type: String, enum: Object.values(PRICING_MODELS) },
  pricePaise: Number,
  visitChargePaise: Number,
  durationMinutes: Number,
  warrantyDays: Number,
}, { _id: false });

const addressSchema = new Schema({
  line1: { type: String, required: true, maxlength: 120 },
  landmark: { type: String, maxlength: 80, default: '' },
  locality: { type: String, required: true, maxlength: 80 },
  city: { type: String, required: true, maxlength: 60 },
  pincode: { type: String, required: true, match: /^\d{6}$/ },
  location: { type: pointSchema, required: true },
}, { _id: false });

const quoteItemSchema = new Schema({
  label: { type: String, maxlength: 60, required: true },
  amountPaise: { type: Number, min: 0, required: true },
}, { _id: false });

const quoteSchema = new Schema({
  items: { type: [quoteItemSchema], default: [] },
  totalPaise: { type: Number, min: 0 },
  sentAt: Date,
  decision: { type: String, enum: ['APPROVED', 'REJECTED'] },
  decidedAt: Date,
}, { _id: false });

const historySchema = new Schema({
  status: { type: String, enum: Object.values(BOOKING_STATUS) },
  action: String,
  role: { type: String, enum: [...Object.values(ROLES), 'system'] },
  by: { type: Schema.Types.ObjectId, ref: 'User' },
  note: { type: String, maxlength: 300 },
  at: { type: Date, default: Date.now },
}, { _id: false });

const bookingSchema = new Schema({
  customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  providerId: { type: Schema.Types.ObjectId, ref: 'Provider', required: true },
  providerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  serviceId: { type: Schema.Types.ObjectId, ref: 'Offering', required: true },
  service: { type: serviceSnapshot, required: true },
  date: { type: String, required: true },
  startUnit: { type: Number, required: true },
  workUnits: { type: Number, required: true }, // units of actual work
  units: { type: Number, required: true }, // work + travel buffer, i.e. units locked
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  status: { type: String, enum: Object.values(BOOKING_STATUS), required: true },
  holdExpiresAt: Date,
  address: { type: addressSchema, required: true },
  notes: { type: String, maxlength: 300, default: '' },
  urgent: { type: Boolean, default: false },
  quote: { type: quoteSchema, default: undefined },
  otp: { attempts: { type: Number, default: 0 }, lockedUntil: Date },
  cancel: { by: String, reason: String, late: Boolean },
  workStartedAt: Date,
  workEndedAt: Date,
  rescheduleCount: { type: Number, default: 0 },
  // Set on free warranty revisits: the original job and the issue that asked for it.
  revisitOf: { type: Schema.Types.ObjectId, ref: 'Booking' },
  issueId: { type: Schema.Types.ObjectId, ref: 'Issue' },
  history: { type: [historySchema], default: [] },
}, { timestamps: true, toJSON: jsonOptions });

bookingSchema.index({ customerId: 1, startsAt: -1 });
bookingSchema.index({ providerId: 1, startsAt: -1 });
bookingSchema.index({ status: 1, holdExpiresAt: 1 });

export const Booking = mongoose.model('Booking', bookingSchema);
