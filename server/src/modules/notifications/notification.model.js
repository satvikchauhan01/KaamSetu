import mongoose from 'mongoose';
import { READ_NOTIFICATION_TTL_DAYS } from '../../config/constants.js';
import { jsonOptions } from '../../utils/mongo.js';

const { Schema } = mongoose;

const notificationSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, required: true }, // e.g. booking.accept, message
  title: { type: String, required: true, maxlength: 120 },
  body: { type: String, default: '', maxlength: 300 },
  link: { type: String, default: '' }, // a path inside the client, e.g. /bookings/:id
  bookingId: { type: Schema.Types.ObjectId, ref: 'Booking' },
  // The English templates and values behind title and body, so the client can show
  // the notice in the reader's language (utils/message.js). Absent on old notices.
  i18n: {
    title: String,
    body: String,
    vars: Schema.Types.Mixed,
  },
  readAt: Date,
}, { timestamps: true, toJSON: jsonOptions });

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, readAt: 1 });
// Read notifications are removed after 90 days so the collection cannot grow forever (EC-30).
notificationSchema.index({ readAt: 1 }, { expireAfterSeconds: READ_NOTIFICATION_TTL_DAYS * 24 * 60 * 60 });

export const Notification = mongoose.model('Notification', notificationSchema);
