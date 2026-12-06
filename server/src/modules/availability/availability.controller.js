import * as availability from './availability.service.js';
import * as blocks from './blocks.service.js';

export async function getMine(req, res) {
  res.json(await availability.getMine(req.user.id));
}

export async function replaceMine(req, res) {
  res.json(await availability.replaceMine(req.user.id, req.valid.body));
}

export async function listBlocks(req, res) {
  res.json({ blocks: await blocks.listBlocks(req.user.id, req.valid.query, req.now) });
}

export async function createBlock(req, res) {
  res.status(201).json(await blocks.createBlock(req.user.id, req.valid.body, req.now));
}

export async function deleteBlock(req, res) {
  await blocks.deleteBlock(req.user.id, req.valid.params.blockId);
  res.status(204).end();
}
