import mongoose from 'mongoose';
import { jsonOptions } from '../../utils/mongo.js';

const { Schema } = mongoose;

// Append-only record of admin actions (R6.10). Never updated or deleted by the app.
const auditSchema = new Schema({
  actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  actorRole: { type: String, required: true },
  action: { type: String, required: true },
  targetType: { type: String, required: true },
  targetId: { type: Schema.Types.ObjectId, required: true },
  meta: { type: Schema.Types.Mixed, default: {} },
}, { timestamps: { createdAt: true, updatedAt: false }, toJSON: jsonOptions, collection: 'audit_logs' });

auditSchema.index({ createdAt: -1 });
auditSchema.index({ targetType: 1, targetId: 1 });

export const AuditLog = mongoose.model('AuditLog', auditSchema);
