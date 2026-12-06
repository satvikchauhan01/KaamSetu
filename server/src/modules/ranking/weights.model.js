import mongoose from 'mongoose';
import { RANKING_FACTORS } from '../../config/constants.js';
import { jsonOptions } from '../../utils/mongo.js';

const { Schema } = mongoose;

const profileSchema = new Schema(
  Object.fromEntries(RANKING_FACTORS.map((k) => [k, { type: Number, min: 0, max: 1, required: true }])),
  { _id: false },
);

// The ranking weights the admin has chosen (paper Table V gives the defaults).
// There is at most one document; with none, the defaults from constants.js apply.
const weightsSchema = new Schema({
  key: { type: String, default: 'current', unique: true },
  normal: { type: profileSchema, required: true },
  urgent: { type: profileSchema, required: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true, toJSON: jsonOptions, collection: 'ranking_weights' });

export const RankingWeights = mongoose.model('RankingWeights', weightsSchema);
