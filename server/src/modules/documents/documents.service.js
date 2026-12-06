import fs from 'node:fs';
import path from 'node:path';
import { MAX_DOCUMENTS_PER_PROVIDER, ROLES } from '../../config/constants.js';
import { AppError, badRequest, conflict, notFound } from '../../utils/errors.js';
import { inTransaction } from '../../utils/mongo.js';
import { ProviderDocument } from './document.model.js';
import { documentsDir, matchesSignature } from './upload.js';
import { Provider } from '../providers/provider.model.js';
import { getOwnProvider } from '../providers/providers.service.js';
import { applyVerification, canApplyVerification } from '../providers/verification.state.js';

const removeFile = (p) => fs.promises.unlink(p).catch(() => {});

export async function saveDocument(userId, file, docType) {
  if (!file) throw badRequest('Attach a file in the "file" field');
  if (!matchesSignature(file.path, file.mimetype)) {
    await removeFile(file.path);
    throw new AppError(400, 'UNSUPPORTED_FILE', 'The file content does not match its type');
  }
  const provider = await getOwnProvider(userId);
  // Caps disk use per provider (EC-11).
  if (await ProviderDocument.countDocuments({ providerId: provider._id }) >= MAX_DOCUMENTS_PER_PROVIDER) {
    await removeFile(file.path);
    throw conflict('TOO_MANY_DOCUMENTS', `You can upload up to ${MAX_DOCUMENTS_PER_PROVIDER} documents`);
  }
  try {
    return await inTransaction(async (session) => {
      const [doc] = await ProviderDocument.create([{
        providerId: provider._id,
        docType,
        originalName: file.originalname.slice(0, 200),
        storedName: file.filename,
        mimeType: file.mimetype,
        sizeBytes: file.size,
      }], { session });
      // First upload (or upload after a rejection) puts the provider in the admin's queue.
      const fresh = await Provider.findById(provider._id).session(session);
      if (canApplyVerification(fresh, 'submit')) {
        applyVerification(fresh, 'submit');
        await fresh.save({ session });
      }
      return { document: doc.toJSON(), verificationStatus: fresh.verification.status };
    });
  } catch (err) {
    await removeFile(file.path);
    throw err;
  }
}

export async function listMine(userId) {
  const provider = await getOwnProvider(userId);
  const docs = await ProviderDocument.find({ providerId: provider._id }).sort({ createdAt: -1 });
  return docs.map((d) => d.toJSON());
}

// Only admins and the provider who uploaded it may read a document (R6.8).
// Others get 404, so document ids cannot be probed.
export async function getFileForUser(user, documentId) {
  const doc = await ProviderDocument.findById(documentId);
  if (!doc) throw notFound('Document');
  if (user.role !== ROLES.ADMIN) {
    const provider = user.role === ROLES.PROVIDER ? await Provider.findOne({ userId: user.id }) : null;
    if (!provider || !provider._id.equals(doc.providerId)) throw notFound('Document');
  }
  const filePath = path.join(documentsDir, path.basename(doc.storedName));
  if (!fs.existsSync(filePath)) throw notFound('Document file');
  return { filePath, mimeType: doc.mimeType, originalName: doc.originalName };
}
