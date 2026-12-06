import * as documents from './documents.service.js';

export async function upload(req, res) {
  res.status(201).json(await documents.saveDocument(req.user.id, req.file, req.valid.body.docType));
}

export async function listMine(req, res) {
  res.json({ documents: await documents.listMine(req.user.id) });
}

export async function download(req, res) {
  const file = await documents.getFileForUser(req.user, req.valid.params.documentId);
  res.type(file.mimeType);
  res.set('Content-Disposition', `inline; filename="${encodeURIComponent(file.originalName)}"`);
  res.set('Cache-Control', 'private, no-store');
  res.sendFile(file.filePath);
}
