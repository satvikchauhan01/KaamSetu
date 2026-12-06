import * as admin from './admin.service.js';
import * as users from './users.service.js';
import { listAuditLogs } from './audit.service.js';
import { adminCancel, adminComplete, needsAttention } from '../bookings/booking.admin.js';
import { listBookings as listAllBookings } from '../bookings/bookings.service.js';
import { viewMany, viewOne } from '../bookings/booking.view.js';
import { hideReview, listForModeration, unhideReview } from '../reviews/moderation.service.js';
import { updateWeights, weightsView } from '../ranking/weights.service.js';
import { adminStats } from './stats.service.js';

export async function stats(req, res) {
  res.json(await adminStats(req.now));
}

export async function listProviders(req, res) {
  res.json({ providers: await admin.listProviders(req.valid.query) });
}

export async function verifyProvider(req, res) {
  const { providerId } = req.valid.params;
  res.json(await admin.reviewProvider(req.user, providerId, 'approve', req.valid.body.note ?? ''));
}

export async function rejectProvider(req, res) {
  const { providerId } = req.valid.params;
  res.json(await admin.reviewProvider(req.user, providerId, 'reject', req.valid.body.note));
}

export async function auditLogs(req, res) {
  res.json({ logs: await listAuditLogs(req.valid.query) });
}

export async function listUsers(req, res) {
  res.json(await users.listUsers(req.valid.query));
}

export async function suspendUser(req, res) {
  res.json(await users.suspendUser(req.user, req.valid.params.userId, req.valid.body.reason, req.now));
}

export async function reactivateUser(req, res) {
  res.json(await users.reactivateUser(req.user, req.valid.params.userId, req.valid.body.note));
}

export async function listBookings(req, res) {
  const { view = 'all', status, page = 1 } = req.valid.query;
  if (view === 'attention') {
    const result = await needsAttention(req.now, { page });
    const views = await viewMany(result.bookings.map((r) => r.booking), req.user);
    res.json({ bookings: views.map((v, i) => ({ ...v, attention: result.bookings[i].reason })), page, hasMore: result.hasMore });
    return;
  }
  const { items, hasMore } = await listAllBookings(req.user, { scope: 'all', status, page });
  res.json({ bookings: await viewMany(items, req.user), page, hasMore });
}

export async function cancelBooking(req, res) {
  res.json(await viewOne(await adminCancel(req.user, req.valid.params.bookingId, req.valid.body.reason, req.now), req.user));
}

export async function completeBooking(req, res) {
  res.json(await viewOne(await adminComplete(req.user, req.valid.params.bookingId, req.valid.body.reason, req.now), req.user));
}

export async function listReviews(req, res) {
  res.json(await listForModeration(req.valid.query));
}

export async function hideReviewHandler(req, res) {
  res.json(await hideReview(req.user, req.valid.params.reviewId, req.valid.body.reason, req.now));
}

export async function unhideReviewHandler(req, res) {
  res.json(await unhideReview(req.user, req.valid.params.reviewId, req.valid.body.reason, req.now));
}

export async function getRankingWeights(req, res) {
  res.json(await weightsView());
}

export async function updateRankingWeights(req, res) {
  res.json(await updateWeights(req.user, req.valid.body));
}
