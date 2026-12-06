import { AuditLog } from './audit.model.js';

export async function recordAudit({ actor, action, targetType, targetId, meta = {} }, session) {
  await AuditLog.create([{ actorId: actor.id, actorRole: actor.role, action, targetType, targetId, meta }], { session });
}

export async function listAuditLogs({ limit = 50 } = {}) {
  const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(limit);
  return logs.map((l) => l.toJSON());
}
