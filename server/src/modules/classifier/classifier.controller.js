import * as classifier from './classifier.service.js';

export async function classify(req, res) {
  res.json(await classifier.classifyText(req.valid.body, req.user, req.now));
}

export async function choose(req, res) {
  res.json(await classifier.recordChoice(req.valid.params.id, req.valid.body, req.user, req.now));
}
