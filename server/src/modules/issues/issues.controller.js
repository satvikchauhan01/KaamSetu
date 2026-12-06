import * as issues from './issues.service.js';

const id = (req) => req.valid.params.issueId;

export async function raise(req, res) {
  res.status(201).json(await issues.raiseIssue(req.user, req.valid.body, req.now));
}

export async function list(req, res) {
  res.json({ issues: await issues.listIssues(req.user, req.valid.query) });
}

export async function get(req, res) {
  res.json(await issues.getIssue(req.user, id(req)));
}

export async function revisit(req, res) {
  res.status(201).json(await issues.bookRevisit(req.user, id(req), req.valid.body, req.now));
}

export async function resolve(req, res) {
  res.json(await issues.decideIssue(req.user, id(req), 'resolve', req.valid.body.note, req.now));
}

export async function reject(req, res) {
  res.json(await issues.decideIssue(req.user, id(req), 'reject', req.valid.body.note, req.now));
}
