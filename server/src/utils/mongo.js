import mongoose from 'mongoose';

// Shared JSON shape for every model: `id` instead of `_id`, no `__v`.
export const jsonOptions = {
  virtuals: false,
  transform(doc, ret) {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.__v;
    return ret;
  },
};

// GeoJSON point as a sub-schema. Declared with `new Schema` because an inline
// object with a `type` key would be read by Mongoose as a type declaration.
export const pointSchema = new mongoose.Schema({
  type: { type: String, enum: ['Point'], required: true },
  coordinates: {
    type: [Number],
    required: true,
    validate: { validator: (v) => v.length === 2, message: 'coordinates must be [lng, lat]' },
  },
}, { _id: false });

export const toPoint = ({ lat, lng }) => ({ type: 'Point', coordinates: [lng, lat] });

// Runs fn inside a transaction (R4.1). withTransaction retries on transient
// errors such as write conflicts between two bookings for the same slot.
export async function inTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

export const isObjectId = (value) => mongoose.isValidObjectId(value) && /^[a-f\d]{24}$/i.test(String(value));
