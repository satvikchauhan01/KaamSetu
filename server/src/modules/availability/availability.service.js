import { notFound } from '../../utils/errors.js';
import { Availability } from './availability.model.js';
import { getOwnProvider } from '../providers/providers.service.js';

export async function getAvailabilityForProvider(providerId) {
  const availability = await Availability.findOne({ providerId });
  if (!availability) throw notFound('Availability');
  return availability;
}

export async function getMine(userId) {
  const provider = await getOwnProvider(userId);
  return (await getAvailabilityForProvider(provider._id)).toJSON();
}

// Changing weekly hours never cancels existing bookings. Already-locked slots
// stay locked; the new hours only affect future reservations.
export async function replaceMine(userId, { weekly, travelBufferUnits }) {
  const provider = await getOwnProvider(userId);
  const availability = await getAvailabilityForProvider(provider._id);
  availability.weekly = [...weekly].sort((a, b) => a.day - b.day || a.startUnit - b.startUnit);
  if (travelBufferUnits !== undefined) availability.travelBufferUnits = travelBufferUnits;
  await availability.save();
  return availability.toJSON();
}
