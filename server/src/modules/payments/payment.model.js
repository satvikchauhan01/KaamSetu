import mongoose from 'mongoose';
import { PAYMENT_METHODS } from '../../config/constants.js';
import { jsonOptions } from '../../utils/mongo.js';
import { PAYMENT_STATUS } from './payment.state.js';

const { Schema } = mongoose;

const lineSchema = new Schema({
  label: { type: String, required: true, maxlength: 120 },
  amountPaise: { type: Number, min: 0, required: true },
}, { _id: false });

const historySchema = new Schema({
  status: { type: String, enum: Object.values(PAYMENT_STATUS) },
  action: String,
  note: { type: String, maxlength: 200 },
  at: Date,
}, { _id: false });

const paymentSchema = new Schema({
  bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  providerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  invoiceNo: { type: String, required: true },
  lineItems: { type: [lineSchema], default: [] },
  amountPaise: { type: Number, min: 0, required: true },
  status: { type: String, enum: Object.values(PAYMENT_STATUS), required: true },
  method: { type: String, enum: Object.values(PAYMENT_METHODS) },
  gateway: String,
  orderId: String, // latest gateway order; earlier attempts are in history
  gatewayPaymentId: String,
  cash: { recordedAt: Date, recordedBy: { type: Schema.Types.ObjectId, ref: 'User' } },
  paidAt: Date,
  reminderSentAt: Date, // one reminder per unpaid job (EC-24)
  history: { type: [historySchema], default: [] },
}, {
  timestamps: true,
  toJSON: jsonOptions,
  // Two requests settling the same payment at once: the second save fails
  // instead of silently overwriting the first.
  optimisticConcurrency: true,
});

paymentSchema.index({ bookingId: 1 }, { unique: true });
paymentSchema.index({ orderId: 1 }, { unique: true, partialFilterExpression: { orderId: { $type: 'string' } } });

export const Payment = mongoose.model('Payment', paymentSchema);
