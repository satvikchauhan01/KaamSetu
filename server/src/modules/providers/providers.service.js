import { DEFAULT_WEEKLY_HOURS, VERIFICATION } from '../../config/constants.js';
import { AppError, notFound } from '../../utils/errors.js';
import { toPoint } from '../../utils/mongo.js';
import { Provider } from './provider.model.js';
import { Offering } from './offering.model.js';
import { Availability } from '../availability/availability.model.js';
import { User } from '../auth/user.model.js';

export const toLatLng = (location) =>
  location?.coordinates ? { lat: location.coordinates[1], lng: location.coordinates[0] } : null;

export function ratingSummary(provider) {
  const count = provider.ratingCount || 0;
  return { average: count ? Math.round((provider.ratingSum / count) * 10) / 10 : null, count };
}

export function publicOffering(o) {
  return {
    id: String(o._id),
    category: o.category,
    title: o.title,
    description: o.description,
    pricingModel: o.pricingModel,
    pricePaise: o.pricePaise,
    visitChargePaise: o.visitChargePaise,
    durationMinutes: o.durationMinutes,
    warrantyDays: o.warrantyDays,
  };
}

// Called inside the registration transaction.
export async function createProviderProfile(userId, session) {
  const [provider] = await Provider.create([{ userId }], { session });
  await Availability.create([{ providerId: provider._id, weekly: DEFAULT_WEEKLY_HOURS }], { session });
  return provider;
}

export const findProviderByUser = (userId) => Provider.findOne({ userId });

export async function getOwnProvider(userId) {
  const provider = await findProviderByUser(userId);
  if (!provider) throw notFound('Provider profile');
  return provider;
}

export async function getMyProfile(userId) {
  const provider = await getOwnProvider(userId);
  const [user, offerings, availability] = await Promise.all([
    User.findById(userId).lean(),
    Offering.find({ providerId: provider._id }).sort({ createdAt: 1 }),
    Availability.findOne({ providerId: provider._id }),
  ]);
  return {
    ...provider.toJSON(),
    location: toLatLng(provider.location),
    name: user.name,
    phone: user.phone,
    rating: ratingSummary(provider),
    services: offerings.map((o) => o.toJSON()),
    availability: availability?.toJSON() ?? null,
  };
}

export async function updateMyProfile(userId, patch) {
  const provider = await getOwnProvider(userId);
  if (patch.categories) {
    const removed = provider.categories.filter((c) => !patch.categories.includes(c));
    const inUse = removed.length
      ? await Offering.exists({ providerId: provider._id, category: { $in: removed }, active: true })
      : null;
    if (inUse) {
      throw new AppError(409, 'CATEGORY_IN_USE', 'Turn off the services in a category before removing it', { removed });
    }
  }
  const { location, ...rest } = patch;
  provider.set(rest);
  if (location) provider.location = toPoint(location);
  await provider.save();
  return getMyProfile(userId);
}

// Customers only see verified, active providers (R8.2: the badge means "documents checked by admin").
export async function getPublicProfile(providerId) {
  const provider = await Provider.findOne({
    _id: providerId, active: true, 'verification.status': VERIFICATION.VERIFIED,
  });
  const owner = provider && await User.findById(provider.userId).select('active').lean();
  if (!provider || !owner?.active) throw notFound('Provider');
  const [user, offerings] = await Promise.all([
    User.findById(provider.userId).lean(),
    Offering.find({ providerId: provider._id, active: true }).sort({ category: 1, createdAt: 1 }),
  ]);
  return {
    id: String(provider._id),
    name: user?.name ?? 'Provider',
    bio: provider.bio,
    categories: provider.categories,
    experienceYears: provider.experienceYears,
    area: provider.area,
    serviceRadiusKm: provider.serviceRadiusKm,
    documentsChecked: true,
    rating: ratingSummary(provider),
    services: offerings.map(publicOffering),
  };
}
