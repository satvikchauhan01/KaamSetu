import mongoose from 'mongoose';
import { CATEGORIES, CLASSIFICATION_TTL_DAYS, CLASSIFIER_TEXT_MAX } from '../../config/constants.js';
import { jsonOptions } from '../../utils/mongo.js';

const { Schema } = mongoose;

// One record per description typed by a customer, with what the classifier said
// and the category the customer finally picked. Over time these become the real,
// labelled data that should replace the developer-written starter set.
const classificationSchema = new Schema({
  text: { type: String, required: true, maxlength: CLASSIFIER_TEXT_MAX }, // contacts already removed
  script: { type: String, enum: ['latin', 'devanagari', 'mixed', 'none'], required: true },
  method: { type: String, enum: ['M1', 'M2', 'M3', 'none'], required: true },
  category: { type: String, enum: [...CATEGORIES, null], default: null }, // null: the customer must choose
  confidence: { type: Number, min: 0, max: 1, default: 0 },
  suggestions: [{ _id: false, category: { type: String, enum: CATEGORIES }, probability: Number }],
  chosenCategory: { type: String, enum: CATEGORIES },
  chosenAt: Date,
  userId: { type: Schema.Types.ObjectId, ref: 'User' }, // empty for guests
  // Set from the app clock (not Mongoose timestamps) so the choice window follows req.now.
  createdAt: { type: Date, required: true },
}, { toJSON: jsonOptions });

// Descriptions are personal data of a kind; they are not kept forever (EC-49).
classificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: CLASSIFICATION_TTL_DAYS * 24 * 60 * 60 });
classificationSchema.index({ chosenCategory: 1, createdAt: -1 });

export const Classification = mongoose.model('Classification', classificationSchema);
