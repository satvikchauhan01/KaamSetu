import { MAX_SERVICES_PER_PROVIDER, PRICING_MODELS } from '../../config/constants.js';
import { AppError, badRequest, notFound } from '../../utils/errors.js';
import { Offering } from './offering.model.js';
import { getOwnProvider } from './providers.service.js';

// Checked after merging an update, because a partial update can change only
// the pricing model and leave the price fields inconsistent.
function checkPricing(o) {
  if (o.pricingModel === PRICING_MODELS.INSPECTION) {
    if (o.pricePaise) throw badRequest('Inspection services have a visit charge, not a fixed price');
    return;
  }
  if (!o.pricePaise || o.pricePaise < 100) throw badRequest('Fixed and hourly services need a price of at least Rs. 1');
  if (o.visitChargePaise) throw badRequest('Only inspection services have a visit charge');
}

export async function listMyOfferings(userId) {
  const provider = await getOwnProvider(userId);
  const offerings = await Offering.find({ providerId: provider._id }).sort({ createdAt: 1 });
  return offerings.map((o) => o.toJSON());
}

export async function createOffering(userId, data) {
  const provider = await getOwnProvider(userId);
  if (!provider.categories.includes(data.category)) {
    throw new AppError(400, 'CATEGORY_NOT_IN_PROFILE', 'Add this category to your profile first');
  }
  const count = await Offering.countDocuments({ providerId: provider._id });
  if (count >= MAX_SERVICES_PER_PROVIDER) {
    throw new AppError(400, 'TOO_MANY_SERVICES', `You can add up to ${MAX_SERVICES_PER_PROVIDER} services`);
  }
  const offering = new Offering({ ...data, providerId: provider._id });
  checkPricing(offering);
  await offering.save();
  return offering.toJSON();
}

async function findMine(userId, serviceId) {
  const provider = await getOwnProvider(userId);
  const offering = await Offering.findOne({ _id: serviceId, providerId: provider._id });
  if (!offering) throw notFound('Service');
  return { provider, offering };
}

export async function updateOffering(userId, serviceId, patch) {
  const { provider, offering } = await findMine(userId, serviceId);
  if (patch.category && !provider.categories.includes(patch.category)) {
    throw new AppError(400, 'CATEGORY_NOT_IN_PROFILE', 'Add this category to your profile first');
  }
  offering.set(patch);
  checkPricing(offering);
  await offering.save();
  return offering.toJSON();
}

// Services are switched off, not deleted, because bookings keep pointing at them.
export async function deactivateOffering(userId, serviceId) {
  const { offering } = await findMine(userId, serviceId);
  offering.active = false;
  await offering.save();
  return offering.toJSON();
}
