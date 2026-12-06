// Two-stage provider ranking, paper Section VI-B and Fig. 4.
// Stage 1 removes everyone who cannot do the job; stage 2 scores the rest.
import { MAX_BOOKING_DAYS_AHEAD, MAX_SERVICE_RADIUS_KM, NEW_PROVIDER_REVIEWS, VERIFICATION } from '../../config/constants.js';
import { AppError } from '../../utils/errors.js';
import { daysBetween, platformDate, platformUnit, unitsForDuration } from '../../utils/time.js';
import { earliestSlots } from '../ranking/earliest.service.js';
import { rankCandidates } from '../ranking/ranking.js';
import { platformReliability, reliabilityFor } from '../ranking/reliability.service.js';
import { getWeights } from '../ranking/weights.service.js';
import { Provider } from './provider.model.js';
import { publicOffering, ratingSummary } from './providers.service.js';

// More than any screen shows; keeps stage 2 cheap even in a dense city.
const MAX_CANDIDATES = 200;

// Stage 1, part one: the database filters. Verified, active, offering an active
// service in the category, with the customer inside the provider's own radius,
// and an account that is not suspended or deleted (EC-07).
async function nearbyCandidates({ category, lat, lng }) {
  return Provider.aggregate([
    {
      $geoNear: {
        near: { type: 'Point', coordinates: [lng, lat] },
        distanceField: 'distanceM',
        maxDistance: MAX_SERVICE_RADIUS_KM * 1000,
        spherical: true,
        query: { categories: category, active: true, 'verification.status': VERIFICATION.VERIFIED },
      },
    },
    { $match: { $expr: { $lte: ['$distanceM', { $multiply: ['$serviceRadiusKm', 1000] }] } } },
    {
      $lookup: {
        from: 'services',
        let: { pid: '$_id' },
        pipeline: [{ $match: { $expr: { $eq: ['$providerId', '$$pid'] }, category, active: true } }],
        as: 'offerings',
      },
    },
    { $match: { 'offerings.0': { $exists: true } } },
    { $lookup: { from: 'users', localField: 'userId', foreignField: '_id', as: 'user' } },
    { $match: { 'user.active': true } },
    { $limit: MAX_CANDIDATES },
  ]);
}

async function platformMeanRating() {
  const [t] = await Provider.aggregate([
    { $match: { 'verification.status': VERIFICATION.VERIFIED } },
    { $group: { _id: null, sum: { $sum: '$ratingSum' }, count: { $sum: '$ratingCount' } } },
  ]);
  return t?.count ? t.sum / t.count : null;
}

// "Urgent" always means as soon as possible. Otherwise the customer may ask for
// a later date and time; a time already past is treated as "now".
function requestedTime({ urgent, date, startUnit }, now) {
  const today = platformDate(now);
  if (urgent || !date) return { date: today, unit: platformUnit(now), at: now };
  const ahead = daysBetween(today, date);
  if (ahead < 0) throw new AppError(400, 'TOO_SOON', 'That date is in the past');
  if (ahead > MAX_BOOKING_DAYS_AHEAD) {
    throw new AppError(400, 'TOO_FAR_AHEAD', `Bookings can be made up to ${MAX_BOOKING_DAYS_AHEAD} days ahead`);
  }
  const unit = startUnit ?? 0;
  if (ahead === 0 && unit <= platformUnit(now)) return { date: today, unit: platformUnit(now), at: now };
  return { date, unit };
}

export async function searchProviders(query, now = new Date()) {
  const { category, lat, lng, limit = 20, urgent = false } = query;
  const requested = requestedTime(query, now);
  const rows = await nearbyCandidates({ category, lat, lng });
  if (!rows.length) return { results: [], profile: urgent ? 'urgent' : 'normal' };

  // The price shown is the cheapest way to book; the free slot is checked for the
  // shortest service, the least the customer could book.
  const candidates = rows.map((p) => {
    const offerings = p.offerings.map(publicOffering);
    const shortest = Math.min(...p.offerings.map((o) => o.durationMinutes));
    return {
      providerId: p._id,
      p,
      offerings,
      pricePaise: Math.min(...offerings.map((o) => o.pricePaise || o.visitChargePaise)),
      workUnits: unitsForDuration(shortest),
    };
  });

  // Stage 1, part two: free time within the horizon after the requested time.
  const [slots, platform, platformMean, weights] = await Promise.all([
    earliestSlots(candidates, requested, now), platformReliability(), platformMeanRating(), getWeights(),
  ]);
  const free = candidates.filter((c) => slots.get(String(c.providerId)));
  const reliability = await reliabilityFor(free.map((c) => c.providerId), platform);

  // Stage 2.
  const ranked = rankCandidates(free.map((c) => {
    const slot = slots.get(String(c.providerId));
    return {
      ...c,
      distanceKm: Math.round(c.p.distanceM / 100) / 10,
      serviceRadiusKm: c.p.serviceRadiusKm,
      ratingSum: c.p.ratingSum || 0,
      ratingCount: c.p.ratingCount || 0,
      experienceYears: c.p.experienceYears || 0,
      reliability: reliability.get(String(c.providerId)),
      hoursToSlot: slot.hoursToSlot,
      slotLabel: slot.label,
      slot,
    };
  }), urgent ? weights.urgent : weights.normal, { platformMean });

  const results = ranked.slice(0, limit).map((r) => ({
    id: String(r.providerId),
    name: r.p.user[0]?.name ?? 'Provider',
    area: r.p.area,
    categories: r.p.categories,
    experienceYears: r.experienceYears,
    distanceKm: r.distanceKm,
    rating: ratingSummary(r.p),
    isNew: r.ratingCount < NEW_PROVIDER_REVIEWS,
    documentsChecked: true,
    startingPricePaise: r.pricePaise,
    earliestSlot: { date: r.slot.date, startUnit: r.slot.startUnit, label: r.slot.label },
    score: r.score,
    factors: r.factors,
    reasons: r.reasons,
    services: r.offerings,
  }));
  return { results, profile: urgent ? 'urgent' : 'normal' };
}
