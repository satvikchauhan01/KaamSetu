import * as reviews from './reviews.service.js';

export async function create(req, res) {
  res.status(201).json(await reviews.createReview(req.user, req.valid.body, req.now));
}

export async function forBooking(req, res) {
  res.json(await reviews.getReviewForBooking(req.user, req.valid.params.bookingId));
}

export async function forProvider(req, res) {
  res.json(await reviews.listProviderReviews(req.valid.params.providerId, req.valid.query));
}
