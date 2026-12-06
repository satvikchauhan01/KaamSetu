import mongoose from 'mongoose';
import { DOC_TYPES } from '../../config/constants.js';
import { jsonOptions } from '../../utils/mongo.js';

const { Schema } = mongoose;

// Metadata only; the file itself sits on disk outside any public folder (R6.8).
const documentSchema = new Schema({
  providerId: { type: Schema.Types.ObjectId, ref: 'Provider', required: true },
  docType: { type: String, enum: DOC_TYPES, required: true },
  originalName: { type: String, maxlength: 200, required: true },
  storedName: { type: String, required: true },
  mimeType: { type: String, required: true },
  sizeBytes: { type: Number, required: true },
}, {
  timestamps: true,
  toJSON: {
    ...jsonOptions,
    transform(doc, ret) {
      jsonOptions.transform(doc, ret);
      delete ret.storedName;
      return ret;
    },
  },
});

documentSchema.index({ providerId: 1, createdAt: -1 });

export const ProviderDocument = mongoose.model('ProviderDocument', documentSchema);
