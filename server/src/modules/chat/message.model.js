import mongoose from 'mongoose';
import { MAX_MESSAGE_LENGTH, ROLES } from '../../config/constants.js';
import { jsonOptions } from '../../utils/mongo.js';

const { Schema } = mongoose;

// Chat lives inside a booking only, so the two sides never need to swap
// personal phone numbers to coordinate (paper Section VII-B).
const messageSchema = new Schema({
  bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true },
  senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  senderRole: { type: String, enum: [ROLES.CUSTOMER, ROLES.PROVIDER], required: true },
  text: { type: String, required: true, trim: true, minlength: 1, maxlength: MAX_MESSAGE_LENGTH },
  redacted: { type: Boolean, default: false }, // contact details were removed (EC-19)
}, { timestamps: { createdAt: true, updatedAt: false }, toJSON: jsonOptions });

messageSchema.index({ bookingId: 1, createdAt: -1 });

export const Message = mongoose.model('Message', messageSchema);
