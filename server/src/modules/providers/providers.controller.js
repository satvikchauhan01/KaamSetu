import * as providers from './providers.service.js';
import * as offerings from './offerings.service.js';
import { searchProviders } from './search.service.js';

export async function search(req, res) {
  res.json(await searchProviders(req.valid.query, req.now));
}

export async function getMe(req, res) {
  res.json(await providers.getMyProfile(req.user.id));
}

export async function updateMe(req, res) {
  res.json(await providers.updateMyProfile(req.user.id, req.valid.body));
}

export async function getPublic(req, res) {
  res.json(await providers.getPublicProfile(req.valid.params.providerId));
}

export async function listServices(req, res) {
  res.json({ services: await offerings.listMyOfferings(req.user.id) });
}

export async function createService(req, res) {
  res.status(201).json(await offerings.createOffering(req.user.id, req.valid.body));
}

export async function updateService(req, res) {
  res.json(await offerings.updateOffering(req.user.id, req.valid.params.serviceId, req.valid.body));
}

export async function deleteService(req, res) {
  res.json(await offerings.deactivateOffering(req.user.id, req.valid.params.serviceId));
}
